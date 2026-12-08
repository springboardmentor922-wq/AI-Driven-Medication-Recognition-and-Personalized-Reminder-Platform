const mongoose = require("mongoose");

const NotificationSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true },
    userId: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: ["reminder", "missed_dose", "low_stock", "refill", "caregiver_alert", "system"],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.Notification || mongoose.model("Notification", NotificationSchema);
