import {
  CheckCircle2,
  XCircle,
} from 'lucide-react'


export default function StatusBadge({ active }) {
  const Icon = active ? CheckCircle2 : XCircle

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
        active
          ? 'bg-green-50 text-green-700'
          : 'bg-red-50 text-red-700'
      }`}
    >
      <Icon size={14} />

      {active ? 'Active' : 'Inactive'}
    </span>
  )
}