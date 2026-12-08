// PillSync Rule-Based Adherence Calculation (Section 3.6)
// Formula: (Eligible Doses Recorded as Taken / Total Eligible Doses Due) * 100
// Note: Pending and future doses are strictly excluded.

function calculateAdherence(doseLogs = [], daysWindow = 7) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysWindow);
  const cutoffString = cutoffDate.toISOString().split("T")[0];

  // Filter within evaluation window
  const relevantLogs = doseLogs.filter((d) => d.date >= cutoffString);

  // Eligible doses: only taken or missed (pending doses are not completed due events)
  const takenLogs = relevantLogs.filter((d) => d.status === "taken");
  const missedLogs = relevantLogs.filter((d) => d.status === "missed");

  const takenCount = takenLogs.length;
  const missedCount = missedLogs.length;
  const totalEligible = takenCount + missedCount;

  const percentage =
    totalEligible > 0 ? Math.round((takenCount / totalEligible) * 100) : 100;

  return {
    percentage,
    takenCount,
    missedCount,
    totalEligible,
    daysWindow,
    startDate: cutoffString,
    endDate: new Date().toISOString().split("T")[0],
  };
}

module.exports = {
  calculateAdherence,
};
