import { LoaderCircle } from 'lucide-react'

export default function LoadingScreen({ label = 'Cargando...' }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
      <div className="flex items-center gap-3 text-sm font-medium text-slate-600" role="status">
        <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
        {label}
      </div>
    </div>
  )
}
