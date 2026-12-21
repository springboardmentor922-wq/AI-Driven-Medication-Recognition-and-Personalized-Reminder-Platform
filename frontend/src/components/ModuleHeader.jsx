import { Activity } from "lucide-react";

export default function ModuleHeader({
  badge,
  title,
  description,
  icon: Icon = Activity,
  actions
}) {
  return (
    <section className="module-header-card">
      <div className="module-header-content">
        <span className="module-header-badge">
          {badge}
        </span>

        <h1>{title}</h1>

        <p>{description}</p>
      </div>

      <div className="module-header-right">
        <div className="module-header-icon">
          <Icon size={34} strokeWidth={1.7} />
        </div>

        {actions && (
          <div className="module-header-actions">
            {actions}
          </div>
        )}
      </div>
    </section>
  );
}