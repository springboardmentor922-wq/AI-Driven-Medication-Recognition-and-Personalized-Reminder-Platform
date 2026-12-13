import { AlertTriangle } from 'lucide-react'


export default function ConfirmDialog({
  title,
  message,
  onConfirm,
  onCancel,
  busy = false,
}) {
  return (
    <section
      role="alertdialog"
      aria-label={title}
      className="rounded-2xl border border-red-200 bg-red-50 p-6"
    >

      <div className="flex items-center gap-3">

        <AlertTriangle
          size={26}
          className="text-red-600"
        />

        <h2 className="text-lg font-semibold text-slate-900">
          {title}
        </h2>

      </div>


      <p className="mt-3 text-sm text-slate-600">
        {message}
      </p>


      <div className="mt-6 flex flex-wrap justify-end gap-3">

        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 disabled:opacity-50"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
        >
          {busy ? 'Deleting...' : 'Confirm Delete'}
        </button>

      </div>

    </section>
  )
}