// PillSync Calculation Utilities (Section 3.6 & 3.7)
// Pure rule-based calculations matching PillSync MVP Requirements

/**
 * Section 3.7: Calculate Daily Consumption
 * Rule: totalDosesPerDay * dosagePerIntake
 */
export function calculateDailyConsumption(medicine, schedules = []) {
  if (!medicine) return 0;
  const medSchedules = (schedules || []).filter(
    (s) => (s.medicineId === medicine.id || s.medicineId === medicine._id) && s.status === "active"
  );

  if (medSchedules.length === 0) {
    const intake = Number(medicine.dosagePerIntake || 1);
    if (medicine.frequency === "once_daily") return intake * 1;
    if (medicine.frequency === "twice_daily") return intake * 2;
    if (medicine.frequency === "three_times_daily") return intake * 3;
    if (medicine.frequency === "four_times_daily") return intake * 4;
    return intake;
  }

  let totalTimes = 0;
  medSchedules.forEach((sch) => {
    totalTimes += Array.isArray(sch.times) ? sch.times.length : 1;
  });
  return totalTimes * Number(medicine.dosagePerIntake || 1);
}

/**
 * Section 3.7: Calculate Refill Estimate
 * Formula: Remaining Days = Current Stock / Daily Consumption
 */
export function calculateRefillEstimate(medicine, schedules = []) {
  const daily = calculateDailyConsumption(medicine, schedules);
  const current = Number(medicine.currentStock || 0);
  const threshold = Number(medicine.lowStockThreshold || 7);

  if (daily <= 0) {
    return {
      dailyConsumption: 0,
      remainingDays: Infinity,
      depletionDate: "Not applicable (as needed / no active schedule)",
      isLowStock: false,
      isCritical: false,
    };
  }

  const remainingDays = Math.floor(current / daily);
  const depletionDate = new Date();
  depletionDate.setDate(depletionDate.getDate() + remainingDays);

  const formattedDate =
    remainingDays > 365
      ? "More than 1 year"
      : depletionDate.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });

  return {
    dailyConsumption: daily,
    remainingDays,
    depletionDate: formattedDate,
    isLowStock: remainingDays <= threshold || current <= threshold,
    isCritical: remainingDays <= 3 || current <= daily * 2,
  };
}

/**
 * Section 3.6: Medication Adherence Calculation
 * Formula: (Eligible Taken / Total Due) * 100
 * Strictly excludes future and pending doses.
 */
export function calculateAdherence(doseLogs = [], days = 7) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);
  const cutoffStr = cutoffDate.toISOString().split("T")[0];

  const relevant = (doseLogs || []).filter((d) => {
    // Only count completed dose outcomes (taken or missed), exclude pending
    return (d.status === "taken" || d.status === "missed") && d.date >= cutoffStr;
  });

  const takenCount = relevant.filter((d) => d.status === "taken").length;
  const missedCount = relevant.filter((d) => d.status === "missed").length;
  const totalEligible = takenCount + missedCount;

  const percentage = totalEligible > 0 ? Math.round((takenCount / totalEligible) * 100) : 100;

  return {
    percentage,
    takenCount,
    missedCount,
    totalEligible,
    rate: percentage,
    taken: takenCount,
    missed: missedCount,
    total: totalEligible,
  };
}
