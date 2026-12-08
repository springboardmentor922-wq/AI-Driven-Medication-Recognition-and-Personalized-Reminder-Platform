const { connectDB, isMongoConnected, saveLocalDb } = require("../config/database");
const seedData = require("./seedData");

async function seed() {
  console.log("[Seed] Starting PillSync MVP Data Seeding...");
  await connectDB();

  if (isMongoConnected()) {
    try {
      const User = require("../models/User");
      const Medicine = require("../models/Medicine");
      const MedicationSchedule = require("../models/MedicationSchedule");
      const DoseLog = require("../models/DoseLog");
      const Prescription = require("../models/Prescription");
      const CaregiverAssignment = require("../models/CaregiverAssignment");
      const Notification = require("../models/Notification");
      const AuditLog = require("../models/AuditLog");

      // Clear existing records
      await Promise.all([
        User.deleteMany({}),
        Medicine.deleteMany({}),
        MedicationSchedule.deleteMany({}),
        DoseLog.deleteMany({}),
        Prescription.deleteMany({}),
        CaregiverAssignment.deleteMany({}),
        Notification.deleteMany({}),
        AuditLog.deleteMany({}),
      ]);

      // Insert Seed Data
      await User.insertMany(seedData.users);
      await Medicine.insertMany(seedData.medicines);
      await MedicationSchedule.insertMany(seedData.schedules);
      await DoseLog.insertMany(seedData.doseLogs);
      await Prescription.insertMany(seedData.prescriptions);
      await CaregiverAssignment.insertMany(seedData.caregiverAssignments);
      await Notification.insertMany(seedData.notifications);
      await AuditLog.insertMany(seedData.auditLogs);

      console.log("[Seed] MongoDB Seeding Completed Successfully!");
    } catch (err) {
      console.error("[Seed] MongoDB Seeding Failed:", err.message);
    }
  }

  // Also ensure local db.json is updated
  saveLocalDb(seedData);
  console.log("[Seed] Local Persistent Storage (data/db.json) Seeded Successfully!");
  process.exit(0);
}

if (require.main === module) {
  seed();
}

module.exports = seed;
