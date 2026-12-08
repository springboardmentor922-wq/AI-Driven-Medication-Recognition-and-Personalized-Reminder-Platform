const { isMongoConnected, getLocalDb, saveLocalDb } = require("../config/database");

async function createNotification({ userId, type, title, message, data = {} }) {
  const newNotif = {
    id: `notif_${Date.now()}`,
    userId,
    type,
    title,
    message,
    data,
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  if (isMongoConnected()) {
    const Notification = require("../models/Notification");
    return Notification.create(newNotif);
  }

  const db = getLocalDb();
  if (!db.notifications) db.notifications = [];
  db.notifications.unshift(newNotif);
  saveLocalDb(db);
  return newNotif;
}

async function getUserNotifications(userId) {
  if (isMongoConnected()) {
    const Notification = require("../models/Notification");
    return Notification.find({ userId }).sort({ createdAt: -1 });
  }

  const db = getLocalDb();
  return (db.notifications || []).filter((n) => n.userId === userId);
}

async function markNotificationAsRead(id, userId) {
  if (isMongoConnected()) {
    const Notification = require("../models/Notification");
    return Notification.findOneAndUpdate(
      { $or: [{ id }, { _id: id }], userId },
      { isRead: true },
      { new: true }
    );
  }

  const db = getLocalDb();
  const notif = (db.notifications || []).find((n) => (n.id === id || n._id === id) && n.userId === userId);
  if (notif) {
    notif.isRead = true;
    saveLocalDb(db);
    return notif;
  }
  return null;
}

module.exports = {
  createNotification,
  getUserNotifications,
  markNotificationAsRead,
};
