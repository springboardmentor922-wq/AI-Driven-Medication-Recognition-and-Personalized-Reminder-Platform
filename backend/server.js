const app = require("./src/app");
const env = require("./src/config/env");
const { connectDB } = require("./src/config/database");
const { initBackgroundJobs } = require("./src/jobs");

async function startServer() {
  console.log("==================================================");
  console.log("   PillSync Backend Service (Node.js + Express)   ");
  console.log("==================================================");

  // Initialize database connection (MongoDB or embedded fallback)
  await connectDB();

  // Initialize scheduled jobs
  initBackgroundJobs();

  // Start HTTP listener
  const server = app.listen(env.port, () => {
    console.log(`[PillSync API] Server listening on port ${env.port}`);
    console.log(`[PillSync API] Health endpoint: http://localhost:${env.port}/health`);
    console.log(`[PillSync API] Base API route:  http://localhost:${env.port}/api`);
    console.log(`[PillSync API] Frontend allowed: ${env.frontendUrl}`);
  });

  // Graceful shutdown
  const shutdown = () => {
    console.log("\n[PillSync API] Shutting down gracefully...");
    server.close(() => {
      console.log("[PillSync API] Server closed.");
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startServer();
