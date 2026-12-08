const mongoose = require("mongoose");

const PrescriptionSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true },
    patientId: { type: String, required: true, index: true },
    fileName: { type: String, required: true },
    fileUrl: { type: String, required: true },
    fileSize: { type: Number },
    mimeType: { type: String },
    uploadedAt: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ["pending_review", "confirmed", "rejected"],
      default: "pending_review",
      index: true,
    },
    extractedData: { type: mongoose.Schema.Types.Mixed, default: {} },
    extractedMedicines: { type: mongoose.Schema.Types.Mixed, default: [] },
    confirmedAt: { type: Date, default: null },
    reviewNotes: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Prescription || mongoose.model("Prescription", PrescriptionSchema);
