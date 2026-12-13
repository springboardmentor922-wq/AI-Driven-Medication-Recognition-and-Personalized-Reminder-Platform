import { LoaderCircle } from 'lucide-react'


export default function LoadingSpinner({
  message = 'Loading...',
}) {
  return (
    <div
      role="status"
      className="flex min-h-64 flex-col items-center justify-center gap-4"
    >

      <LoaderCircle
        size={36}
        className="animate-spin text-teal-600"
      />

      <p className="text-sm font-medium text-slate-500">
        {message}
      </p>

    </div>
  )
}   