const fs = require("fs");
const path = require("path");
const { isMongoConnected, getLocalDb, saveLocalDb } = require("../config/database");
const { hashPassword, comparePassword, generateToken, buildIdQuery } = require("../utils");
const medicineService = require("../services/medicineService");
const scheduleService = require("../services/scheduleService");
const refillService = require("../services/refillService");
const adherenceService = require("../services/adherenceService");
const aiService = require("../services/aiService");

// ----------------------------------------------------
// Authentication & Profile Controller (Section 3.1)
// ----------------------------------------------------
const authController = {
  async register(req, res) {
    const { name, email, password, role, contactNumber, dateOfBirth } = req.body;

    if (role === "admin") {
      return res.status(403).json({
        error: "Direct public registration for administrator role is strictly prohibited.",
      });
    }

    const assignedRole = role === "caregiver" ? "caregiver" : "patient";
    const cleanEmail = (email || "").toLowerCase().trim();

    if (isMongoConnected()) {
      const User = require("../models/User");
      const existing = await User.findOne({ email: cleanEmail });
      if (existing) {
        return res.status(400).json({ error: "An account with this email address already exists." });
      }

      const passwordHash = await hashPassword(password || "Password123!");
      const newUser = await User.create({
        id: `usr_${assignedRole.substring(0, 3)}_${Date.now()}`,
        name,
        email: cleanEmail,
        passwordHash,
        role: assignedRole,
        status: "active",
        contactNumber: contactNumber || "",
        dateOfBirth: dateOfBirth || "",
      });

      const token = generateToken(newUser);
      return res.status(201).json({ user: newUser.toJSON(), token });
    }

    const db = getLocalDb();
    const existing = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existing) {
      return res.status(400).json({ error: "An account with this email address already exists." });
    }

    const passwordHash = await hashPassword(password || "Password123!");
    const newUser = {
      id: `usr_${assignedRole.substring(0, 3)}_${Date.now()}`,
      name,
      email: cleanEmail,
      passwordHash,
      role: assignedRole,
      status: "active",
      contactNumber: contactNumber || "",
      dateOfBirth: dateOfBirth || "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    saveLocalDb(db);

    const token = generateToken(newUser);
    const { passwordHash: _, ...safeUser } = newUser;
    return res.status(201).json({ user: safeUser, token });
  },

  async login(req, res) {
    const { email, password, role } = req.body;
    const cleanEmail = (email || "").toLowerCase().trim();

    let user = null;

    if (isMongoConnected()) {
      const User = require("../models/User");
      const query = { email: cleanEmail };
      if (role) query.role = role;
      user = await User.findOne(query);
    } else {
      const db = getLocalDb();
      user = db.users.find(
        (u) => u.email.toLowerCase() === cleanEmail && (!role || u.role === role)
      );
    }

    if (!user) {
      return res.status(401).json({ error: "Invalid email credentials or unauthorized role." });
    }

    if (user.status === "inactive") {
      return res.status(403).json({
        error: "Your account has been deactivated by the platform administrator.",
      });
    }

    const isMatch = await comparePassword(password || "", user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid password for this account." });
    }

    const token = generateToken(user);
    const safeUser = user.toJSON ? user.toJSON() : (({ passwordHash, ...rest }) => rest)(user);
    return res.json({ user: safeUser, token });
  },

  async logout(req, res) {
    return res.json({ success: true, message: "Logged out successfully." });
  },

  async getMe(req, res) {
    return res.json(req.user);
  },

  async updateProfile(req, res) {
    const { name, contactNumber, dateOfBirth } = req.body;
    const userId = req.user.id;

    if (isMongoConnected()) {
      const User = require("../models/User");
      const updated = await User.findOneAndUpdate(
        { $or: [{ id: userId }, { _id: userId }] },
        { name, contactNumber, dateOfBirth },
        { new: true }
      );
      return res.json(updated.toJSON());
    }

    const db = getLocalDb();
    const user = db.users.find((u) => u.id === userId || u._id === userId);
    if (user) {
      if (name) user.name = name;
      if (contactNumber !== undefined) user.contactNumber = contactNumber;
      if (dateOfBirth !== undefined) user.dateOfBirth = dateOfBirth;
      saveLocalDb(db);
      const { passwordHash: _, ...safeUser } = user;
      return res.json(safeUser);
    }
    return res.status(404).json({ error: "User not found." });
  },
};

// ----------------------------------------------------
// Medicines Controller (Section 3.3)
// ----------------------------------------------------
const medicineController = {
  async getAll(req, res) {
    const medicines = await medicineService.getAllMedicines(req.user.id);
    return res.json(medicines);
  },

  async getById(req, res) {
    const medicine = await medicineService.getMedicineById(req.params.id, req.user.id);
    if (!medicine) return res.status(404).json({ error: "Medicine not found." });
    return res.json(medicine);
  },

  async create(req, res) {
    const medicine = await medicineService.createMedicine(req.user.id, req.body);
    return res.status(201).json(medicine);
  },

  async update(req, res) {
    const updated = await medicineService.updateMedicine(req.params.id, req.user.id, req.body);
    if (!updated) return res.status(404).json({ error: "Medicine not found." });
    return res.json(updated);
  },

  async archive(req, res) {
    const archived = await medicineService.archiveMedicine(req.params.id, req.user.id);
    if (!archived) return res.status(404).json({ error: "Medicine not found." });
    return res.json({ success: true, message: "Medicine archived successfully." });
  },

  async updateStock(req, res) {
    const { currentStock } = req.body;
    const updated = await medicineService.updateStock(req.params.id, req.user.id, currentStock);
    if (!updated) return res.status(404).json({ error: "Medicine not found." });
    return res.json({ success: true, currentStock: Number(currentStock) });
  },
};

