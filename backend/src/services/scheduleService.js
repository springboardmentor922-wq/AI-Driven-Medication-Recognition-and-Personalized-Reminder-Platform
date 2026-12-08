const { isMongoConnected, getLocalDb, saveLocalDb } = require("../config/database");
const { buildIdQuery } = require("../utils");
const { getDefaultTimesForFrequency } = require("./medicineService");

async function getAllSchedules(patientId) {
  if (isMongoConnected()) {
    const MedicationSchedule = require("../models/MedicationSchedule");
    return MedicationSchedule.find({ patientId, status: "active" });
  }
  const db = getLocalDb();
  return db.schedules.filter((s) => s.patientId === patientId && s.status === "active");
}

async function getTodayDoses(patientId) {
  const today = new Date().toISOString().split("T")[0];

  let doses = [];
  let medicines = [];

  if (isMongoConnected()) {
    const DoseLog = require("../models/DoseLog");
    const Medicine = require("../models/Medicine");
    const MedicationSchedule = require("../models/MedicationSchedule");

    doses = await DoseLog.find({ patientId, date: today });
    medicines = await Medicine.find({ patientId });
    const activeSchedules = await MedicationSchedule.find({ patientId, status: "active" });

    // Auto-heal schedules where Medicine frequency was updated more recently than MedicationSchedule
    for (const sch of activeSchedules) {
      const med = medicines.find((m) => m.id === sch.medicineId || m._id?.toString() === sch.medicineId);
      if (med && med.status === "active" && med.updatedAt && sch.updatedAt && new Date(med.updatedAt) > new Date(sch.updatedAt)) {
        const expectedTimes = getDefaultTimesForFrequency(med.frequency);
        if (expectedTimes.length !== sch.times.length) {
          sch.times = expectedTimes;
          await sch.save();
          const obsoletePendingIds = doses
            .filter((d) => d.medicineId === sch.medicineId && d.status === "pending" && !expectedTimes.includes(d.scheduledTime))
            .map((d) => d._id);
          if (obsoletePendingIds.length > 0) {
            await DoseLog.deleteMany({ _id: { $in: obsoletePendingIds } });
            doses = doses.filter((d) => !obsoletePendingIds.some((oid) => String(oid) === String(d._id)));
          }
        }
      }
    }

    // Generate any missing doses for today from active schedules
    const newDoses = [];
    const rand = Math.random().toString(36).substring(2, 7);
    for (const sch of activeSchedules) {
      const med = medicines.find((m) => m.id === sch.medicineId || m._id?.toString() === sch.medicineId);
      if (med && med.status === "archived") continue;
      sch.times.forEach((t, i) => {
        const exists = doses.some((d) => d.medicineId === sch.medicineId && d.scheduledTime === t);
        if (!exists) {
          newDoses.push({
            id: `dose_${Date.now()}_${sch.id}_${i}_${rand}`,
            patientId,
            medicineId: sch.medicineId,
            scheduleId: sch.id || String(sch._id),
            scheduledTime: t,
            date: today,
            status: "pending",
            takenAt: null,
            snoozedUntil: null,
            notes: null,
          });
        }
      });
    }
    if (newDoses.length > 0) {
      const inserted = await DoseLog.insertMany(newDoses);
      doses = [...doses, ...inserted];
    }
  } else {
    const db = getLocalDb();
    medicines = db.medicines.filter((m) => m.patientId === patientId);
    doses = db.doseLogs.filter((d) => d.patientId === patientId && d.date === today);
    const activeSchedules = db.schedules.filter((s) => s.patientId === patientId && s.status === "active");
    let changed = false;

    for (const sch of activeSchedules) {
      const med = medicines.find((m) => m.id === sch.medicineId || m._id === sch.medicineId);
      if (med && med.status === "active" && med.updatedAt && sch.updatedAt && new Date(med.updatedAt) > new Date(sch.updatedAt)) {
        const expectedTimes = getDefaultTimesForFrequency(med.frequency);
        if (expectedTimes.length !== sch.times.length) {
          sch.times = expectedTimes;
          sch.updatedAt = new Date().toISOString();
          db.doseLogs = db.doseLogs.filter(
            (d) =>
              !(
                d.patientId === patientId &&
                d.medicineId === sch.medicineId &&
                d.date === today &&
                d.status === "pending" &&
                !expectedTimes.includes(d.scheduledTime)
              )
          );
          doses = db.doseLogs.filter((d) => d.patientId === patientId && d.date === today);
          changed = true;
        }
      }
    }

    const rand = Math.random().toString(36).substring(2, 7);
    activeSchedules.forEach((sch) => {
      const med = medicines.find((m) => m.id === sch.medicineId || m._id === sch.medicineId);
      if (med && med.status === "archived") return;
      sch.times.forEach((t, i) => {
        const exists = doses.some((d) => d.medicineId === sch.medicineId && d.scheduledTime === t);
        if (!exists) {
          const dose = {
            id: `dose_${Date.now()}_${sch.id}_${i}_${rand}`,
            patientId,
            medicineId: sch.medicineId,
            scheduleId: sch.id,
            scheduledTime: t,
            date: today,
            status: "pending",
            takenAt: null,
            snoozedUntil: null,
            notes: null,
          };
          db.doseLogs.push(dose);
          doses.push(dose);
          changed = true;
        }
      });
    });

    if (changed) {
      saveLocalDb(db);
    }
  }

  // Enrich dose occurrences with medicine details
  return doses.map((d) => {
    const doseObj = d.toObject ? d.toObject() : { ...d };
    const med = medicines.find((m) => (m.id === doseObj.medicineId || m._id?.toString() === doseObj.medicineId));
    return {
      ...doseObj,
      medicineName: med?.name || "Prescribed Medicine",
      strength: med?.strength || "",
      dosagePerIntake: med?.dosagePerIntake || 1,
      dosageUnit: med?.dosageUnit || "tablet",
      instructions: med?.instructions || "",
    };
  });
}

