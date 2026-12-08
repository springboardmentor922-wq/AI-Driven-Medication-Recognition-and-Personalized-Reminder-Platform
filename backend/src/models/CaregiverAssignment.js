const mongoose = require("mongoose");

const CaregiverAssignmentSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    patientEmail: { type: String, required: true },
    caregiverId: { type: String, default: "usr_pending" },
    caregiverName: { type: String, default: "Authorized Caregiver" },
    caregiverEmail: { type: String, required: true, lowercase: true, index: true },
    status: {
      type: String,
      enum: ["pending", "active", "revoked"],
      default: "active",
      index: true,
    },
    permissions: { type: String, default: "read_only" },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.CaregiverAssignment ||
  mongoose.model("CaregiverAssignment", CaregiverAssignmentSchema);
