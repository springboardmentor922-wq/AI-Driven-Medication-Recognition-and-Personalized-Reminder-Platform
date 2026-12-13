import {
  AlertCircle,
  RefreshCw,
} from 'lucide-react'


export default function ErrorState({
  title = 'Something went wrong',
  message = 'Unable to load the requested information.',
  onRetry,
}) {
  return (
    <section
      role="alert"
      className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center shadow-sm"
    >

      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600">

        <AlertCircle size={32} />

      </div>

      <h2 className="mt-5 text-xl font-semibold text-slate-900">
        {title}
      </h2>

      <p className="mx-auto mt-3 max-w-md break-words text-sm leading-relaxed text-slate-500">
        {message}
      </p>

      {onRetry && (

        <button
          type="button"
          onClick={onRetry}
          className="mx-auto mt-6 flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-700"
        >

          <RefreshCw size={18} />

          Try Again

        </button>

      )}

    </section>
  )
}