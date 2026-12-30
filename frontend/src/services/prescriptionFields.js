const frequencyMatches = [
  [/\b(?:four times (?:a )?day|four times daily|qid|qds|q6h|every 6 hours)\b/i, "four_daily"],
  [/\b(?:three times (?:a )?day|three times daily|tid|tds|q8h|every 8 hours)\b/i, "three_daily"],
  [/\b(?:twice daily|twice a day|two times (?:a )?day|bid|bd|q12h|every 12 hours)\b/i, "twice_daily"],
  [/\b(?:once daily|once a day|daily|qd|od)\b/i, "once_daily"],
];
const frequencyBySlotCount = { 1: "once_daily", 2: "twice_daily", 3: "three_daily", 4: "four_daily" };

function medicineTypeFromText(text) {
  const options = [
    [/\btablet|tablets|tab\b/i, "Tablet"],
    [/\bcapsule|capsules|cap\b/i, "Capsule"],
    [/\bsyrup|oral solution\b/i, "Syrup"],
    [/\binjection|injectable\b/i, "Injection"],
    [/\bdrops?\b/i, "Drops"],
    [/\binhaler|puff|puffs\b/i, "Inhaler"],
    [/\bcream|ointment\b/i, "Cream"],
  ];
  return options.find(([pattern]) => pattern.test(text))?.[1];
}

function timePeriod(hour) {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

function extractTimes(text) {
  const lines = text.split(/\r?\n/).filter((line) => /\b(?:take|dose|schedule|morning|afternoon|evening|night|at\s+\d)\b/i.test(line));
  const slots = new Map();
  for (const line of lines) {
    const matcher = /(?:^|\D)([0-2]?\d):([0-5]\d)\s*(a\.?m\.?|p\.?m\.?)?/gi;
    for (const match of line.matchAll(matcher)) {
      let hour = Number(match[1]);
      const meridiem = match[3]?.replaceAll(".", "").toLowerCase();
      if (meridiem === "pm" && hour < 12) hour += 12;
      if (meridiem === "am" && hour === 12) hour = 0;
      if (hour > 23) continue;
      const time = `${String(hour).padStart(2, "0")}:${match[2]}`;
      slots.set(time, { period: timePeriod(hour), time });
    }
    if (!/\d{1,2}:\d{2}/.test(line)) {
      for (const match of line.matchAll(/\b(1[0-2]|0?\d)\s*(a\.?m\.?|p\.?m\.?)\b/gi)) {
        let hour = Number(match[1]);
        const meridiem = match[2].replaceAll(".", "").toLowerCase();
        if (meridiem === "pm" && hour < 12) hour += 12;
        if (meridiem === "am" && hour === 12) hour = 0;
        const time = `${String(hour).padStart(2, "0")}:00`;
        slots.set(time, { period: timePeriod(hour), time });
      }
    }
  }
  return [...slots.values()];
}

export function parsePrescriptionFields(text) {
  const fields = {};
  const medicineLine = text.match(/^\s*(?:medicine|medication|drug)\s*(?:name)?\s*[:\-]\s*(.+)$/im)?.[1]?.trim();
  const typePrefixedLine = text.match(/^\s*(?:\d+[.)]\s*)?(?:tabs?|tablets?|caps?|capsules?|syr(?:up)?|inj(?:ection)?|drops?|inhaler|cream)\.?\s+(.+)$/im)?.[1]?.trim();
  const strengthPrefixedLine = text.match(/^\s*(?:\d+[.)]\s*)?([A-Za-z][A-Za-z0-9/-]*(?:\s+[A-Za-z][A-Za-z0-9/-]*){0,3})\s+\d+(?:\.\d+)?\s*(?:mcg|μg|mg|g|ml|iu|units?)\b/im)?.[1]?.trim();
  const strength = text.match(/\b(\d+(?:\.\d+)?\s*(?:mcg|μg|mg|g|ml|iu|units?))\b/i)?.[1]?.replace(/\s+/g, " ");
  const medicineName = medicineLine || typePrefixedLine || strengthPrefixedLine;
  if (medicineName) {
    const cleanedName = medicineName
      .replace(/\s+(?:take|dose|dosage|once|twice|daily|every|bid|tid|qid|for|x)\b.*$/i, "")
      .replace(/\b(?:tablets?|tabs?|capsules?|caps?|syrup|injection|drops?|puffs?|inhaler|cream)\b.*$/i, "")
      .replace(/\b\d+(?:\.\d+)?\s*(?:mcg|μg|mg|g|ml|iu|units?)\b.*$/i, "")
      .replace(/^[\d.)\s-]+/, "")
      .trim();
    if (cleanedName) fields.name = cleanedName;
  }
  if (strength) fields.strength = strength;

  const doseLine = text.split(/\r?\n/).find((line) =>
    /\b(?:take|dose|dosage|once|twice|daily|bid|tid|qid|every)\b/i.test(line)
    && /\b(?:tablets?|tabs?|capsules?|caps?|ml|drops?|puffs?)\b/i.test(line));
  const doseMatch = doseLine?.match(/\b(\d+(?:\.\d+)?|one|two|three)\s*(tablets?|tabs?|capsules?|caps?|ml|drops?|puffs?)\b/i);
  if (doseMatch) {
    const amount = { one: "1", two: "2", three: "3" }[doseMatch[1].toLowerCase()] || doseMatch[1];
    const unit = doseMatch[2].toLowerCase().startsWith("tab") ? "tablet"
      : doseMatch[2].toLowerCase().startsWith("cap") ? "capsule"
        : doseMatch[2].toLowerCase().startsWith("drop") ? "drops"
          : doseMatch[2].toLowerCase().startsWith("puff") ? "puffs"
            : doseMatch[2].toLowerCase();
    fields.dosage_amount = amount;
    fields.dosage_unit = unit;
    fields.units_per_dose = amount;
    const type = medicineTypeFromText(unit);
    if (type) fields.medicine_type = type;
  }

  const frequency = frequencyMatches.find(([pattern]) => pattern.test(text))?.[1];
  const timingSlots = extractTimes(text);
  if (frequency) fields.frequency = frequency;
  else if (frequencyBySlotCount[timingSlots.length]) fields.frequency = frequencyBySlotCount[timingSlots.length];
  if (timingSlots.length) fields.timing_slots = timingSlots;

  const duration = text.match(/\b(?:for|duration|course|x)\s*(?:of\s*)?[:\-]?\s*(\d{1,3})\s*days?\b/i)?.[1];
  if (duration) fields.duration_days = duration;
  const packageQuantity = text.match(/^\s*(?:dispense|disp|quantity|qty|package contains)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(tablets?|tabs?|capsules?|caps?|ml|drops?|puffs?)\b/im);
  if (packageQuantity) {
    const rawUnit = packageQuantity[2].toLowerCase();
    fields.initial_quantity = Number(packageQuantity[1]);
    fields.quantity_unit = rawUnit.startsWith("tab") ? "tablets"
      : rawUnit.startsWith("cap") ? "capsules"
        : rawUnit.startsWith("drop") ? "drops"
          : rawUnit.startsWith("puff") ? "puffs"
            : rawUnit;
  }
  const stock = text.match(/^\s*(?:current stock|remaining stock|on hand)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(tablets?|tabs?|capsules?|caps?|ml|drops?|puffs?)\b/im);
  if (stock) {
    const rawUnit = stock[2].toLowerCase();
    fields.current_stock = Number(stock[1]);
    fields.quantity_unit = rawUnit.startsWith("tab") ? "tablets"
      : rawUnit.startsWith("cap") ? "capsules"
        : rawUnit.startsWith("drop") ? "drops"
          : rawUnit.startsWith("puff") ? "puffs"
            : rawUnit;
  }
  const threshold = text.match(/^\s*(?:low[- ]stock threshold|refill threshold)\s*[:\-]?\s*(\d+(?:\.\d+)?)\b/im)?.[1];
  if (threshold) fields.low_stock_threshold = Number(threshold);
  const foodInstruction = text.match(/\b(before|prior to|after|following|with)\s+(?:food|a meal|meals|meal)\b/i)?.[1]?.toLowerCase();
  if (foodInstruction) {
    fields.food_instruction = foodInstruction === "prior to" ? "before"
      : foodInstruction === "following" ? "after"
        : foodInstruction;
  } else if (/\bon an empty stomach\b/i.test(text)) {
    fields.food_instruction = "before";
  }
  if (!fields.medicine_type) {
    const type = medicineTypeFromText(text);
    if (type) fields.medicine_type = type;
  }
  return fields;
}

