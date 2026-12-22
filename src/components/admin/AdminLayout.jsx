import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShoppingCart,
  Store,
  Tags,
  X,
} from 'lucide-react'
import { useAuth } from '../../context/auth'
import Brand from '../ui/Brand'

const NAV_ITEMS = [
  { to: '/admin', label: 'Inicio', icon: LayoutDashboard, end: true },
  { to: '/admin/pos', label: 'Punto de venta', icon: ShoppingCart },
  { to: '/admin/productos', label: 'Productos', icon: Package },
  { to: '/admin/categorias', label: 'Categorías', icon: Tags },
]

function SidebarContent({ store, user, onClose, onSignOut, signingOut }) {
  return (
    <>
      <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
        <Brand to="/admin" />
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        ) : null}
      </div>

      <div className="px-4 pt-4">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: store.primary_color || '#0f172a' }}
          >
            <Store aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{store.name}</p>
            <p className="truncate text-xs text-slate-500">/tienda/{store.slug}</p>
          </div>
        </div>
      </div>

      <nav aria-label="Navegación del panel" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onClose}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                isActive
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </NavLink>
        ))}

        <div className="mt-6 rounded-2xl border border-dashed border-slate-200 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Próximas fases
          </p>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            Ventas, egresos, dashboard y configuración de la tienda.
          </p>
        </div>
      </nav>

      <div className="border-t border-slate-100 p-4">
        <p className="truncate text-xs text-slate-500" title={user?.email}>
          {user?.email}
        </p>
        <button
          type="button"
          onClick={onSignOut}
          disabled={signingOut}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-50"
        >
          <LogOut aria-hidden="true" className="size-4" />
          {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
        </button>
      </div>
    </>
  )
}

export default function AdminLayout() {
  const { store, user, signOut } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut()
      navigate('/login', { replace: true })
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <SidebarContent
          store={store}
          user={user}
          onSignOut={handleSignOut}
          signingOut={signingOut}
        />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Cerrar menú"
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
            <SidebarContent
              store={store}
              user={user}
              onClose={() => setMobileOpen(false)}
              onSignOut={handleSignOut}
              signingOut={signingOut}
            />
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menú"
              className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-slate-900 lg:hidden"
            >
              <Menu aria-hidden="true" className="size-5" />
            </button>
            <p className="truncate text-sm font-semibold text-slate-900">Panel de {store.name}</p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden max-w-[220px] truncate text-xs text-slate-500 md:block">
              {user?.email}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-slate-900 disabled:opacity-50"
            >
              <LogOut aria-hidden="true" className="size-4" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
