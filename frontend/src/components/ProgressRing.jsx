export default function ProgressRing({ value = 0, label = "Adherence", size = 136 }) {
  const percentage = Math.min(100, Math.max(0, Math.round(Number(value) || 0)));
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - percentage / 100);

  return <svg className="progress-ring" viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={`${percentage}% ${label.toLowerCase()}`}>
    <circle className="progress-ring-track" cx="60" cy="60" r={radius} />
    <circle className="progress-ring-value" cx="60" cy="60" r={radius} strokeDasharray={circumference} strokeDashoffset={offset} />
    <text className="progress-ring-number" x="60" y="58">{percentage}%</text>
    <text className="progress-ring-label" x="60" y="77">{label}</text>
  </svg>;
}
