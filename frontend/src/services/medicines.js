export function formatMedicineDose(medicine) {
  const amount = String(medicine?.dosage_amount || "").trim();
  const unit = String(medicine?.dosage_unit || "").trim();
  const dose = amount && unit && !amount.toLowerCase().endsWith(unit.toLowerCase())
    ? `${amount} ${unit}`
    : amount || unit;
  const strength = String(medicine?.strength || "").trim();
  return strength && dose && !dose.toLowerCase().includes(strength.toLowerCase())
    ? `${strength} - ${dose}`
    : dose || strength;
}

export function formatReminderMessage(medicine, scheduledTime) {
  const name = String(medicine?.name || "").trim() || "Medicine name unavailable";
  return [
    `Medicine: ${name}`,
    `Dosage: ${formatMedicineDose(medicine) || "Not recorded"}`,
    `Scheduled time: ${scheduledTime}`,
  ].join("\n");
}
