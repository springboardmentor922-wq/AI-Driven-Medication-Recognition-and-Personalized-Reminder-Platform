import { Info } from 'lucide-react'

function Notice({ children, variant = 'info' }) {
  return (
    <div
      className={`notice notice-${variant}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <Info size={17} aria-hidden="true" />
      <span>{children}</span>
    </div>
  )
}

export default Notice
