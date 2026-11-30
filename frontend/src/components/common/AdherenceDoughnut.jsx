export default function AdherenceDoughnut({
  taken = 0,
  missed = 0,
  pending = 0,
  adherencePercentage = 0,
  size = 170,
}) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const totalEvaluated = taken + missed;
  const takenRatio = totalEvaluated > 0 ? taken / totalEvaluated : 0;
  const missedRatio = totalEvaluated > 0 ? missed / totalEvaluated : 0;

  const takenLength = circumference * takenRatio;
  const missedLength = circumference * missedRatio;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      <div style={{ position: "relative", width: size, height: size }}>
        <svg viewBox="0 0 160 160" width={size} height={size}>
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="18"
          />
          {missed > 0 && (
            <circle
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke="#ef4444"
              strokeWidth="18"
              strokeDasharray={`${missedLength} ${circumference}`}
              strokeDashoffset={-takenLength}
              transform="rotate(-90 80 80)"
            />
          )}
          {taken > 0 && (
            <circle
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke="#10b981"
              strokeWidth="18"
              strokeDasharray={`${takenLength} ${circumference}`}
              transform="rotate(-90 80 80)"
            />
          )}
        </svg>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span style={{ fontSize: "1.55rem", fontWeight: 700, color: "var(--text-primary)" }}>
            {adherencePercentage}%
          </span>
          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Adherence</span>
        </div>
      </div>

      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", justifyContent: "center", fontSize: "0.82rem" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#10b981" }} />
          Taken: <strong>{taken}</strong>
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#ef4444" }} />
          Missed: <strong>{missed}</strong>
        </span>
        {pending > 0 && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--text-muted)" }}>
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#f59e0b" }} />
            Pending: <strong>{pending}</strong>
          </span>
        )}
      </div>
    </div>
  );
}
