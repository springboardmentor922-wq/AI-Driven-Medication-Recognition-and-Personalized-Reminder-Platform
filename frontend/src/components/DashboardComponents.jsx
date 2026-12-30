import { ArrowDownRight, ArrowUpRight, MoreHorizontal } from 'lucide-react'

function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <p className="page-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action && <div className="page-heading-action">{action}</div>}
    </div>
  )
}

function MetricCard({ label, value, detail, icon: Icon, trend, tone = 'blue' }) {
  const TrendIcon = trend?.direction === 'down' ? ArrowDownRight : ArrowUpRight
  return (
    <article className="metric-card">
      <div className={`metric-icon metric-icon-${tone}`}><Icon size={19} /></div>
      <p className="metric-label">{label}</p>
      <div className="metric-value-row">
        <strong className="metric-value">{value}</strong>
        {trend && (
          <span className={`metric-trend metric-trend-${trend.direction}`}>
            <TrendIcon size={14} /> {trend.value}
          </span>
        )}
      </div>
      {detail && <p className="metric-detail">{detail}</p>}
    </article>
  )
}

function Panel({ title, subtitle, action, children, className = '', id }) {
  return (
    <section className={`panel ${className}`} id={id}>
      {(title || action) && (
        <div className="panel-heading">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action || <MoreHorizontal size={20} className="panel-more" />}
        </div>
      )}
      {children}
    </section>
  )
}

function Avatar({ initials, tone = 'blue', size = 'normal' }) {
  return (
    <span className={`avatar avatar-${tone}${size === 'small' ? ' avatar-small' : ''}`}>
      {initials}
    </span>
  )
}

function StatusBadge({ children, tone = 'blue' }) {
  return <span className={`status-badge status-${tone}`}>{children}</span>
}

function DemoLabel() {
  return <span className="inline-demo-label">Sample</span>
}

export { Avatar, DemoLabel, MetricCard, PageHeading, Panel, StatusBadge }
