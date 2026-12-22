const TONES = {
  slate: 'bg-slate-100 text-slate-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700',
  sky: 'bg-sky-50 text-sky-700',
  violet: 'bg-violet-50 text-violet-700',
}

export default function StatCard({
  label,
  value,
  secondary,
  hint,
  icon: Icon,
  tone = 'slate',
  valueClassName = '',
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p
            className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${valueClassName || 'text-slate-900'}`}
          >
            {value}
          </p>
        </div>
        {Icon ? (
          <span
            aria-hidden="true"
            className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${TONES[tone] ?? TONES.slate}`}
          >
            <Icon className="size-5" />
          </span>
        ) : null}
      </div>
      {secondary ? (
        <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">
          {secondary}
        </p>
      ) : null}
      {hint ? <p className="mt-1 text-xs leading-5 text-slate-500">{hint}</p> : null}
    </div>
  )
}
