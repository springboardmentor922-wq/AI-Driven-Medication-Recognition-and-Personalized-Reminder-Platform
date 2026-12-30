import assert from "node:assert/strict";
import test from "node:test";
import { getMissingPrescriptionFields, parsePrescriptionFields } from "./prescriptionFields.js";

test("parses labeled medicine details and confirmed schedule times", () => {
  const fields = parsePrescriptionFields(
    "Medicine: Amoxicillin 500 mg\nDose: Take 1 capsule twice daily at 08:00 AM and 8:00 PM\nDuration: 7 days",
  );

  assert.equal(fields.name, "Amoxicillin");
  assert.equal(fields.strength, "500 mg");
  assert.equal(fields.medicine_type, "Capsule");
  assert.equal(fields.dosage_amount, "1");
  assert.equal(fields.dosage_unit, "capsule");
  assert.equal(fields.units_per_dose, "1");
  assert.equal(fields.frequency, "twice_daily");
  assert.equal(fields.duration_days, "7");
  assert.deepEqual(fields.timing_slots, [
    { period: "morning", time: "08:00" },
    { period: "evening", time: "20:00" },
  ]);
});

test("extracts common unlabelled prescription lines without a Medicine label", () => {
  const fields = parsePrescriptionFields(
    "Rx\nTab. Amoxicillin 500 mg\nTake 1 tablet BID for 7 days",
  );

  assert.equal(fields.name, "Amoxicillin");
  assert.equal(fields.strength, "500 mg");
  assert.equal(fields.medicine_type, "Tablet");
  assert.equal(fields.dosage_amount, "1");
  assert.equal(fields.dosage_unit, "tablet");
  assert.equal(fields.frequency, "twice_daily");
  assert.equal(fields.duration_days, "7");
});

test("does not infer a dose, frequency, or current stock from package quantity text", () => {
  const fields = parsePrescriptionFields("Medicine: Example medicine\nPackage contains 20 tablets");

  assert.equal(fields.name, "Example medicine");
  assert.equal(fields.medicine_type, "Tablet");
  assert.equal(fields.initial_quantity, 20);
  assert.equal(fields.quantity_unit, "tablets");
  assert.equal("current_stock" in fields, false);
  assert.equal("dosage_amount" in fields, false);
  assert.equal("units_per_dose" in fields, false);
  assert.equal("frequency" in fields, false);
  assert.equal("timing_slots" in fields, false);
});

test("extracts food instructions, current stock, and an explicitly recorded refill threshold", () => {
  const fields = parsePrescriptionFields(
    "Medicine: Example medicine\nTake 1 tablet after food once daily at 08:00\nCurrent stock: 8 tablets\nLow-stock threshold: 3",
  );

  assert.equal(fields.food_instruction, "after");
  assert.equal(fields.current_stock, 8);
  assert.equal(fields.low_stock_threshold, 3);
});

test("accepts explicit 12-hour times without inventing unspecified fields", () => {
  const fields = parsePrescriptionFields("Medicine: Example medicine\nTake 1 tablet at 8 AM\nOnce daily");

  assert.equal(fields.frequency, "once_daily");
  assert.deepEqual(fields.timing_slots, [{ period: "morning", time: "08:00" }]);
  assert.equal("duration_days" in fields, false);
});

test("accepts a complete OCR result and identifies only missing required details", () => {
  const fields = parsePrescriptionFields(
    "Medicine: Amoxicillin 500 mg\nTake 1 capsule twice daily at 08:00 AM and 8:00 PM with food\nDuration: 7 days\nDispense: 14 capsules\nCurrent stock: 12 capsules\nLow-stock threshold: 4",
  );

  assert.deepEqual(getMissingPrescriptionFields(fields), []);
  assert.deepEqual(getMissingPrescriptionFields({
    ...fields,
    timing_slots: [{ period: "morning", time: "08:00" }],
    duration_days: undefined,
    current_stock: undefined,
    low_stock_threshold: undefined,
    food_instruction: undefined,
  }), ["the exact dose times", "treatment duration", "current stock", "low-stock threshold", "food instructions"]);
  assert.deepEqual(getMissingPrescriptionFields({ ...fields, current_stock: 15 }), ["current stock"]);
  assert.deepEqual(getMissingPrescriptionFields({
    ...fields,
    frequency: "custom",
    timing_slots: [{ period: "morning", time: "08:00" }],
  }), []);
});
