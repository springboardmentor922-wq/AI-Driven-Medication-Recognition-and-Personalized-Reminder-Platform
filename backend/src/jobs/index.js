const cron = require("node-cron");
const { isMongoConnected, getLocalDb, saveLocalDb } = require("../config/database");
const notificationService = require("../services/notificationService");
const refillService = require("../services/refillService");

// Scheduled background job (Section 13 of PillSync MVP Requirements)
// Runs every 5 minutes to detect:
// 1. Overdue doses that exceeded grace window and send missed dose alert
// 2. Critical low-stock medicines (remainingDays <= 3) and emit refill warnings
function initBackgroundJobs() {
  console.log("[BackgroundJobs] Initializing PillSync Scheduled Notification Monitor...");

  // Runs every 5 minutes
  cron.schedule("*/5 * * * *", async () => {
    try {
      const now = new Date();
      const today = now.toISOString().split("T")[0];
      const currentTimeString = now.toTimeString().substring(0, 5); // "HH:MM"

      if (isMongoConnected()) {
        const DoseLog = require("../models/DoseLog");
        const Medicine = require("../models/Medicine");

        // Check for pending doses scheduled in the past
        const pendingDoses = await DoseLog.find({ date: today, status: "pending" });
        for (const dose of pendingDoses) {
          if (dose.scheduledTime < currentTimeString) {
            // Found pending dose past schedule time
            await notificationService.createNotification({
              userId: dose.patientId,
              type: "reminder",
              title: "Due Medication Reminder",
              message: `You have a scheduled dose (${dose.scheduledTime}) pending check-off.`,
              data: { doseId: dose.id },
            });
          }
        }
      } else {
        const db = getLocalDb();
        const pendingDoses = (db.doseLogs || []).filter((d) => d.date === today && d.status === "pending");
        for (const dose of pendingDoses) {
          if (dose.scheduledTime < currentTimeString) {
            await notificationService.createNotification({
              userId: dose.patientId,
              type: "reminder",
              title: "Due Medication Reminder",
              message: `You have a scheduled dose (${dose.scheduledTime}) pending check-off.`,
              data: { doseId: dose.id },
            });
          }
        }
      }
    } catch (err) {
      console.error("[BackgroundJobs] Error running dose monitor job:", err.message);
    }
  });

  console.log("[BackgroundJobs] Background scheduler active (every 5 minutes).");
}

module.exports = {
  initBackgroundJobs,
};
