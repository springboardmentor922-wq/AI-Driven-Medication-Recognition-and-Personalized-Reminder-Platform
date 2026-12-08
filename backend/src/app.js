const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const env = require("./config/env");
const routes = require("./routes");
const errorHandler = require("./middleware/errorHandler");

const app = express();

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve uploaded prescription images statically
app.use("/uploads", express.static(uploadsDir));

// Security and CORS middleware
app.use(
  cors({
    origin: [env.frontendUrl, "http://localhost:3000", "http://127.0.0.1:3000"],
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Body parsers
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

// Request logging in development
if (env.nodeEnv !== "production") {
  app.use((req, res, next) => {
    console.log(`[HTTP] ${req.method} ${req.url}`);
    next();
  });
}

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "PillSync Express API Backend",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Mount application API routes at /api
app.use("/api", routes);

// Centralized error handler
app.use(errorHandler);

module.exports = app;