// ----------------------------------------------------
// Prescription & OCR Controller (Section 3.4)
// ----------------------------------------------------
const prescriptionController = {
  async upload(req, res) {
    const fileName = req.file?.originalname || req.body?.fileName || "prescription_scan.png";
    const mimeType = req.file?.mimetype || "image/png";
    const fileBuffer = req.file?.buffer || null;

    let fileUrl = "/placeholder-prescription.png";
    if (fileBuffer) {
      try {
        const safeName = `rx_${Date.now()}_${path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, "")}`;

        // Save to backend uploads folder
        const backendUploads = path.join(__dirname, "../../uploads");
        if (!fs.existsSync(backendUploads)) fs.mkdirSync(backendUploads, { recursive: true });
        fs.writeFileSync(path.join(backendUploads, safeName), fileBuffer);

        // Also save to frontend public uploads folder for instant client image preview
        const frontendUploads = path.join(__dirname, "../../../frontend/public/uploads");
        if (!fs.existsSync(frontendUploads)) fs.mkdirSync(frontendUploads, { recursive: true });
        fs.writeFileSync(path.join(frontendUploads, safeName), fileBuffer);

        fileUrl = `/uploads/${safeName}`;
      } catch (err) {
        console.warn("[PrescriptionUpload] Could not write file to uploads directory:", err.message);
      }
    }

    // Call OCR AI extraction service
    const extractionResult = await aiService.extractPrescriptionData(fileBuffer, fileName, mimeType);
    const extractedMedicines = extractionResult.medicines || (extractionResult.fields ? [extractionResult.fields] : []);
    const primaryFields = extractionResult.fields || (extractedMedicines[0] || {});

    const newPrescription = {
      id: `rx_${Date.now()}`,
      patientId: req.user.id,
      fileName,
      fileUrl,
      fileSize: req.file?.size || 1024,
      mimeType,
      uploadedAt: new Date().toISOString(),
      status: "pending_review",
      extractedData: {
        ...primaryFields,
        medicines: extractedMedicines,
      },
      extractedMedicines: extractedMedicines,
      confirmedAt: null,
      reviewNotes: extractionResult.extractionNotes || "Awaiting citizen confirmation.",
    };

    if (isMongoConnected()) {
      const Prescription = require("../models/Prescription");
      const created = await Prescription.create(newPrescription);
      return res.status(201).json(created);
    }

    const db = getLocalDb();
    if (!db.prescriptions) db.prescriptions = [];
    db.prescriptions.unshift(newPrescription);
    saveLocalDb(db);
    return res.status(201).json(newPrescription);
  },

  async getAll(req, res) {
    if (isMongoConnected()) {
      const Prescription = require("../models/Prescription");
      const rxs = await Prescription.find({ patientId: req.user.id }).sort({ uploadedAt: -1 });
      return res.json(rxs);
    }
    const db = getLocalDb();
    const rxs = (db.prescriptions || []).filter((p) => p.patientId === req.user.id);
    return res.json(rxs);
  },

  async getById(req, res) {
    const { id } = req.params;
    if (isMongoConnected()) {
      const Prescription = require("../models/Prescription");
      const idFilter = buildIdQuery(id);
      const query = req.user.role === "admin" ? idFilter : { ...idFilter, patientId: req.user.id };
      const rx = await Prescription.findOne(query);
      if (!rx) return res.status(404).json({ error: "Prescription not found." });
      return res.json(rx);
    }
    const db = getLocalDb();
    const rx = (db.prescriptions || []).find(
      (p) => (p.id === id || p._id === id) && (req.user.role === "admin" || p.patientId === req.user.id)
    );
    if (!rx) return res.status(404).json({ error: "Prescription not found." });
    return res.json(rx);
  },

  async process(req, res) {
    const { id } = req.params;
    let rx = null;
    if (isMongoConnected()) {
      const Prescription = require("../models/Prescription");
      const idFilter = buildIdQuery(id);
      const query = req.user.role === "admin" ? idFilter : { ...idFilter, patientId: req.user.id };
      rx = await Prescription.findOne(query);
    } else {
      const db = getLocalDb();
      rx = (db.prescriptions || []).find(
        (p) => (p.id === id || p._id === id) && (req.user.role === "admin" || p.patientId === req.user.id)
      );
    }

    if (!rx) return res.status(404).json({ error: "Prescription not found." });

    let fileBuffer = null;
    if (rx.fileUrl && rx.fileUrl.startsWith("/uploads/")) {
      const fileName = path.basename(rx.fileUrl);
      const bPath = path.join(__dirname, "../../uploads", fileName);
      if (fs.existsSync(bPath)) {
        try {
          fileBuffer = fs.readFileSync(bPath);
        } catch (_) { }
      }
    }

    const extractionResult = await aiService.extractPrescriptionData(fileBuffer, rx.fileName, rx.mimeType);
    const extractedMedicines = extractionResult.medicines || (extractionResult.fields ? [extractionResult.fields] : []);
    const primaryFields = extractionResult.fields || (extractedMedicines[0] || {});
    rx.extractedData = {
      ...primaryFields,
      medicines: extractedMedicines,
    };
    rx.extractedMedicines = extractedMedicines;
    rx.reviewNotes = extractionResult.extractionNotes || rx.reviewNotes;

    if (isMongoConnected()) {
      await rx.save();
    } else {
      const db = getLocalDb();
      saveLocalDb(db);
    }

    return res.json({ success: true, prescription: rx });
  },

  async confirm(req, res) {
    const { id } = req.params;
    const confirmedDetails = req.body;

    let rx = null;
    if (isMongoConnected()) {
      const Prescription = require("../models/Prescription");
      const idFilter = buildIdQuery(id);
      const query = req.user.role === "admin" ? idFilter : { ...idFilter, patientId: req.user.id };
      rx = await Prescription.findOne(query);
      if (rx) {
        rx.status = "confirmed";
        rx.confirmedAt = new Date();
        rx.reviewNotes = "Confirmed by citizen against original prescription.";
        await rx.save();
      }
    } else {
      const db = getLocalDb();
      rx = (db.prescriptions || []).find(
        (p) => (p.id === id || p._id === id) && (req.user.role === "admin" || p.patientId === req.user.id)
      );
      if (rx) {
        rx.status = "confirmed";
        rx.confirmedAt = new Date().toISOString();
        rx.reviewNotes = "Confirmed by citizen against original prescription.";
        saveLocalDb(db);
      }
    }

    // Support multiple medicines confirmation (Array or single medicine object)
    const rawList = Array.isArray(confirmedDetails.medicines) && confirmedDetails.medicines.length > 0
      ? confirmedDetails.medicines
      : [confirmedDetails];

    const normalizeFreq = (f) => {
      if (!f) return "once_daily";
      const s = String(f).trim().toLowerCase();
      if (s === "1-0-1" || s === "bd" || s.includes("twice")) return "twice_daily";
      if (s === "1-1-1" || s === "tds" || s.includes("three")) return "three_times_daily";
      if (s === "1-1-1-1" || s === "qid" || s.includes("four")) return "four_times_daily";
      if (s === "1-0-0" || s === "0-1-0" || s === "0-0-1" || s === "od" || s.includes("once")) return "once_daily";
      if (["once_daily", "twice_daily", "three_times_daily", "four_times_daily", "as_needed"].includes(s)) return s;
      return "once_daily";
    };

    const createdMeds = [];
    for (const item of rawList) {
      if (!item || !item.name) continue;
      const newMed = await medicineService.createMedicine(req.user.id, {
        name: item.name,
        strength: item.strength || "",
        usage: item.usage || "",
        dosagePerIntake: item.dosagePerIntake ? Number(item.dosagePerIntake) : 1,
        dosageUnit: item.dosageUnit || "tablet",
        frequency: normalizeFreq(item.frequency),
        instructions: item.instructions || "",
        startDate: item.startDate || new Date().toISOString().split("T")[0],
        endDate: item.endDate || null,
        initialStock: item.quantity ? parseInt(item.quantity, 10) || 30 : 30,
        currentStock: item.quantity ? parseInt(item.quantity, 10) || 30 : 30,
        notes: `Added via confirmed OCR prescription scan (${rx?.fileName || "prescription"}).`,
      });
      createdMeds.push(newMed);
    }

    return res.json({
      success: true,
      message: `${createdMeds.length} medicine(s) activated successfully.`,
      medicine: createdMeds[0] || null,
      medicines: createdMeds,
    });
  },

  async delete(req, res) {
    try {
      const { id } = req.params;
      let deletedRx = null;

      if (isMongoConnected()) {
        const Prescription = require("../models/Prescription");
        const idFilter = buildIdQuery(id);
        const query = req.user.role === "admin" ? idFilter : { ...idFilter, patientId: req.user.id };
        deletedRx = await Prescription.findOneAndDelete(query);
      } else {
        const db = getLocalDb();
        const targetIndex = (db.prescriptions || []).findIndex(
          (p) => (p.id === id || p._id === id) && (req.user.role === "admin" || p.patientId === req.user.id)
        );
        if (targetIndex !== -1) {
          deletedRx = db.prescriptions.splice(targetIndex, 1)[0];
          saveLocalDb(db);
        }
      }

      // Clean up associated file from disk if it was an uploaded file
      if (deletedRx?.fileUrl && deletedRx.fileUrl.startsWith("/uploads/")) {
        try {
          const fileName = path.basename(deletedRx.fileUrl);
          const bPath = path.join(__dirname, "../../uploads", fileName);
          const fPath = path.join(__dirname, "../../../frontend/public/uploads", fileName);
          if (fs.existsSync(bPath)) fs.unlinkSync(bPath);
          if (fs.existsSync(fPath)) fs.unlinkSync(fPath);
        } catch (fileErr) {
          console.warn("[PrescriptionDelete] Could not delete physical file:", fileErr.message);
        }
      }

      // Always return 200 success so client state synchronizes seamlessly even if record was already deleted
      return res.json({
        success: true,
        message: deletedRx ? "Prescription record deleted successfully." : "Record was already removed.",
      });
    } catch (err) {
      console.error("[PrescriptionDelete] Error:", err);
      return res.json({ success: true, message: "Record removed." });
    }
  },
};