const frequencySlotCount = { once_daily: 1, twice_daily: 2, three_daily: 3, four_daily: 4 };

export function getMissingPrescriptionFields(fields) {
  const missing = [];
  if (!fields.name?.trim() || fields.name.length > 160) missing.push("medicine name");
  if (!fields.medicine_type) missing.push("medicine type");
  if (!fields.dosage_amount || Number(fields.dosage_amount) <= 0) missing.push("dose amount");
  if (!fields.dosage_unit?.trim() || fields.dosage_unit.length > 40) missing.push("dose unit");
  if (!Number.isFinite(Number(fields.units_per_dose)) || Number(fields.units_per_dose) <= 0) missing.push("quantity used per dose");
  if (!fields.frequency || (!frequencySlotCount[fields.frequency] && fields.frequency !== "custom")) {
    missing.push("prescribed frequency");
  } else {
    const slots = fields.timing_slots || [];
    const expectedCount = frequencySlotCount[fields.frequency];
    const countMismatch = expectedCount ? slots.length !== expectedCount : slots.length === 0;
    const invalidSlot = slots.some((slot) => !slot.period || !slot.time);
    if (countMismatch || invalidSlot) missing.push("the exact dose times");
  }
  if (!Number.isInteger(Number(fields.duration_days)) || Number(fields.duration_days) <= 0 || Number(fields.duration_days) > 3650) missing.push("treatment duration");
  const initialQuantity = Number(fields.initial_quantity);
  const currentStock = Number(fields.current_stock);
  if (fields.initial_quantity === undefined || fields.initial_quantity === null || String(fields.initial_quantity).trim() === ""
    || !Number.isFinite(initialQuantity) || initialQuantity < 0) missing.push("dispensed quantity");
  if (fields.current_stock === undefined || fields.current_stock === null || String(fields.current_stock).trim() === ""
    || !Number.isFinite(currentStock) || currentStock < 0 || currentStock > initialQuantity) missing.push("current stock");
  if (!fields.quantity_unit?.trim() || fields.quantity_unit.length > 32) missing.push("quantity unit");
  if (fields.low_stock_threshold === undefined || fields.low_stock_threshold === null
    || String(fields.low_stock_threshold).trim() === ""
    || !Number.isFinite(Number(fields.low_stock_threshold)) || Number(fields.low_stock_threshold) < 0) {
    missing.push("low-stock threshold");
  }
  if (!["before", "after", "with", "none"].includes(fields.food_instruction)) {
    missing.push("food instructions");
  }
  return missing;
}
