import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Construction, Store } from 'lucide-react'
import Brand from '../../components/ui/Brand'

export default function StorefrontPlaceholder() {
  const { slug } = useParams()

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-12">
      <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <Brand />
        <span className="mt-10 inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
          <Construction aria-hidden="true" className="size-3.5" />
          Próximamente
        </span>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight text-balance text-slate-900 sm:text-4xl">
          Tienda pública: {slug}
        </h1>
        <p className="mt-3 flex items-start gap-2 text-base leading-7 text-slate-600">
          <Store aria-hidden="true" className="mt-1.5 size-4 shrink-0 text-slate-400" />
          La landing, el catálogo conectado al stock y el carrito con envío por WhatsApp se
          implementan en la Fase 3.
        </p>
        <Link
          to="/admin"
          className="mt-8 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Ir al panel
        </Link>
      </div>
    </main>
  )
}