async function markDoseTaken(doseId, patientId, notes = "") {
  if (isMongoConnected()) {
    const DoseLog = require("../models/DoseLog");
    const Medicine = require("../models/Medicine");

    const dose = await DoseLog.findOne({ ...buildIdQuery(doseId), patientId });
    if (!dose) return null;

    dose.status = "taken";
    dose.takenAt = new Date();
    if (notes) dose.notes = notes;
    await dose.save();

    // Decrement stock in Medicine record
    const med = await Medicine.findOne(buildIdQuery(dose.medicineId));
    if (med && med.currentStock > 0) {
      med.currentStock = Math.max(0, med.currentStock - (med.dosagePerIntake || 1));
      await med.save();
    }
    return dose;
  }

  const db = getLocalDb();
  const dose = db.doseLogs.find((d) => (d.id === doseId || d._id === doseId) && d.patientId === patientId);
  if (!dose) return null;

  dose.status = "taken";
  dose.takenAt = new Date().toISOString();
  if (notes) dose.notes = notes;

  // Decrement stock
  const med = db.medicines.find((m) => m.id === dose.medicineId || m._id === dose.medicineId);
  if (med && med.currentStock > 0) {
    med.currentStock = Math.max(0, med.currentStock - (med.dosagePerIntake || 1));
  }
  saveLocalDb(db);
  return dose;
}

async function markDoseMissed(doseId, patientId, notes = "") {
  if (isMongoConnected()) {
    const DoseLog = require("../models/DoseLog");
    const dose = await DoseLog.findOne({ ...buildIdQuery(doseId), patientId });
    if (!dose) return null;

    dose.status = "missed";
    if (notes) dose.notes = notes;
    await dose.save();
    return dose;
  }

  const db = getLocalDb();
  const dose = db.doseLogs.find((d) => (d.id === doseId || d._id === doseId) && d.patientId === patientId);
  if (!dose) return null;

  dose.status = "missed";
  if (notes) dose.notes = notes;
  saveLocalDb(db);
  return dose;
}