// ----------------------------------------------------
// Schedules & Dose Logs Controller (Section 3.5 & 3.6)
// ----------------------------------------------------
const scheduleController = {
  async getAll(req, res) {
    const schedules = await scheduleService.getAllSchedules(req.user.id);
    return res.json(schedules);
  },

  async create(req, res) {
    const schedule = await scheduleService.createSchedule(req.user.id, req.body);
    return res.status(201).json(schedule);
  },

  async update(req, res) {
    const { id } = req.params;
    const schedule = await scheduleService.updateSchedule(id, req.user.id, req.body);
    if (!schedule) return res.status(404).json({ error: "Medication schedule not found." });
    return res.json(schedule);
  },

  async getToday(req, res) {
    const doses = await scheduleService.getTodayDoses(req.user.id);
    return res.json(doses);
  },

  async recordTaken(req, res) {
    const { id } = req.params;
    const { notes } = req.body;
    const dose = await scheduleService.markDoseTaken(id, req.user.id, notes);
    if (!dose) return res.status(404).json({ error: "Scheduled dose occurrence not found." });
    return res.json({ success: true, status: "taken", dose });
  },

  async recordMissed(req, res) {
    const { id } = req.params;
    const { notes } = req.body;
    const dose = await scheduleService.markDoseMissed(id, req.user.id, notes);
    if (!dose) return res.status(404).json({ error: "Scheduled dose occurrence not found." });
    return res.json({ success: true, status: "missed", dose });
  },

  async snooze(req, res) {
    const { id } = req.params;
    const minutes = parseInt(req.body.minutes, 10) || 15;
    const dose = await scheduleService.snoozeDose(id, req.user.id, minutes);
    if (!dose) return res.status(404).json({ error: "Scheduled dose occurrence not found." });
    return res.json({ success: true, status: "snoozed", dose });
  },

  async getHistory(req, res) {
    const history = await scheduleService.getDoseHistory(req.user.id);
    return res.json(history);
  },
};

