import assert from 'node:assert/strict'
import test from 'node:test'
import {
  extractMedicineFields,
  extractMedicineResult,
  MAX_IMAGE_SIZE_BYTES,
  validateMedicineImage,
} from './medicineOcr.js'

test('extracts only clearly labeled or unambiguous medicine details', () => {
  const fields = extractMedicineFields(
    [
      'Medicine Name: Amoxicillin',
      'Brand Name: Example Brand',
      '500 mg',
      'Tablets',
      'EXP: 08/2028',
      'Batch No: AB1234',
      'Manufacturer: Example Labs',
    ].join('\n'),
  )

  assert.deepEqual(fields, {
    medicine_name: 'Amoxicillin',
    medicine_type: 'tablet',
    dosage: '500 mg',
    brand_name: 'Example Brand',
    expiry_date: '2028-08-31',
    batch_number: 'AB1234',
    manufacturer: 'Example Labs',
  })
})

test('identifies an unlabeled product name but leaves ambiguous form blank', () => {
  const fields = extractMedicineFields(
    'OMEGA-3 1000 mg\n250 mg capsules and tablets',
  )

  assert.equal(fields.medicine_name, 'OMEGA-3')
  assert.equal(fields.dosage, '1000 mg')
  assert.equal(fields.medicine_type, '')
  assert.equal(fields.brand_name, '')
})

test('extracts syrup label and explicit prescription information', () => {
  const result = extractMedicineResult([
    'Brand Name: Example Cough Relief',
    'Active Ingredient: dextromethorphan',
    '100 ml Syrup',
    'Strength: 15 mg/5 ml',
    'Take 5 ml twice daily after food at 8:00 AM and 8:00 PM',
    'EXP 12/2028',
    'Batch No: SYR500',
  ].join('\n'))

  assert.equal(result.fields.brand_name, 'Example Cough Relief')
  assert.equal(result.fields.generic_name, 'dextromethorphan')
  assert.equal(result.fields.medicine_type, 'syrup')
  assert.equal(result.fields.total_quantity, '100 ml')
  assert.equal(result.fields.dosage_per_dose, '5 ml')
  assert.equal(result.fields.frequency, 'twice daily')
  assert.deepEqual(result.fields.scheduled_times, ['08:00', '20:00'])
  assert.equal(result.fields.food_instructions, 'after food')
  assert.equal(result.fields.expiry_date, '2028-12-31')
  assert.equal(result.fields.batch_number, 'SYR500')
})

test('keeps manufacturer separate from an unlabeled medicine name', () => {
  const result = extractMedicineResult([
    'NEXA 20 mg tablet',
    'Generic Name: cetirizine',
    'Marketed by: Example Healthcare Ltd.',
  ].join('\n'))

  assert.equal(result.fields.medicine_name, 'NEXA')
  assert.equal(result.fields.dosage, '20 mg')
  assert.equal(result.fields.medicine_type, 'tablet')
  assert.equal(result.fields.generic_name, 'cetirizine')
  assert.equal(result.fields.manufacturer, '')
})

test('extracts multiple prescription medicines without sharing their dosage', () => {
  const result = extractMedicineResult([
    '1. Amlodipine 5 mg tablet - Take 1 tablet once daily at 08:00 AM',
    '2. Metformin 500 mg tablet - Take 1 tablet twice daily at 08:00 PM',
  ].join('\n'))

  assert.equal(result.medicines.length, 2)
  assert.equal(result.medicines[0].fields.medicine_name, 'Amlodipine')
  assert.equal(result.medicines[0].fields.dosage, '5 mg')
  assert.equal(result.medicines[0].fields.frequency, 'once daily')
  assert.deepEqual(result.medicines[0].fields.scheduled_times, ['08:00'])
  assert.equal(result.medicines[1].fields.medicine_name, 'Metformin')
  assert.equal(result.medicines[1].fields.dosage, '500 mg')
  assert.equal(result.medicines[1].fields.frequency, 'twice daily')
  assert.deepEqual(result.medicines[1].fields.scheduled_times, ['20:00'])
})

test('does not invent a frequency or reminder time', () => {
  const fields = extractMedicineResult('Loratadine 10 mg tablets').fields

  assert.equal(fields.frequency, '')
  assert.equal(fields.schedule_frequency, '')
  assert.deepEqual(fields.scheduled_times, [])
})

test('validates uploaded image type and size', () => {
  assert.equal(
    validateMedicineImage({ type: 'image/png', size: MAX_IMAGE_SIZE_BYTES }),
    '',
  )
  assert.match(
    validateMedicineImage({ type: 'application/pdf', size: 1024 }),
    /JPEG, PNG, or WebP/,
  )
  assert.match(
    validateMedicineImage({
      type: 'image/jpeg',
      size: MAX_IMAGE_SIZE_BYTES + 1,
    }),
    /10 MB or smaller/,
  )
})

