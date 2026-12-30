import test from "node:test";
import assert from "node:assert/strict";
import { formatMedicineDose, formatReminderMessage } from "./medicines.js";

test("formats medicine strength, dose amount, and dose unit", () => {
  assert.equal(
    formatMedicineDose({ strength: "500 mg", dosage_amount: "1", dosage_unit: "tablet" }),
    "500 mg - 1 tablet",
  );
});

test("keeps legacy combined dosage text without duplicating its unit", () => {
  assert.equal(
    formatMedicineDose({ strength: "500 mg", dosage_amount: "1 tablet" }),
    "500 mg - 1 tablet",
  );
});

test("reminder content includes the actual medicine name, dosage, and scheduled time", () => {
  assert.equal(
    formatReminderMessage(
      { name: "Metformin", strength: "500 mg", dosage_amount: "1", dosage_unit: "tablet" },
      "8:00 PM",
    ),
    "Medicine: Metformin\nDosage: 500 mg - 1 tablet\nScheduled time: 8:00 PM",
  );
});
