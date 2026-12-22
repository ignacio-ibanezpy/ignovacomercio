import {
  ArrowLeft,
  ArrowUpRight,
  Construction,
  LayoutDashboard,
  LogIn,
  ShoppingBag,
  Store,
  UserPlus,
} from 'lucide-react'
import { Link, Route, Routes, useParams } from 'react-router-dom'

const routeCards = [
  {
    to: '/tienda/demo',
    icon: ShoppingBag,
    title: 'Tienda pública',
    path: '/tienda/:slug',
    detail: 'Landing y catálogo del comercio. Se implementa en la Fase 3.',
  },
  {
    to: '/login',
    icon: LogIn,
    title: 'Iniciar sesión',
    path: '/login',
    detail: 'Acceso al panel del dueño. Se implementa en la Fase 2.',
  },
  {
    to: '/registro',
    icon: UserPlus,
    title: 'Crear cuenta',
    path: '/registro',
    detail: 'Registro y onboarding de la tienda. Se implementa en la Fase 2.',
  },
  {
    to: '/admin',
    icon: LayoutDashboard,
    title: 'Panel privado',
    path: '/admin/*',
    detail: 'Inventario, POS, ventas, egresos y configuración. Se implementa en las fases 4 a 7.',
  },
]

function Brand() {
  return (
    <Link to="/" className="inline-flex items-center gap-3 text-slate-900">
      <span className="flex size-10 items-center justify-center rounded-xl bg-slate-900 text-white">
        <Store aria-hidden="true" className="size-5" />
      </span>
      <span className="text-base font-semibold tracking-tight">IgnovaComercio</span>
    </Link>
  )
}

function Home() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900 sm:px-10 sm:py-16">
      <div className="mx-auto w-full max-w-5xl">
        <header className="flex items-center justify-between gap-4">
          <Brand />
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
            Fase 1 · Base lista
          </span>
        </header>

        <section className="mt-14 max-w-3xl sm:mt-20">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
            Suite web + stock + POS
          </p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            La base de IgnovaComercio ya está montada.
          </h1>
          <p className="mt-5 text-lg leading-8 text-slate-600">
            Esta fase deja el proyecto compilando, las rutas principales definidas y el esquema de
            Supabase con RLS y venta atómica listo para aplicar. Las pantallas reales se construyen
            en las próximas fases.
          </p>
        </section>

        <section aria-label="Rutas disponibles" className="mt-12 grid gap-4 sm:grid-cols-2">
          {routeCards.map(({ to, icon: Icon, title, path, detail }) => (
            <Link
              key={to}
              to={to}
              className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <div className="flex items-start justify-between gap-4">
                <span className="flex size-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-5 text-slate-400 transition group-hover:text-slate-900"
                />
              </div>
              <h2 className="mt-5 text-lg font-semibold tracking-tight">{title}</h2>
              <p className="mt-1 font-mono text-xs text-slate-500">{path}</p>
              <p className="mt-3 text-sm leading-6 text-slate-600">{detail}</p>
            </Link>
          ))}
        </section>
      </div>
    </main>
  )
}

function Placeholder({ title, description }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12 text-slate-900">
      <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <Brand />
        <span className="mt-10 inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
          <Construction aria-hidden="true" className="size-3.5" />
          Próximamente
        </span>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 text-base leading-7 text-slate-600">{description}</p>
        <Link
          to="/"
          className="mt-8 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Volver al inicio
        </Link>
      </div>
    </main>
  )
}

function StorefrontPlaceholder() {
  const { slug } = useParams()
  return (
    <Placeholder
      title={`Tienda pública: ${slug}`}
      description="La landing, el catálogo conectado al stock y el carrito con envío por WhatsApp se implementan en la Fase 3."
    />
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/tienda/:slug" element={<StorefrontPlaceholder />} />
      <Route
        path="/login"
        element={
          <Placeholder
            title="Iniciar sesión"
            description="El acceso con Supabase Auth se implementa en la Fase 2."
          />
        }
      />
      <Route
        path="/registro"
        element={
          <Placeholder
            title="Crear cuenta"
            description="El registro y el onboarding de la tienda se implementan en la Fase 2."
          />
        }
      />
      <Route
        path="/admin/*"
        element={
          <Placeholder
            title="Panel privado"
            description="Inventario, POS, ventas, egresos y dashboard se implementan en las fases 4 a 7."
          />
        }
      />
      <Route
        path="*"
        element={
          <Placeholder
            title="Página no encontrada"
            description="La dirección que abriste no corresponde a ninguna ruta de IgnovaComercio."
          />
        }
      />
    </Routes>
  )
}
