const { isMongoConnected, getLocalDb, saveLocalDb } = require("../config/database");
const { buildIdQuery } = require("../utils");

function getDefaultTimesForFrequency(frequency) {
  if (frequency === "twice_daily") return ["08:30", "20:30"];
  if (frequency === "three_times_daily") return ["08:30", "13:30", "20:30"];
  if (frequency === "four_times_daily") return ["08:00", "12:00", "16:00", "20:00"];
  if (frequency === "as_needed") return [];
  return ["08:30"];
}

async function getAllMedicines(patientId) {
  if (isMongoConnected()) {
    const Medicine = require("../models/Medicine");
    return Medicine.find({ patientId, status: { $ne: "archived" } }).sort({ createdAt: -1 });
  }
  const db = getLocalDb();
  return db.medicines.filter((m) => m.patientId === patientId && m.status !== "archived");
}

async function getMedicineById(id, patientId) {
  if (isMongoConnected()) {
    const Medicine = require("../models/Medicine");
    const query = buildIdQuery(id);
    if (patientId) query.patientId = patientId;
    return Medicine.findOne(query);
  }
  const db = getLocalDb();
  return db.medicines.find((m) => (m.id === id || m._id === id) && (!patientId || m.patientId === patientId));
}

async function createMedicine(patientId, medicineData) {
  const rand = Math.random().toString(36).substring(2, 7);
  const newMed = {
    id: medicineData.id || `med_${Date.now()}_${rand}`,
    patientId,
    name: medicineData.name,
    strength: medicineData.strength || "",
    usage: medicineData.usage || "",
    dosagePerIntake: Number(medicineData.dosagePerIntake || 1),
    dosageUnit: medicineData.dosageUnit || "tablet",
    frequency: medicineData.frequency || "once_daily",
    instructions: medicineData.instructions || "",
    startDate: medicineData.startDate || new Date().toISOString().split("T")[0],
    endDate: medicineData.endDate || null,
    initialStock: Number(medicineData.initialStock || 30),
    currentStock: Number(medicineData.currentStock || medicineData.initialStock || 30),
    lowStockThreshold: Number(medicineData.lowStockThreshold || 7),
    status: "active",
    notes: medicineData.notes || "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Determine schedule times based on frequency
  const scheduleTimes = medicineData.scheduledTimes || getDefaultTimesForFrequency(newMed.frequency);

  const newSchedule = {
    id: `sch_${Date.now()}_${rand}`,
    patientId,
    medicineId: newMed.id,
    times: scheduleTimes,
    startDate: newMed.startDate,
    endDate: newMed.endDate,
    timezone: "Asia/Kolkata",
    status: "active",
    createdAt: new Date().toISOString(),
  };

  // Generate today's dose occurrences
  const today = new Date().toISOString().split("T")[0];
  const newDoses = scheduleTimes.map((t, idx) => ({
    id: `dose_${Date.now()}_${idx}_${rand}`,
    patientId,
    medicineId: newMed.id,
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
    const Medicine = require("../models/Medicine");
    const MedicationSchedule = require("../models/MedicationSchedule");
    const DoseLog = require("../models/DoseLog");

    const createdMed = await Medicine.create(newMed);
    await MedicationSchedule.create(newSchedule);
    await DoseLog.insertMany(newDoses);
    return createdMed;
  }

  const db = getLocalDb();
  db.medicines.push(newMed);
  db.schedules.push(newSchedule);
  db.doseLogs.push(...newDoses);
  saveLocalDb(db);
  return newMed;
}

async function syncScheduleAndTodayDoses(med, patientId, targetTimes, isArchived = false) {
  const medId = med.id || String(med._id);
  const today = new Date().toISOString().split("T")[0];
  const rand = Math.random().toString(36).substring(2, 7);

  if (isMongoConnected()) {
    const MedicationSchedule = require("../models/MedicationSchedule");
    const DoseLog = require("../models/DoseLog");

    if (isArchived) {
      await MedicationSchedule.updateMany({ patientId, medicineId: medId }, { status: "inactive" });
      await DoseLog.deleteMany({ patientId, medicineId: medId, date: today, status: "pending" });
      return;
    }

    let schedule = await MedicationSchedule.findOne({ patientId, medicineId: medId });
    if (schedule) {
      schedule.times = targetTimes;
      schedule.startDate = med.startDate || schedule.startDate;
      schedule.endDate = med.endDate || null;
      schedule.status = "active";
      await schedule.save();
    } else {
      schedule = await MedicationSchedule.create({
        id: `sch_${Date.now()}_${rand}`,
        patientId,
        medicineId: medId,
        times: targetTimes,
        startDate: med.startDate || today,
        endDate: med.endDate || null,
        timezone: "Asia/Kolkata",
        status: "active",
      });
    }

    const existingTodayDoses = await DoseLog.find({ patientId, medicineId: medId, date: today });
    // Remove pending doses whose scheduledTime is no longer in targetTimes
    const obsoleteIds = existingTodayDoses
      .filter((d) => d.status === "pending" && !targetTimes.includes(d.scheduledTime))
      .map((d) => d._id);
    if (obsoleteIds.length > 0) {
      await DoseLog.deleteMany({ _id: { $in: obsoleteIds } });
    }

    const existingTimes = new Set(existingTodayDoses.map((d) => d.scheduledTime));
    const missingDoses = targetTimes
      .filter((t) => !existingTimes.has(t))
      .map((t, idx) => ({
        id: `dose_${Date.now()}_${idx}_${rand}`,
        patientId,
        medicineId: medId,
        scheduleId: schedule.id || String(schedule._id),
        scheduledTime: t,
        date: today,
        status: "pending",
        takenAt: null,
        snoozedUntil: null,
        notes: null,
      }));
    if (missingDoses.length > 0) {
      await DoseLog.insertMany(missingDoses);
    }
    return;
  }

  // Local JSON fallback DB
  const db = getLocalDb();
  if (!db.schedules) db.schedules = [];
  if (!db.doseLogs) db.doseLogs = [];

  if (isArchived) {
    db.schedules.forEach((s) => {
      if (s.patientId === patientId && s.medicineId === medId) s.status = "inactive";
    });
    db.doseLogs = db.doseLogs.filter(
      (d) => !(d.patientId === patientId && d.medicineId === medId && d.date === today && d.status === "pending")
    );
    saveLocalDb(db);
    return;
  }

  let schedule = db.schedules.find((s) => s.patientId === patientId && s.medicineId === medId);
  if (schedule) {
    schedule.times = targetTimes;
    schedule.startDate = med.startDate || schedule.startDate;
    schedule.endDate = med.endDate || null;
    schedule.status = "active";
    schedule.updatedAt = new Date().toISOString();
  } else {
    schedule = {
      id: `sch_${Date.now()}_${rand}`,
      patientId,
      medicineId: medId,
      times: targetTimes,
      startDate: med.startDate || today,
      endDate: med.endDate || null,
      timezone: "Asia/Kolkata",
      status: "active",
      createdAt: new Date().toISOString(),
    };
    db.schedules.push(schedule);
  }

  db.doseLogs = db.doseLogs.filter(
    (d) =>
      !(
        d.patientId === patientId &&
        d.medicineId === medId &&
        d.date === today &&
        d.status === "pending" &&
        !targetTimes.includes(d.scheduledTime)
      )
  );

  const existingTimes = new Set(
    db.doseLogs
      .filter((d) => d.patientId === patientId && d.medicineId === medId && d.date === today)
      .map((d) => d.scheduledTime)
  );

  targetTimes
    .filter((t) => !existingTimes.has(t))
    .forEach((t, idx) => {
      db.doseLogs.push({
        id: `dose_${Date.now()}_${idx}_${rand}`,
        patientId,
        medicineId: medId,
        scheduleId: schedule.id,
        scheduledTime: t,
        date: today,
        status: "pending",
        takenAt: null,
        snoozedUntil: null,
        notes: null,
        createdAt: new Date().toISOString(),
      });
    });

  saveLocalDb(db);
}

async function updateMedicine(id, patientId, updateData) {
  const sanitized = { ...updateData };
  delete sanitized._id;
  delete sanitized.id;
  delete sanitized.patientId;

  if (sanitized.dosagePerIntake !== undefined) {
    sanitized.dosagePerIntake = Number(sanitized.dosagePerIntake);
  }
  if (sanitized.initialStock !== undefined) {
    sanitized.initialStock = Number(sanitized.initialStock);
  }
  if (sanitized.currentStock !== undefined) {
    sanitized.currentStock = Number(sanitized.currentStock);
  }
  if (sanitized.lowStockThreshold !== undefined) {
    sanitized.lowStockThreshold = Number(sanitized.lowStockThreshold);
  }
  if (sanitized.endDate === "") {
    sanitized.endDate = null;
  }

  let updated = null;
  if (isMongoConnected()) {
    const Medicine = require("../models/Medicine");
    updated = await Medicine.findOneAndUpdate(
      { ...buildIdQuery(id), patientId },
      { ...sanitized, updatedAt: new Date() },
      { new: true, runValidators: true }
    );
  } else {
    const db = getLocalDb();
    const idx = db.medicines.findIndex((m) => (m.id === id || m._id === id) && m.patientId === patientId);
    if (idx !== -1) {
      db.medicines[idx] = { ...db.medicines[idx], ...sanitized, updatedAt: new Date().toISOString() };
      saveLocalDb(db);
      updated = db.medicines[idx];
    }
  }

  if (!updated) return null;

  if (sanitized.status === "archived") {
    await syncScheduleAndTodayDoses(updated, patientId, [], true);
  } else if (sanitized.frequency !== undefined || sanitized.scheduledTimes !== undefined) {
    const targetTimes = sanitized.scheduledTimes || getDefaultTimesForFrequency(updated.frequency);
    await syncScheduleAndTodayDoses(updated, patientId, targetTimes, false);
  }

  return updated;
}

async function archiveMedicine(id, patientId) {
  return updateMedicine(id, patientId, { status: "archived" });
}

async function updateStock(id, patientId, newStock) {
  return updateMedicine(id, patientId, { currentStock: Number(newStock) });
}

module.exports = {
  getAllMedicines,
  getMedicineById,
  createMedicine,
  updateMedicine,
  archiveMedicine,
  updateStock,
  getDefaultTimesForFrequency,
};
