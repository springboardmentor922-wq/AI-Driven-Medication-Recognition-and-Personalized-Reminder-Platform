import dns from "node:dns";

import { existsSync } from "node:fs";

// Prioritize IPv4 connections
dns.setDefaultResultOrder("ipv4first");

if (existsSync("backend/.env")) process.loadEnvFile("backend/.env");
const { MONGODB_URI, SESSION_SECRET, PORT } = process.env;
if (!MONGODB_URI || !(SESSION_SECRET?.length >= 32))
  throw Error(
    "Set MONGODB_URI and a 32+ character SESSION_SECRET in backend/.env",
  );
const { default: mongoose } = await import("mongoose");
await mongoose.connect(MONGODB_URI);
const { default: app } = await import("./app.js");
const { Dose, User } = await import("./models.js");
await Promise.all([Dose.init(), User.init()]);
const { tick } = await import("./reminders.js");
// Wait for one pass to finish before starting another.
async function run() {
  try {
    await tick();
  } catch {
    console.error("Worker unavailable");
  } finally {
    setTimeout(run, 30000);
  }
}
run();
app.listen(PORT || 5050, "0.0.0.0", () =>
  console.log("PillSync listening on", PORT || 5050),
);
