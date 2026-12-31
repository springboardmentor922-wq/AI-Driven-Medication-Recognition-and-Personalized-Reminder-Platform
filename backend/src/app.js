import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import helmet from "helmet";
import session from "express-session";
import MongoStore from "connect-mongo";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  Medicine,
  Dose,
  User,
  profile,
  signup,
  login,
  prescription,
} from "./models.js";
import { today, syncDay, mailReady } from "./reminders.js";
import { scan } from "./scan.js";
const app = express(),
  api = express.Router();
const env = process.env,
  prod = env.NODE_ENV === "production";
const origin = env.FRONTEND_ORIGIN || "http://localhost:5173";
if (prod && !env.FRONTEND_ORIGIN) throw Error("Set FRONTEND_ORIGIN");
if (prod) app.set("trust proxy", 1);
app.use(helmet(), cors({ origin, credentials: true }));
// Health check endpoint for Render
app.get("/health", (req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;

  return res.status(databaseConnected ? 200 : 503).json({
    success: databaseConnected,
    message: databaseConnected
      ? "PillSync backend is running"
      : "Database unavailable",
  });
});

app.use("/api", api);
app.use(express.static("frontend/dist"));
api.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "GET" && req.get("origin") !== origin)
    return res.status(403).json({ error: "Invalid origin" });
  next();
});
const limit = (n) =>
  rateLimit({
    windowMs: 60000,
    limit: n,
    message: { error: "Too many requests. Try again in a minute." },
  });
api.use(
  limit(180),
  express.json({ limit: "16kb" }),
  session({
    name: "psid",
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ client: mongoose.connection.getClient() }),
    cookie: {
      httpOnly: true,
      secure: prod,
      sameSite: "lax",
      maxAge: 7 * 86400000,
    },
  }),
);
api.post(["/signup", "/login"], limit(12), async (req, res) => {
  let user;
  if (req.path === "/signup") {
    const { password, ...data } = signup.parse(req.body);
    user = await User.create({
      ...data,
      hash: await bcrypt.hash(password, 12),
    });
  } else {
    const { email, password } = login.parse(req.body);
    user = await User.findOne({ email }).select("+hash");
    if (!user || !(await bcrypt.compare(password, user.hash)))
      return res.status(401).json({ error: "Incorrect email or password" });
  }
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "Session failed" });
    req.session.uid = user.id;
    res.json({ ok: true });
  });
});
api.post("/logout", (req, res) =>
  req.session.destroy((err) =>
    err
      ? res.status(500).json({ error: "Logout failed" })
      : res.clearCookie("psid").json({ ok: true }),
  ),
);
// Always derive ownership from the authenticated session.
api.use(async (req, res, next) => {
  req.user = req.session.uid && (await User.findById(req.session.uid));
  if (!req.user) return res.status(401).json({ error: "Please sign in" });
  req.owner = req.user._id;
  next();
});
api.get("/home", async ({ user, owner }, res) => {
  const meds = await syncDay(user),
    day = today(user);
  const doses = await Dose.find({ owner, day }).sort({ time: 1 });
  res.json({ user, meds, doses, day, mailReady, now: new Date() });
});
api.get("/history", async ({ owner, query }, res) => {
  const day = z.iso.date().parse(query.day);
  res.json(await Dose.find({ owner, day }).sort({ time: 1 }));
});
api.put("/profile", async ({ user, owner, body }, res) => {
  const data = profile.parse(body);
  // Check Brevo configuration before enabling reminders
  if (data.alerts && !mailReady) {
    return res.status(400).json({
      error: "Email service is not configured.",
    });
  }

  if (user.zone !== data.zone)
    await Dose.deleteMany({ owner, day: today(user), taken: null, sent: null });
  await User.updateOne({ _id: owner }, data);
  res.json({ ok: true });
});
api.post(
  "/scan",
  limit(5),
  express.raw({ type: ["image/png", "image/jpeg"], limit: "4mb" }),
  scan,
);
api.post("/medicines", async ({ owner, body }, res) =>
  res
    .status(201)
    .json(await Medicine.create({ ...prescription.parse(body), owner })),
);
api.route("/medicines/:id").put(change).delete(change);
async function change(req, res) {
  const { owner, params, user } = req;
  const data =
    req.method === "DELETE" ? { archived: true } : prescription.parse(req.body);
  const m = await Medicine.findOneAndUpdate(
    { owner, _id: params.id, archived: false },
    data,
  );
  if (!m) return res.status(404).json({ error: "Medicine not found" });
  // Only rebuild unfinished reminders. Keep completed logs and sent reminders at unchanged times.
  const keep =
    data.start <= today(user) && (!data.end || data.end >= today(user))
      ? data.times
      : [];
  await Dose.deleteMany({
    owner,
    medicine: m._id,
    day: today(user),
    taken: null,
    $or: [{ time: { $nin: keep } }, { sent: null }],
  });
  res.json({ ok: true });
}
api.patch("/doses/:id", async ({ params, owner, body }, res) => {
  const { taken } = z.object({ taken: z.boolean() }).parse(body);
  const d = await Dose.findOneAndUpdate(
    { _id: params.id, owner, taken: taken ? null : { $ne: null } },
    { taken: taken ? new Date() : null },
    { returnDocument: "after" },
  );
  if (!d)
    return res
      .status(409)
      .json({ error: "Dose changed. Refresh your schedule." });
  res.json(d);
});
api.use((err, req, res, next) => {
  if (err instanceof z.ZodError)
    return res.status(400).json({ error: err.issues[0].message });
  if (err.code === 11000)
    return res
      .status(409)
      .json({ error: "Duplicate entry. Check your email or refresh." });
  if (err.status === 413)
    return res.status(413).json({ error: "Upload must be under 4 MB" });
  if (err.name === "CastError" || err.status === 400)
    return res.status(400).json({ error: "Invalid request" });
  res.status(500).json({ error: "Request failed. Please retry." });
});
export default app;

