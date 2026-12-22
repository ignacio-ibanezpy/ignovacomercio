import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { RequireAuth, RequireStore } from './components/auth/RouteGuards'
import Brand from './components/ui/Brand'
import AdminLayout from './components/admin/AdminLayout'
import Login from './pages/auth/Login'
import Register from './pages/auth/Register'
import ResetPassword from './pages/auth/ResetPassword'
import Onboarding from './pages/auth/Onboarding'
import Categories from './pages/admin/Categories'
import Dashboard from './pages/admin/Dashboard'
import Expenses from './pages/admin/Expenses'
import POS from './pages/admin/POS'
import Products from './pages/admin/Products'
import Sales from './pages/admin/Sales'
import Settings from './pages/admin/Settings'
import Storefront from './pages/storefront/Storefront'

function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="flex justify-center">
          <Brand />
        </div>
        <p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          Página no encontrada
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          La dirección que abriste no corresponde a ninguna ruta de IgnovaComercio.
        </p>
        <Link
          to="/admin"
          className="mt-6 inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          Ir al panel
        </Link>
      </div>
    </main>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/admin" replace />} />
      <Route path="/tienda/:slug" element={<Storefront />} />

      <Route path="/login" element={<Login />} />
      <Route path="/registro" element={<Register />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route
        path="/admin/onboarding"
        element={
          <RequireAuth>
            <Onboarding />
          </RequireAuth>
        }
      />

      <Route
        path="/admin"
        element={
          <RequireAuth>
            <RequireStore>
              <AdminLayout />
            </RequireStore>
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="pos" element={<POS />} />
        <Route path="ventas" element={<Sales />} />
        <Route path="productos" element={<Products />} />
        <Route path="categorias" element={<Categories />} />
        <Route path="egresos" element={<Expenses />} />
        <Route path="configuracion" element={<Settings />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
