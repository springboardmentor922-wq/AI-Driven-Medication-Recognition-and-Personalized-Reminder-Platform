const mongoose = require("mongoose");
const env = require("./env");
const path = require("path");
const fs = require("fs");

let isMongoConnected = false;

// Embedded Data Store for instant development fallback when local MongoDB is not running
const DATA_DIR = path.join(__dirname, "../../data");
const DB_FILE = path.join(DATA_DIR, "db.json");

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const seedData = require("../utils/seedData");
    fs.writeFileSync(DB_FILE, JSON.stringify(seedData, null, 2), "utf8");
  }
}

function getLocalDb() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(DB_FILE, "utf8");
    return JSON.parse(raw);
  } catch (e) {
    const seedData = require("../utils/seedData");
    return seedData;
  }
}

function saveLocalDb(data) {
  ensureDataFile();
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf8");
}

async function connectDB() {
  try {
    // Attempt Mongoose connection with 3-second timeout
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 3000,
    });
    isMongoConnected = true;
    console.log(`[Database] MongoDB Connected Successfully: ${env.mongoUri}`);
  } catch (err) {
    isMongoConnected = false;
    console.warn(`[Database] MongoDB not available (${err.message}).`);
    console.log("[Database] Operating seamlessly using Embedded Persistent Storage (data/db.json).");
    ensureDataFile();
  }
}

module.exports = {
  connectDB,
  isMongoConnected: () => isMongoConnected,
  getLocalDb,
  saveLocalDb,
};