test('patient header lines do not create separate medicines', () => {
  const result = extractMedicineResult([
    'Patient Name: John Doe',
    'Address: 123 Main Street, Cityville',
    'Age: 45',
    'Sex: Male',
    'Date: 01/12/2026',
    'Amoxicillin 500 mg tablet',
    'Take 1 tablet twice daily',
    'EXP 08/2028',
  ].join('\n'))

  assert.equal(result.medicines.length, 1)
  assert.equal(result.fields.medicine_name, 'Amoxicillin')
  assert.equal(result.fields.dosage, '500 mg')
})

test('physician signature lines do not create separate medicines', () => {
  const result = extractMedicineResult([
    'Metformin 500 mg tablet',
    'Take 1 tablet twice daily',
    'EXP 06/2029',
    'Dr. Sarah Johnson, MD',
    'License: MED12345',
    'Medical Council Registration',
  ].join('\n'))

  assert.equal(result.medicines.length, 1)
  assert.equal(result.fields.medicine_name, 'Metformin')
  assert.equal(result.fields.dosage, '500 mg')
})

test('ruled lines do not create separate medicines', () => {
  const result = extractMedicineResult([
    '----------------------------------------',
    'Ciprofloxacin 250 mg tablet',
    'Take 1 tablet once daily',
    'EXP 12/2028',
    '========================================',
    'Batch No: CP250',
  ].join('\n'))

  assert.equal(result.medicines.length, 1)
  assert.equal(result.fields.medicine_name, 'Ciprofloxacin')
  assert.equal(result.fields.dosage, '250 mg')
})

test('hospital header lines do not create separate medicines', () => {
  const result = extractMedicineResult([
    'City General Hospital',
    'Department of Pharmacy',
    'Omeprazole 20 mg capsule',
    'Take 1 capsule once daily before food',
    'EXP 03/2030',
  ].join('\n'))

  assert.equal(result.medicines.length, 1)
  assert.equal(result.fields.medicine_name, 'Omeprazole')
  assert.equal(result.fields.dosage, '20 mg')
})

test('multiple genuine medicines still split correctly with patient header', () => {
  const result = extractMedicineResult([
    'Patient Name: Jane Smith',
    'Age: 38',
    '1. Amlodipine 5 mg tablet - Take 1 tablet once daily at 08:00 AM',
    '2. Metformin 500 mg tablet - Take 1 tablet twice daily at 08:00 PM',
    'Dr. Robert Chen, MD',
    'License: MED67890',
  ].join('\n'))

  assert.equal(result.medicines.length, 2)
  assert.equal(result.medicines[0].fields.medicine_name, 'Amlodipine')
  assert.equal(result.medicines[0].fields.dosage, '5 mg')
  assert.equal(result.medicines[1].fields.medicine_name, 'Metformin')
  assert.equal(result.medicines[1].fields.dosage, '500 mg')
})

test('single medicine with patient header stays one medicine', () => {
  const result = extractMedicineResult([
    'Patient Name: Alice Brown',
    'Address: 456 Oak Avenue',
    'Loratadine 10 mg tablets',
    'EXP 11/2027',
  ].join('\n'))

  assert.equal(result.medicines.length, 1)
  assert.equal(result.fields.medicine_name, 'Loratadine')
  assert.equal(result.fields.dosage, '10 mg')
})


test('extracts explicit composition, indications, and marketed-by text without guessing', () => {
  const result = extractMedicineResult([
    'Brand Name: Example Syrup',
    'Composition: Ingredient A 2 mg/5 ml',
    'Dosage Form: Syrup',
    'Indications: For temporary relief of stated symptoms.',
    'Manufacturer: Example Labs',
    'Batch No: SYR-44',
  ].join('\n'))

  assert.equal(result.fields.brand_name, 'Example Syrup')
  assert.equal(result.fields.generic_name, 'Ingredient A 2 mg/5 ml')
  assert.equal(result.fields.active_ingredients, 'Ingredient A 2 mg/5 ml')
  assert.equal(result.fields.indications, 'For temporary relief of stated symptoms')
  assert.equal(result.fields.manufacturer, 'Example Labs')
  assert.equal(result.fields.batch_number, 'SYR-44')
})

test('does not invent indications or active ingredients when the label omits them', () => {
  const fields = extractMedicineResult('Example 10 mg tablets').fields

  assert.equal(fields.indications, '')
  assert.equal(fields.active_ingredients, '')
})
