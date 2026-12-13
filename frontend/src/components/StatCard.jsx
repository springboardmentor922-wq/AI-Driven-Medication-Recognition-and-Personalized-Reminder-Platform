const colorStyles = {
  teal: 'bg-teal-50 text-teal-600',
  blue: 'bg-blue-50 text-blue-600',
  violet: 'bg-violet-50 text-violet-600',
  green: 'bg-green-50 text-green-600',
  red: 'bg-red-50 text-red-600',
}


export default function StatCard({
  title,
  value,
  description,
  icon: Icon,
  color = 'teal',
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-6">

      <div className="flex items-start justify-between gap-3">

        <div className="min-w-0 flex-1">

          <p className="text-sm font-medium text-slate-500">
            {title}
          </p>

          <h2 className="mt-3 break-words text-2xl font-bold capitalize text-slate-900 sm:text-3xl">
            {value}
          </h2>

        </div>

        <div
          className={`shrink-0 rounded-xl p-2.5 sm:p-3 ${
            colorStyles[color] || colorStyles.teal
          }`}
        >
          <Icon
            size={24}
            aria-hidden="true"
          />
        </div>

      </div>

      <p className="mt-4 break-words text-sm text-slate-500">
        {description}
      </p>

    </div>
  )
}