const mongoose = require("mongoose");

const MedicationScheduleSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true },
    patientId: { type: String, required: true, index: true },
    medicineId: { type: String, required: true, index: true },
    times: [{ type: String, required: true }], // e.g. ["08:30", "20:30"]
    startDate: { type: String, required: true },
    endDate: { type: String, default: null },
    timezone: { type: String, default: "Asia/Kolkata" },
    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
    },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.MedicationSchedule ||
  mongoose.model("MedicationSchedule", MedicationScheduleSchema);
