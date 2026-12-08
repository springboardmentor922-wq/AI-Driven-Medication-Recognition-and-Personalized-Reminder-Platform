require("dotenv").config();

module.exports = {
  port: parseInt(process.env.PORT, 10) || 5000,
  nodeEnv: process.env.NODE_ENV || "development",
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/pillsync",
  jwtSecret: process.env.JWT_SECRET || "pillsync_secure_jwt_secret_key_2026_ndhm",
  aiServiceUrl: process.env.AI_SERVICE_URL || "http://localhost:8000",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
  gracePeriodMinutes: parseInt(process.env.GRACE_PERIOD_MINUTES, 10) || 60,
  lowStockThresholdDays: parseInt(process.env.LOW_STOCK_THRESHOLD_DAYS, 10) || 7,
  aiServiceTimeoutMs: parseInt(process.env.AI_SERVICE_TIMEOUT_MS, 10) || 60000,
};
