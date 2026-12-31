import { DateTime } from "luxon";

import {
  User,
  Medicine,
  Dose,
} from "./models.js";

import {
  sendEmail,
  mailReady,
} from "./email.js";

// Keep compatibility with existing app.js
export { mailReady };

// Get today's date according to the user's timezone
export function today(u) {

  return DateTime.now()
    .setZone(u.zone)
    .toISODate();
}

// Generate today's medication schedules
export async function syncDay(u) {

  const owner = u._id;

  const day = today(u);

  // Find active medicines belonging to this user
  const meds = await Medicine.find({
    owner,
    archived: false,
  });

  const ops = [];

  for (const m of meds) {

    // Skip medicines outside their active date range
    if (m.start > day || (m.end && m.end < day)) {
      continue;
    }

    // Create one dose for every scheduled time
    for (const time of m.times) {

      const key = {
        owner,
        day,
        time,
        medicine: m._id,
      };

      // Convert user's local reminder time to UTC
      const due = DateTime.fromISO(
        day + "T" + time,
        {
          zone: u.zone,
        }
      ).toJSDate();

      ops.push({

        updateOne: {

          filter: key,

          update: {

            // Create only if the dose does not exist
            $setOnInsert: {
              ...key,
              due,
              name: m.name,
              strength: m.strength,
              notes: m.notes,
            },
          },

          upsert: true,
        },
      });
    }
  }

  // Execute database operations together
  if (ops.length) {
    await Dose.bulkWrite(ops);
  }

  return meds;
}

// Background reminder worker
export async function tick() {

  // Process users one by one
  for await (const u of User.find().cursor()) {

    try {

      // Generate today's medication schedules
      await syncDay(u);

      // Skip if email is disabled
      if (!mailReady || !u.alerts) {
        continue;
      }

      const now = Date.now();

      // Find pending reminders
      const filter = {

        owner: u._id,

        // Medicine has not been taken
        taken: null,

        // Reminder has not already been sent
        sent: null,

        // Reminder is due within the last 15 minutes
        due: {
          $lte: new Date(now),
          $gt: new Date(now - 15 * 60 * 1000),
        },

        // Retry previously claimed reminders after 3 minutes
        $or: [
          {
            claimed: null,
          },
          {
            claimed: {
              $lt: new Date(now - 3 * 60 * 1000),
            },
          },
        ],
      };

      let d;

      // Claim one reminder before sending
      while (
        (d = await Dose.findOneAndUpdate(
          filter,
          {
            $set: {
              claimed: new Date(),
            },
          },
          {
            returnDocument: "after",
          }
        ))
      ) {

        try {

          // Send reminder through Brevo
          await sendEmail({

            to: u.email,

            subject: "PillSync | Scheduled Reminder",

            text: `
Hello,

You have a scheduled reminder.

Scheduled time: ${d.time}
Timezone: ${u.zone}

Please open your PillSync dashboard
to review your schedule.

Regards,
PillSync Team
            `.trim(),

          });

          // Record successful Brevo acceptance
          await Dose.updateOne(
            {
              _id: d._id,
            },
            {
              $set: {
                sent: new Date(),
              },
            }
          );

          console.log("Reminder recorded successfully");

        } catch (error) {

          // Do not log user or medication details
          console.error("Reminder processing failed:", {
            name: error.name,
            code: error.code,
          });
        }
      }

    } catch (error) {

      console.error("Schedule refresh failed:", {
        name: error.name,
        code: error.code,
      });
    }
  }
}