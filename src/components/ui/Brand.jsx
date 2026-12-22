import { Store } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function Brand({ to = '/' }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-3 rounded-xl text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-slate-900 text-white">
        <Store aria-hidden="true" className="size-5" />
      </span>
      <span className="text-base font-semibold tracking-tight">IgnovaComercio</span>
    </Link>
  )
}
