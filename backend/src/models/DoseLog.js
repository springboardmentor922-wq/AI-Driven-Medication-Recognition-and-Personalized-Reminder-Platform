const mongoose = require("mongoose");

const DoseLogSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true },
    patientId: { type: String, required: true, index: true },
    medicineId: { type: String, required: true, index: true },
    scheduleId: { type: String, required: true, index: true },
    scheduledTime: { type: String, required: true }, // e.g. "08:30"
    date: { type: String, required: true, index: true }, // YYYY-MM-DD
    status: {
      type: String,
      enum: ["pending", "taken", "missed", "snoozed"],
      default: "pending",
      index: true,
    },
    takenAt: { type: Date, default: null },
    snoozedUntil: { type: Date, default: null },
    notes: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.models.DoseLog || mongoose.model("DoseLog", DoseLogSchema);
