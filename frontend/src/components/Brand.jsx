import { HeartPulse } from 'lucide-react'
import { Link } from 'react-router-dom'

function Brand({ compact = false }) {
  return (
    <Link className="brand" to="/" aria-label="PillSync home">
      <span className="brand-mark">
        <HeartPulse size={20} strokeWidth={2.2} />
      </span>
      {!compact && <span>PillSync</span>}
    </Link>
  )
}

export default Brand