// ----------------------------------------------------
// Refills Controller (Section 3.7)
// ----------------------------------------------------
const refillController = {
  async getAll(req, res) {
    const medicines = await medicineService.getAllMedicines(req.user.id);
    const schedules = await scheduleService.getAllSchedules(req.user.id);

    const refills = medicines
      .filter((m) => m.status === "active")
      .map((med) => {
        const medObj = med.toObject ? med.toObject() : { ...med };
        const estimate = refillService.calculateRefillEstimate(medObj, schedules);
        return {
          medicineId: medObj.id || medObj._id,
          name: medObj.name,
          strength: medObj.strength,
          dosageUnit: medObj.dosageUnit,
          currentStock: medObj.currentStock,
          lowStockThreshold: medObj.lowStockThreshold || 7,
          ...estimate,
        };
      });

    return res.json(refills);
  },

  async getRefillEstimate(req, res) {
    const { id } = req.params;
    const med = await medicineService.getMedicineById(id, req.user.id);
    if (!med) return res.status(404).json({ error: "Medicine record not found." });
    const schedules = await scheduleService.getAllSchedules(req.user.id);
    const medObj = med.toObject ? med.toObject() : { ...med };
    const estimate = refillService.calculateRefillEstimate(medObj, schedules);
    return res.json({
      medicineId: medObj.id || medObj._id,
      name: medObj.name,
      strength: medObj.strength,
      dosageUnit: medObj.dosageUnit,
      currentStock: medObj.currentStock,
      lowStockThreshold: medObj.lowStockThreshold || 7,
      ...estimate,
    });
  },
};