async function snoozeDose(doseId, patientId, minutes = 15) {
  const snoozeTime = new Date(Date.now() + minutes * 60 * 1000);

  if (isMongoConnected()) {
    const DoseLog = require("../models/DoseLog");
    const dose = await DoseLog.findOne({ ...buildIdQuery(doseId), patientId });
    if (!dose) return null;

    dose.status = "snoozed";
    dose.snoozedUntil = snoozeTime;
    await dose.save();
    return dose;
  }

  const db = getLocalDb();
  const dose = db.doseLogs.find((d) => (d.id === doseId || d._id === doseId) && d.patientId === patientId);
  if (!dose) return null;

  dose.status = "snoozed";
  dose.snoozedUntil = snoozeTime.toISOString();
  saveLocalDb(db);
  return dose;
}

async function getDoseHistory(patientId) {
  let doses = [];
  let medicines = [];

  if (isMongoConnected()) {
    const DoseLog = require("../models/DoseLog");
    const Medicine = require("../models/Medicine");

    doses = await DoseLog.find({ patientId }).sort({ date: -1, scheduledTime: -1 });
    medicines = await Medicine.find({ patientId });
  } else {
    const db = getLocalDb();
    medicines = db.medicines.filter((m) => m.patientId === patientId);
    doses = db.doseLogs
      .filter((d) => d.patientId === patientId)
      .sort((a, b) => (b.date + b.scheduledTime).localeCompare(a.date + a.scheduledTime));
  }

  return doses.map((d) => {
    const doseObj = d.toObject ? d.toObject() : { ...d };
    const med = medicines.find((m) => m.id === doseObj.medicineId || m._id?.toString() === doseObj.medicineId);
    return {
      ...doseObj,
      medicineName: med?.name || "Prescribed Medicine",
      strength: med?.strength || "",
      dosagePerIntake: med?.dosagePerIntake || 1,
      dosageUnit: med?.dosageUnit || "tablet",
    };
  });
}

async function createSchedule(patientId, scheduleData) {
  const newSchedule = {
    id: `sch_${Date.now()}`,
    patientId,
    medicineId: scheduleData.medicineId,
    times: Array.isArray(scheduleData.times) ? scheduleData.times : ["08:30"],
    startDate: scheduleData.startDate || new Date().toISOString().split("T")[0],
    endDate: scheduleData.endDate || null,
    timezone: scheduleData.timezone || "Asia/Kolkata",
    status: scheduleData.status || "active",
    createdAt: new Date().toISOString(),
  };

  const today = new Date().toISOString().split("T")[0];
  const newDoses = newSchedule.times.map((t, idx) => ({
    id: `dose_${Date.now()}_${idx}`,
    patientId,
    medicineId: newSchedule.medicineId,
    scheduleId: newSchedule.id,
    scheduledTime: t,
    date: today,
    status: "pending",
    takenAt: null,
    snoozedUntil: null,
    notes: null,
    createdAt: new Date().toISOString(),
  }));

  if (isMongoConnected()) {
    const MedicationSchedule = require("../models/MedicationSchedule");
    const DoseLog = require("../models/DoseLog");
    const created = await MedicationSchedule.create(newSchedule);
    await DoseLog.insertMany(newDoses);
    return created;
  }

  const db = getLocalDb();
  if (!db.schedules) db.schedules = [];
  if (!db.doseLogs) db.doseLogs = [];
  db.schedules.push(newSchedule);
  db.doseLogs.push(...newDoses);
  saveLocalDb(db);
  return newSchedule;
}

async function updateSchedule(scheduleId, patientId, updateData) {
  if (isMongoConnected()) {
    const MedicationSchedule = require("../models/MedicationSchedule");
    return MedicationSchedule.findOneAndUpdate(
      { ...buildIdQuery(scheduleId), patientId },
      { ...updateData, updatedAt: new Date() },
      { new: true }
    );
  }

  const db = getLocalDb();
  const idx = (db.schedules || []).findIndex(
    (s) => (s.id === scheduleId || s._id === scheduleId) && s.patientId === patientId
  );
  if (idx !== -1) {
    db.schedules[idx] = { ...db.schedules[idx], ...updateData, updatedAt: new Date().toISOString() };
    saveLocalDb(db);
    return db.schedules[idx];
  }
  return null;
}

module.exports = {
  getAllSchedules,
  getTodayDoses,
  markDoseTaken,
  markDoseMissed,
  snoozeDose,
  getDoseHistory,
  createSchedule,
  updateSchedule,
};
