import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/auth'
import Alert from '../ui/Alert'
import Button from '../ui/Button'
import LoadingScreen from '../ui/LoadingScreen'

export function RequireAuth({ children }) {
  const { user, authLoading } = useAuth()
  const location = useLocation()

  if (authLoading) return <LoadingScreen label="Cargando sesión..." />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return children
}

export function RequireStore({ children }) {
  const { store, storeReady, storeLoading, storeError, refreshStore } = useAuth()

  if (storeLoading || !storeReady) return <LoadingScreen label="Cargando tu tienda..." />

  if (storeError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-10">
        <div className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <Alert tone="error">No se pudo cargar tu tienda: {storeError}</Alert>
          <Button onClick={() => refreshStore()}>Reintentar</Button>
        </div>
      </main>
    )
  }

  if (!store) return <Navigate to="/admin/onboarding" replace />
  return children
}
