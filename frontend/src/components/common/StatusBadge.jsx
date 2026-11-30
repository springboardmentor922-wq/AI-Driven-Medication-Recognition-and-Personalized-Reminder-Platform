const STATUS_CLASS_MAP = {
  taken: "badge-success",
  active: "badge-success",
  adequate: "badge-success",
  confirmed: "badge-success",
  approved: "badge-success",
  pending: "badge-warning",
  extracted: "badge-info",
  uploaded: "badge-info",
  pending_review: "badge-warning",
  "refill needed": "badge-danger",
  "out of stock": "badge-danger",
  missed: "badge-danger",
  discontinued: "badge-danger",
  rejected: "badge-danger",
  inactive: "badge-neutral",
};

export default function StatusBadge({ status }) {
  const key = String(status || "").toLowerCase();
  const cls = STATUS_CLASS_MAP[key] || "badge-neutral";
  return <span className={`badge ${cls}`}>{String(status || "").replace(/_/g, " ")}</span>;
}
