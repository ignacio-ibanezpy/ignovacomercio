import { CircleAlert, CircleCheck, Info } from 'lucide-react'

const TONES = {
  error: {
    className: 'border-red-200 bg-red-50 text-red-800',
    Icon: CircleAlert,
  },
  success: {
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    Icon: CircleCheck,
  },
  info: {
    className: 'border-sky-200 bg-sky-50 text-sky-800',
    Icon: Info,
  },
}

export default function Alert({ tone = 'error', className = '', children }) {
  const { className: toneClass, Icon } = TONES[tone] ?? TONES.error
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm leading-6 ${toneClass} ${className}`}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}
