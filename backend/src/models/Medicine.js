const mongoose = require("mongoose");

const MedicineSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true },
    patientId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    strength: { type: String, default: "" },
    usage: { type: String, default: "" },
    dosagePerIntake: { type: Number, default: 1, min: 0.1 },
    dosageUnit: { type: String, default: "tablet" },
    frequency: {
      type: String,
      enum: ["once_daily", "twice_daily", "three_times_daily", "four_times_daily", "as_needed"],
      default: "once_daily",
    },
    instructions: { type: String, default: "" },
    startDate: { type: String, required: true },
    endDate: { type: String, default: null },
    initialStock: { type: Number, default: 30 },
    currentStock: { type: Number, default: 30 },
    lowStockThreshold: { type: Number, default: 7 },
    status: {
      type: String,
      enum: ["active", "completed", "archived"],
      default: "active",
      index: true,
    },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Medicine || mongoose.model("Medicine", MedicineSchema);
