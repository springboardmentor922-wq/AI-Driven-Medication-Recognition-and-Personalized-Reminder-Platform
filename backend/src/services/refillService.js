// PillSync Transparent Rule-Based Refill Calculation (Section 3.7)
// Inputs: Current Stock, Daily Consumption
// Formula: Remaining Days = Current Stock / Daily Consumption
// Critical Alert: Remaining Days <= 3
// Low Stock Alert: Remaining Days <= Threshold (Default 7)

function calculateDailyConsumption(medicine, schedules = []) {
  const freq = medicine.frequency;
  const dosePerIntake = Number(medicine.dosagePerIntake || 1);

  if (freq === "once_daily") return dosePerIntake * 1;
  if (freq === "twice_daily") return dosePerIntake * 2;
  if (freq === "three_times_daily") return dosePerIntake * 3;
  if (freq === "four_times_daily") return dosePerIntake * 4;

  // Or count schedule times if available
  const medSchedule = schedules.find(
    (s) => s.medicineId === medicine.id || s.medicineId === medicine._id?.toString()
  );
  if (medSchedule && Array.isArray(medSchedule.times) && medSchedule.times.length > 0) {
    return dosePerIntake * medSchedule.times.length;
  }

  return dosePerIntake * 1;
}

function calculateRefillEstimate(medicine, schedules = []) {
  const dailyConsumption = calculateDailyConsumption(medicine, schedules);
  const currentStock = Number(medicine.currentStock || 0);
  const threshold = Number(medicine.lowStockThreshold || 7);

  const remainingDays =
    dailyConsumption > 0 ? Math.floor(currentStock / dailyConsumption) : 999;

  const depletionDate = new Date();
  depletionDate.setDate(depletionDate.getDate() + remainingDays);
  const depletionDateString = depletionDate.toISOString().split("T")[0];

  const isLowStock = remainingDays <= threshold;
  const isCritical = remainingDays <= 3;

  return {
    dailyConsumption,
    remainingDays,
    depletionDate: depletionDateString,
    isLowStock,
    isCritical,
  };
}

module.exports = {
  calculateDailyConsumption,
  calculateRefillEstimate,
};
