import mongoose from "mongoose";
import { z } from "zod";
import { IANAZone } from "luxon";
const ref = mongoose.Schema.Types.ObjectId;
export const User = mongoose.model(
  "User",
  new mongoose.Schema(
    {
      name: String,
      email: { type: String, unique: true },
      hash: { type: String, select: false },
      zone: String,
      alerts: { type: Boolean, default: false },
    },
    { timestamps: true },
  ),
);
export const Medicine = mongoose.model(
  "Medicine",
  new mongoose.Schema(
    {
      owner: { type: ref, ref: "User", index: true },
      name: String,
      strength: String,
      notes: String,
      times: [String],
      start: String,
      end: String,
      archived: { type: Boolean, default: false },
    },
    { timestamps: true },
  ),
);
// Snapshot the label so editing a medicine never rewrites past days.
const dose = new mongoose.Schema({
  owner: { type: ref, ref: "User" },
  medicine: { type: ref, ref: "Medicine" },
  day: String,
  time: String,
  name: String,
  strength: String,
  notes: String,
  due: Date,
  taken: Date,
  claimed: Date,
  sent: Date,
});
dose.index({ owner: 1, day: 1, medicine: 1, time: 1 }, { unique: true });
export const Dose = mongoose.model("Dose", dose);
export const profile = z.object({
  name: z.string().trim().min(1).max(80),
  zone: z.string().refine(IANAZone.isValidZone, "Invalid time zone"),
  alerts: z.boolean(),
});
export const login = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z
    .string()
    .min(8)
    .refine((s) => Buffer.byteLength(s) <= 72, "Use at most 72 password bytes"),
});
export const signup = login.extend({ ...profile.omit({ alerts: true }).shape });
export const label = z.object({
  name: z.string().trim().min(1).max(100),
  strength: z.string().trim().max(80),
  notes: z.string().trim().max(300),
});
export const prescription = label
  .extend({
    times: z
      .array(z.iso.time({ precision: -1 }))
      .min(1)
      .max(12)
      .refine((a) => new Set(a).size === a.length, "Choose distinct times"),
    start: z.iso.date(),
    end: z.union([z.literal(""), z.iso.date()]),
  })
  .refine((m) => !m.end || m.end >= m.start, "End date must follow start date");
