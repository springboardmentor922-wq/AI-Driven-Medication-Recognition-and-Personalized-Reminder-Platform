
export default function StatCard({
  icon: Icon,
  label,
  value,
  description,
  accent = "teal"
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${accent}`}>
        {Icon && <Icon size={21} />}
      </div>

      <p>{label}</p>
      <h2>{value ?? "—"}</h2>
      <span>{description}</span>
    </article>
  );
}
