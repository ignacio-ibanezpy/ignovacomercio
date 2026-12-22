import { Link } from 'react-router-dom'
import { ArrowRight, Package, ShoppingCart, Tags } from 'lucide-react'
import { useAuth } from '../../context/auth'

const SHORTCUTS = [
  {
    to: '/admin/pos',
    icon: ShoppingCart,
    title: 'Abrir punto de venta',
    description: 'Cobrá una venta, descontá stock y emití el ticket.',
    featured: true,
  },
  {
    to: '/admin/productos',
    icon: Package,
    title: 'Gestionar productos',
    description: 'Cargá precios, costos, stock y stock mínimo.',
  },
  {
    to: '/admin/categorias',
    icon: Tags,
    title: 'Organizar categorías',
    description: 'Agrupá tus productos para encontrarlos más rápido.',
  },
]

export default function AdminHome() {
  const { store } = useAuth()

  return (
    <div className="space-y-8">
      <header className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
          Tu negocio, en orden
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          Empezá por acá
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600 sm:text-base">
          Cargá tus productos, organizalos por categoría y cobrá desde el punto de venta. El stock
          se descuenta solo con cada venta.
        </p>
      </header>

      <section aria-label="Accesos rápidos" className="grid gap-4 md:grid-cols-3">
        {SHORTCUTS.map(({ to, icon: Icon, title, description, featured }) => (
          <Link
            key={to}
            to={to}
            className={`group flex flex-col justify-between rounded-3xl p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              featured
                ? 'bg-slate-900 text-white md:row-span-1'
                : 'border border-slate-200 bg-white text-slate-900'
            }`}
          >
            <div>
              <span
                className={`flex size-11 items-center justify-center rounded-2xl ${
                  featured ? 'bg-white/10 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <h2 className="mt-5 text-lg font-semibold tracking-tight">{title}</h2>
              <p
                className={`mt-2 text-sm leading-6 ${featured ? 'text-slate-300' : 'text-slate-600'}`}
              >
                {description}
              </p>
            </div>
            <span
              className={`mt-6 inline-flex items-center gap-2 text-sm font-semibold ${
                featured ? 'text-emerald-300' : 'text-slate-900'
              }`}
            >
              Ir ahora
              <ArrowRight
                aria-hidden="true"
                className="size-4 transition group-hover:translate-x-0.5"
              />
            </span>
          </Link>
        ))}
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
              Tu tienda
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
              {store.name}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Dirección pública:{' '}
              <span className="font-mono text-slate-700">/tienda/{store.slug}</span>
            </p>
          </div>
          {store.whatsapp ? (
            <a
              href={`https://wa.me/${store.whatsapp}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Abrir WhatsApp
            </a>
          ) : null}
        </div>

        <dl className="mt-6 grid gap-5 border-t border-slate-100 pt-6 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400">
              Dirección
            </dt>
            <dd className="mt-1 text-sm text-slate-700">{store.address || 'Sin completar'}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400">
              Horarios
            </dt>
            <dd className="mt-1 text-sm text-slate-700">{store.hours || 'Sin completar'}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400">
              WhatsApp
            </dt>
            <dd className="mt-1 text-sm text-slate-700">
              {store.whatsapp ? `+${store.whatsapp}` : 'Sin completar'}
            </dd>
          </div>
        </dl>

        <p className="mt-6 text-xs leading-5 text-slate-500">
          La edición de estos datos y la tienda pública se implementan en próximas fases.
        </p>
      </section>
    </div>
  )
}
