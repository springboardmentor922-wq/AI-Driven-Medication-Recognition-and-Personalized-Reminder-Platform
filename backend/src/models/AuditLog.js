const mongoose = require("mongoose");

const AuditLogSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true },
    adminId: { type: String, required: true, index: true },
    adminName: { type: String, required: true },
    action: { type: String, required: true },
    target: { type: String, required: true },
    details: { type: String, default: "" },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.models.AuditLog || mongoose.model("AuditLog", AuditLogSchema);