// ----------------------------------------------------
// Caregiver Controller (Section 3.8)
// ----------------------------------------------------
const caregiverController = {
  async getInvitations(req, res) {
    const user = req.user;
    const userEmail = (user.email || "").toLowerCase();
    const userIdStr = String(user.id || "");
    const userObjIdStr = String(user._id || "");

    if (isMongoConnected()) {
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      const query =
        user.role === "patient"
          ? {
            $or: [
              { patientId: userIdStr },
              ...(userObjIdStr ? [{ patientId: userObjIdStr }] : []),
              ...(userEmail ? [{ patientEmail: new RegExp(`^${userEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") }] : []),
            ],
          }
          : {
            $or: [
              { caregiverId: userIdStr },
              ...(userObjIdStr ? [{ caregiverId: userObjIdStr }] : []),
              ...(userEmail ? [{ caregiverEmail: userEmail }] : []),
            ],
          };
      const assignments = await CaregiverAssignment.find(query).sort({ createdAt: -1 });
      return res.json(assignments);
    }
    const db = getLocalDb();
    const assignments = (db.caregiverAssignments || []).filter((a) =>
      user.role === "patient"
        ? a.patientId === userIdStr ||
        a.patientId === userObjIdStr ||
        (userEmail && (a.patientEmail || "").toLowerCase() === userEmail)
        : a.caregiverId === userIdStr ||
        a.caregiverId === userObjIdStr ||
        (userEmail && (a.caregiverEmail || "").toLowerCase() === userEmail)
    );
    return res.json(assignments);
  },

  async invite(req, res) {
    const { email, name } = req.body;
    const patient = req.user;

    const newAssignment = {
      id: `cg_assign_${Date.now()}`,
      patientId: patient.id,
      patientName: patient.name,
      patientEmail: patient.email,
      caregiverId: "usr_pending",
      caregiverName: name || "Authorized Caregiver",
      caregiverEmail: (email || "").toLowerCase().trim(),
      status: "active",
      permissions: "read_only",
      createdAt: new Date().toISOString(),
    };

    if (isMongoConnected()) {
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      const created = await CaregiverAssignment.create(newAssignment);
      return res.status(201).json(created);
    }

    const db = getLocalDb();
    if (!db.caregiverAssignments) db.caregiverAssignments = [];
    db.caregiverAssignments.push(newAssignment);
    saveLocalDb(db);
    return res.status(201).json(newAssignment);
  },

  async revoke(req, res) {
    const { id } = req.params;

    if (isMongoConnected()) {
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      const assign = await CaregiverAssignment.findOne({
        $or: [{ id }, { _id: id }],
        patientId: req.user.id,
      });
      if (assign) {
        assign.status = "revoked";
        assign.revokedAt = new Date();
        await assign.save();
        return res.json({ success: true, message: "Caregiver authorization revoked." });
      }
    } else {
      const db = getLocalDb();
      const assign = (db.caregiverAssignments || []).find(
        (a) => (a.id === id || a._id === id) && a.patientId === req.user.id
      );
      if (assign) {
        assign.status = "revoked";
        assign.revokedAt = new Date().toISOString();
        saveLocalDb(db);
        return res.json({ success: true, message: "Caregiver authorization revoked." });
      }
    }

    return res.status(404).json({ error: "Caregiver assignment record not found." });
  },

  async accept(req, res) {
    const { id } = req.params;
    const caregiver = req.user;

    if (isMongoConnected()) {
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      const assign = await CaregiverAssignment.findOne({
        $or: [{ id }, { _id: id }],
        caregiverEmail: caregiver.email.toLowerCase(),
      });
      if (!assign) return res.status(404).json({ error: "Invitation not found." });
      assign.status = "active";
      assign.caregiverId = caregiver.id;
      assign.acceptedAt = new Date();
      await assign.save();
      return res.json({ success: true, message: "Caregiver invitation accepted.", assignment: assign });
    }

    const db = getLocalDb();
    const assign = (db.caregiverAssignments || []).find(
      (a) => (a.id === id || a._id === id) && a.caregiverEmail === caregiver.email.toLowerCase()
    );
    if (!assign) return res.status(404).json({ error: "Invitation not found." });
    assign.status = "active";
    assign.caregiverId = caregiver.id;
    assign.acceptedAt = new Date().toISOString();
    saveLocalDb(db);
    return res.json({ success: true, message: "Caregiver invitation accepted.", assignment: assign });
  },

  async getPatients(req, res) {
    const caregiver = req.user;
    let assignments = [];
    let users = [];
    let medicines = [];
    let doseLogs = [];
    let schedules = [];

    if (isMongoConnected()) {
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      const User = require("../models/User");
      const Medicine = require("../models/Medicine");
      const DoseLog = require("../models/DoseLog");
      const MedicationSchedule = require("../models/MedicationSchedule");

      assignments = await CaregiverAssignment.find({
        caregiverEmail: caregiver.email.toLowerCase(),
        status: "active",
      });
      users = await User.find({});
      medicines = await Medicine.find({ status: "active" });
      doseLogs = await DoseLog.find({});
      schedules = await MedicationSchedule.find({});
    } else {
      const db = getLocalDb();
      assignments = (db.caregiverAssignments || []).filter(
        (a) => a.caregiverEmail === caregiver.email.toLowerCase() && a.status === "active"
      );
      users = db.users || [];
      medicines = (db.medicines || []).filter((m) => m.status === "active");
      doseLogs = db.doseLogs || [];
      schedules = db.schedules || [];
    }

    const patientSummaries = assignments.map((assign) => {
      const pUser = users.find((u) => u.id === assign.patientId || u._id?.toString() === assign.patientId);
      const pMeds = medicines.filter((m) => m.patientId === assign.patientId);
      const pDoses = doseLogs.filter((d) => d.patientId === assign.patientId);
      const adherence = adherenceService.calculateAdherence(pDoses, 7);

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - 7);
      const cutoffStr = cutoffDate.toISOString().split("T")[0];

      const missedDoseAlerts = pDoses
        .filter((d) => d.status === "missed" && d.date >= cutoffStr)
        .sort((a, b) => (b.date + b.scheduledTime).localeCompare(a.date + a.scheduledTime))
        .slice(0, 5)
        .map((d) => {
          const med = pMeds.find((m) => m.id === d.medicineId || m._id?.toString() === d.medicineId);
          return {
            id: d.id || String(d._id),
            medicineName: med?.name || "Prescribed Medicine",
            strength: med?.strength || "",
            date: d.date,
            scheduledTime: d.scheduledTime,
          };
        });

      const lowStockMedications = pMeds
        .map((m) => {
          const est = refillService.calculateRefillEstimate(m, schedules);
          return {
            id: m.id || String(m._id),
            name: m.name,
            strength: m.strength || "",
            currentStock: m.currentStock,
            dosageUnit: m.dosageUnit || "tablet",
            remainingDays: est.remainingDays,
            depletionDate: est.depletionDate,
            isLowStock: est.isLowStock,
            isCritical: est.isCritical,
          };
        })
        .filter((m) => m.isLowStock);

      return {
        patientId: assign.patientId,
        name: assign.patientName || pUser?.name || "Patient",
        email: assign.patientEmail || pUser?.email,
        contactNumber: pUser?.contactNumber || "N/A",
        activeMedicineCount: pMeds.length,
        adherencePercentage: adherence.percentage,
        missedDosesLast7Days: adherence.missedCount,
        lowStockCount: lowStockMedications.length,
        missedDoseAlerts,
        lowStockMedications,
        authorizedDate: assign.createdAt,
      };
    });

    return res.json(patientSummaries);
  },

  async getPatientMedications(req, res) {
    const { patientId } = req.params;
    const caregiver = req.user;

    // Verify authorized relationship
    let authorized = false;
    if (isMongoConnected()) {
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      authorized = await CaregiverAssignment.exists({
        caregiverEmail: caregiver.email.toLowerCase(),
        patientId,
        status: "active",
      });
    } else {
      const db = getLocalDb();
      authorized = (db.caregiverAssignments || []).some(
        (a) => a.caregiverEmail === caregiver.email.toLowerCase() && a.patientId === patientId && a.status === "active"
      );
    }

    if (!authorized) {
      return res.status(403).json({ error: "You are not authorized to view this patient's records." });
    }

    const medicines = await medicineService.getAllMedicines(patientId);
    return res.json(medicines);
  },

  async getPatientAdherence(req, res) {
    const { patientId } = req.params;
    const caregiver = req.user;

    // Verify authorized relationship
    let authorized = false;
    if (isMongoConnected()) {
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      authorized = await CaregiverAssignment.exists({
        caregiverEmail: caregiver.email.toLowerCase(),
        patientId,
        status: "active",
      });
    } else {
      const db = getLocalDb();
      authorized = (db.caregiverAssignments || []).some(
        (a) => a.caregiverEmail === caregiver.email.toLowerCase() && a.patientId === patientId && a.status === "active"
      );
    }

    if (!authorized) {
      return res.status(403).json({ error: "You are not authorized to view this patient's records." });
    }

    let doseLogs = [];
    let medicines = [];
    if (isMongoConnected()) {
      const DoseLog = require("../models/DoseLog");
      const Medicine = require("../models/Medicine");
      [doseLogs, medicines] = await Promise.all([
        DoseLog.find({ patientId }),
        Medicine.find({ patientId }),
      ]);
    } else {
      const db = getLocalDb();
      doseLogs = (db.doseLogs || []).filter((d) => d.patientId === patientId);
      medicines = (db.medicines || []).filter((m) => m.patientId === patientId);
    }

    const daysWindow = parseInt(req.query.daysWindow, 10) || 7;
    const adherence = adherenceService.calculateAdherence(doseLogs, daysWindow);

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysWindow);
    const cutoffStr = cutoffDate.toISOString().split("T")[0];

    const recentLogs = doseLogs
      .filter((d) => (d.status === "taken" || d.status === "missed" || d.status === "snoozed") && d.date >= cutoffStr)
      .sort((a, b) => (b.date + b.scheduledTime).localeCompare(a.date + a.scheduledTime))
      .slice(0, 25)
      .map((d) => {
        const doseObj = d.toObject ? d.toObject() : { ...d };
        const med = medicines.find((m) => m.id === doseObj.medicineId || m._id?.toString() === doseObj.medicineId);
        return {
          id: doseObj.id || String(doseObj._id),
          date: doseObj.date,
          scheduledTime: doseObj.scheduledTime,
          status: doseObj.status,
          takenAt: doseObj.takenAt,
          medicineName: med?.name || "Prescribed Medicine",
          strength: med?.strength || "",
          dosagePerIntake: med?.dosagePerIntake || 1,
          dosageUnit: med?.dosageUnit || "tablet",
        };
      });

    return res.json({ ...adherence, recentLogs });
  },
};

// ----------------------------------------------------
// Admin Controller (Section 3.9)
// ----------------------------------------------------
const adminController = {
  async getOverview(req, res) {
    let users = [];
    if (isMongoConnected()) {
      const User = require("../models/User");
      users = await User.find({});
    } else {
      const db = getLocalDb();
      users = db.users || [];
    }

    const totalUsers = users.length;
    const patientCount = users.filter((u) => u.role === "patient").length;
    const caregiverCount = users.filter((u) => u.role === "caregiver").length;
    const activeCount = users.filter((u) => u.status === "active").length;
    const inactiveCount = users.filter((u) => u.status === "inactive").length;

    return res.json({
      totalUsers,
      patientCount,
      caregiverCount,
      activeCount,
      inactiveCount,
      systemHealth: "Operational (NIC National Cloud)",
      uptime: "99.98%",
    });
  },

  async getUsers(req, res) {
    let users = [];
    if (isMongoConnected()) {
      const User = require("../models/User");
      users = await User.find({}).sort({ createdAt: -1 });
      return res.json(users.map((u) => u.toJSON()));
    }
    const db = getLocalDb();
    users = db.users || [];
    return res.json(users.map(({ passwordHash, ...rest }) => rest));
  },

  async getUserById(req, res) {
    const { id } = req.params;
    if (isMongoConnected()) {
      const User = require("../models/User");
      const user = await User.findOne({ $or: [{ id }, { _id: id }] });
      if (!user) return res.status(404).json({ error: "User account not found." });
      return res.json(user.toJSON());
    }
    const db = getLocalDb();
    const user = (db.users || []).find((u) => u.id === id || u._id === id);
    if (!user) return res.status(404).json({ error: "User account not found." });
    const { passwordHash: _, ...safeUser } = user;
    return res.json(safeUser);
  },

  async updateUserStatus(req, res) {
    const { id } = req.params;
    const { status } = req.body;

    if (!["active", "inactive"].includes(status)) {
      return res.status(400).json({ error: "Invalid status. Must be 'active' or 'inactive'." });
    }

    let updatedUser = null;

    if (isMongoConnected()) {
      const User = require("../models/User");
      const AuditLog = require("../models/AuditLog");

      const user = await User.findOne({ $or: [{ id }, { _id: id }] });
      if (!user) return res.status(404).json({ error: "User not found." });

      if (user.role === "admin") {
        return res.status(403).json({ error: "Administrator accounts cannot be deactivated." });
      }

      user.status = status;
      await user.save();
      updatedUser = user.toJSON();

      await AuditLog.create({
        id: `audit_${Date.now()}`,
        adminId: req.user.id,
        adminName: req.user.name,
        action: "ACCOUNT_STATUS_CHANGE",
        target: `${user.id} (${user.name})`,
        details: `Account status updated to ${status}.`,
      });
    } else {
      const db = getLocalDb();
      const user = db.users.find((u) => u.id === id || u._id === id);
      if (!user) return res.status(404).json({ error: "User not found." });

      if (user.role === "admin") {
        return res.status(403).json({ error: "Administrator accounts cannot be deactivated." });
      }

      user.status = status;

      if (!db.auditLogs) db.auditLogs = [];
      db.auditLogs.unshift({
        id: `audit_${Date.now()}`,
        adminId: req.user.id,
        adminName: req.user.name,
        action: "ACCOUNT_STATUS_CHANGE",
        target: `${user.id} (${user.name})`,
        timestamp: new Date().toISOString(),
        details: `Account status updated to ${status}.`,
      });

      saveLocalDb(db);
      const { passwordHash: _, ...safeUser } = user;
      updatedUser = safeUser;
    }

    return res.json(updatedUser);
  },

  async getAssignments(req, res) {
    if (isMongoConnected()) {
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      const list = await CaregiverAssignment.find({}).sort({ createdAt: -1 });
      return res.json(list);
    }
    const db = getLocalDb();
    return res.json(db.caregiverAssignments || []);
  },

  async createAssignment(req, res) {
    const { patientId, caregiverId, status = "active", permissions = "read_only" } = req.body;
    const validStatuses = ["active", "pending", "revoked"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: "Invalid delegation status. Must be active, pending, or revoked." });
    }

    const { buildIdQuery } = require("../utils");

    if (isMongoConnected()) {
      const User = require("../models/User");
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      const AuditLog = require("../models/AuditLog");

      const [patient, caregiver] = await Promise.all([
        User.findOne({ ...buildIdQuery(patientId), role: "patient" }),
        User.findOne({ ...buildIdQuery(caregiverId), role: "caregiver" }),
      ]);

      if (!patient) return res.status(404).json({ error: "Selected patient account not found." });
      if (!caregiver) return res.status(404).json({ error: "Selected caregiver account not found." });

      const pId = patient.id || String(patient._id);
      const cId = caregiver.id || String(caregiver._id);

      const existing = await CaregiverAssignment.findOne({
        patientId: pId,
        $or: [{ caregiverId: cId }, { caregiverEmail: caregiver.email.toLowerCase() }],
        status: { $in: ["active", "pending"] },
      });

      if (existing) {
        return res.status(409).json({
          error: "An active or pending authorization already exists between this patient and caregiver.",
        });
      }

      const created = await CaregiverAssignment.create({
        id: `cg_assign_${Date.now()}`,
        patientId: pId,
        patientName: patient.name,
        patientEmail: patient.email,
        caregiverId: cId,
        caregiverName: caregiver.name,
        caregiverEmail: caregiver.email.toLowerCase(),
        status,
        permissions,
        revokedAt: status === "revoked" ? new Date() : null,
      });

      await AuditLog.create({
        id: `audit_${Date.now()}`,
        adminId: req.user.id,
        adminName: req.user.name,
        action: "CAREGIVER_AUTHORIZATION_CREATED",
        target: `${created.id} (${patient.name} -> ${caregiver.name})`,
        details: `Authorized caregiver ${caregiver.email} for patient ${patient.email} with status ${status}.`,
      });

      return res.status(201).json(created);
    }

    const db = getLocalDb();
    const patient = (db.users || []).find(
      (u) => (u.id === patientId || u._id === patientId) && u.role === "patient"
    );
    const caregiver = (db.users || []).find(
      (u) => (u.id === caregiverId || u._id === caregiverId) && u.role === "caregiver"
    );

    if (!patient) return res.status(404).json({ error: "Selected patient account not found." });
    if (!caregiver) return res.status(404).json({ error: "Selected caregiver account not found." });

    const pId = patient.id || patient._id;
    const cId = caregiver.id || caregiver._id;

    if (!db.caregiverAssignments) db.caregiverAssignments = [];
    const existing = db.caregiverAssignments.find(
      (a) =>
        a.patientId === pId &&
        (a.caregiverId === cId || a.caregiverEmail?.toLowerCase() === caregiver.email.toLowerCase()) &&
        ["active", "pending"].includes(a.status)
    );

    if (existing) {
      return res.status(409).json({
        error: "An active or pending authorization already exists between this patient and caregiver.",
      });
    }

    const newAssignment = {
      id: `cg_assign_${Date.now()}`,
      patientId: pId,
      patientName: patient.name,
      patientEmail: patient.email,
      caregiverId: cId,
      caregiverName: caregiver.name,
      caregiverEmail: caregiver.email.toLowerCase(),
      status,
      permissions,
      revokedAt: status === "revoked" ? new Date().toISOString() : null,
      createdAt: new Date().toISOString(),
    };

    db.caregiverAssignments.unshift(newAssignment);
    if (!db.auditLogs) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `audit_${Date.now()}`,
      adminId: req.user.id,
      adminName: req.user.name,
      action: "CAREGIVER_AUTHORIZATION_CREATED",
      target: `${newAssignment.id} (${patient.name} -> ${caregiver.name})`,
      timestamp: new Date().toISOString(),
      details: `Authorized caregiver ${caregiver.email} for patient ${patient.email} with status ${status}.`,
    });

    saveLocalDb(db);
    return res.status(201).json(newAssignment);
  },

  async updateAssignment(req, res) {
    const { id } = req.params;
    const { patientId, caregiverId, status, permissions } = req.body;
    const validStatuses = ["active", "pending", "revoked"];
    if (status !== undefined && !validStatuses.includes(status)) {
      return res.status(400).json({ error: "Invalid delegation status. Must be active, pending, or revoked." });
    }

    const { buildIdQuery } = require("../utils");

    if (isMongoConnected()) {
      const User = require("../models/User");
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      const AuditLog = require("../models/AuditLog");

      const assign = await CaregiverAssignment.findOne(buildIdQuery(id));
      if (!assign) return res.status(404).json({ error: "Authorization record not found." });

      if (patientId && patientId !== assign.patientId) {
        const patient = await User.findOne({ ...buildIdQuery(patientId), role: "patient" });
        if (!patient) return res.status(404).json({ error: "Selected patient account not found." });
        assign.patientId = patient.id || String(patient._id);
        assign.patientName = patient.name;
        assign.patientEmail = patient.email;
      }

      if (caregiverId && caregiverId !== assign.caregiverId) {
        const caregiver = await User.findOne({ ...buildIdQuery(caregiverId), role: "caregiver" });
        if (!caregiver) return res.status(404).json({ error: "Selected caregiver account not found." });
        assign.caregiverId = caregiver.id || String(caregiver._id);
        assign.caregiverName = caregiver.name;
        assign.caregiverEmail = caregiver.email.toLowerCase();
      }

      if (status !== undefined) {
        assign.status = status;
        assign.revokedAt = status === "revoked" ? new Date() : null;
      }
      if (permissions !== undefined) {
        assign.permissions = permissions;
      }

      await assign.save();

      await AuditLog.create({
        id: `audit_${Date.now()}`,
        adminId: req.user.id,
        adminName: req.user.name,
        action: "CAREGIVER_AUTHORIZATION_UPDATED",
        target: `${assign.id} (${assign.patientName} -> ${assign.caregiverName})`,
        details: `Updated caregiver authorization: status=${assign.status}, permissions=${assign.permissions}.`,
      });

      return res.json(assign);
    }

    const db = getLocalDb();
    const assign = (db.caregiverAssignments || []).find((a) => a.id === id || a._id === id);
    if (!assign) return res.status(404).json({ error: "Authorization record not found." });

    if (patientId && patientId !== assign.patientId) {
      const patient = (db.users || []).find(
        (u) => (u.id === patientId || u._id === patientId) && u.role === "patient"
      );
      if (!patient) return res.status(404).json({ error: "Selected patient account not found." });
      assign.patientId = patient.id || patient._id;
      assign.patientName = patient.name;
      assign.patientEmail = patient.email;
    }

    if (caregiverId && caregiverId !== assign.caregiverId) {
      const caregiver = (db.users || []).find(
        (u) => (u.id === caregiverId || u._id === caregiverId) && u.role === "caregiver"
      );
      if (!caregiver) return res.status(404).json({ error: "Selected caregiver account not found." });
      assign.caregiverId = caregiver.id || caregiver._id;
      assign.caregiverName = caregiver.name;
      assign.caregiverEmail = caregiver.email.toLowerCase();
    }

    if (status !== undefined) {
      assign.status = status;
      assign.revokedAt = status === "revoked" ? new Date().toISOString() : null;
    }
    if (permissions !== undefined) {
      assign.permissions = permissions;
    }

    if (!db.auditLogs) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `audit_${Date.now()}`,
      adminId: req.user.id,
      adminName: req.user.name,
      action: "CAREGIVER_AUTHORIZATION_UPDATED",
      target: `${assign.id} (${assign.patientName} -> ${assign.caregiverName})`,
      timestamp: new Date().toISOString(),
      details: `Updated caregiver authorization: status=${assign.status}, permissions=${assign.permissions}.`,
    });

    saveLocalDb(db);
    return res.json(assign);
  },

  async getActivity(req, res) {
    if (isMongoConnected()) {
      const AuditLog = require("../models/AuditLog");
      const logs = await AuditLog.find({}).sort({ timestamp: -1 });
      return res.json(logs);
    }
    const db = getLocalDb();
    return res.json(db.auditLogs || []);
  },

  async getAnalytics(req, res) {
    let users = [];
    let medicines = [];
    let doseLogs = [];
    let prescriptions = [];
    let assignments = [];
    let schedules = [];

    if (isMongoConnected()) {
      const User = require("../models/User");
      const Medicine = require("../models/Medicine");
      const DoseLog = require("../models/DoseLog");
      const Prescription = require("../models/Prescription");
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      const MedicationSchedule = require("../models/MedicationSchedule");

      [users, medicines, doseLogs, prescriptions, assignments, schedules] = await Promise.all([
        User.find({}),
        Medicine.find({}),
        DoseLog.find({}),
        Prescription.find({}),
        CaregiverAssignment.find({}),
        MedicationSchedule.find({}),
      ]);
    } else {
      const db = getLocalDb();
      users = db.users || [];
      medicines = db.medicines || [];
      doseLogs = db.doseLogs || [];
      prescriptions = db.prescriptions || [];
      assignments = db.caregiverAssignments || [];
      schedules = db.schedules || [];
    }

    const adherence7 = adherenceService.calculateAdherence(doseLogs, 7);
    const adherence30 = adherenceService.calculateAdherence(doseLogs, 30);

    const activeMedicines = medicines.filter((m) => m.status === "active");
    const lowStockCount = activeMedicines.filter(
      (m) => refillService.calculateRefillEstimate(m, schedules).isLowStock
    ).length;

    return res.json({
      users: {
        total: users.length,
        active: users.filter((u) => u.status === "active").length,
        inactive: users.filter((u) => u.status !== "active").length,
        patients: users.filter((u) => u.role === "patient").length,
        caregivers: users.filter((u) => u.role === "caregiver").length,
        admins: users.filter((u) => u.role === "admin").length,
      },
      medications: {
        total: medicines.length,
        active: activeMedicines.length,
        archived: medicines.filter((m) => m.status === "archived").length,
        lowStockCount,
      },
      adherence: {
        sevenDay: adherence7,
        thirtyDay: adherence30,
        pendingToday: doseLogs.filter(
          (d) => d.status === "pending" && d.date === new Date().toISOString().split("T")[0]
        ).length,
      },
      prescriptions: {
        total: prescriptions.length,
        confirmed: prescriptions.filter((p) => p.status === "confirmed").length,
        pendingReview: prescriptions.filter((p) => p.status === "pending_review").length,
      },
      authorizations: {
        total: assignments.length,
        active: assignments.filter((a) => a.status === "active").length,
        pending: assignments.filter((a) => a.status === "pending").length,
        revoked: assignments.filter((a) => a.status === "revoked").length,
      },
    });
  },

  async getSettings(req, res) {
    const db = getLocalDb();
    return res.json(db.settings || {
      gracePeriodMinutes: 60,
      lowStockThresholdDays: 7,
      ocrConfidenceThreshold: 0.7,
      reminderWindowMinutes: 15,
      maxSnoozeMinutes: 30,
    });
  },

  async updateSettings(req, res) {
    const db = getLocalDb();
    db.settings = { ...db.settings, ...req.body };

    if (!db.auditLogs) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `audit_${Date.now()}`,
      adminId: req.user.id,
      adminName: req.user.name,
      action: "SYSTEM_SETTINGS_UPDATE",
      target: "Platform Configuration",
      timestamp: new Date().toISOString(),
      details: "Platform administrative thresholds updated.",
    });

    saveLocalDb(db);
    return res.json(db.settings);
  },
};

module.exports = {
  authController,
  medicineController,
  prescriptionController,
  scheduleController,
  refillController,
  caregiverController,
  adminController,
};
