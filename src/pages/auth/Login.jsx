import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/auth'
import { authErrorMessage } from '../../lib/authMessages'
import Alert from '../../components/ui/Alert'
import AuthShell from '../../components/ui/AuthShell'
import Button from '../../components/ui/Button'
import Field from '../../components/ui/Field'
import { inputClass } from '../../components/ui/formStyles'

export default function Login() {
  const { user, authLoading, signIn } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const from = location.state?.from
  const redirectTo = from ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}` : '/admin'

  if (!authLoading && user) return <Navigate to={redirectTo} replace />

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setError('')
    const cleanEmail = email.trim()
    if (!cleanEmail || !password) {
      setError('Ingresá tu email y contraseña.')
      return
    }

    setSubmitting(true)
    try {
      const { error: signInError } = await signIn(cleanEmail, password)
      if (signInError) {
        setError(authErrorMessage(signInError))
        return
      }
      navigate(redirectTo, { replace: true })
    } catch {
      setError('No se pudo iniciar sesión. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Iniciar sesión"
      subtitle="Entrá para gestionar tus productos y vender desde el punto de venta."
      footer={
        <>
          ¿Todavía no tenés cuenta?{' '}
          <Link
            to="/registro"
            className="font-semibold text-slate-900 underline-offset-4 hover:underline"
          >
            Creá tu tienda
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {error ? <Alert tone="error">{error}</Alert> : null}

        <Field label="Email" htmlFor="login-email" required>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="vos@tutienda.com"
            className={inputClass}
            disabled={submitting}
            autoFocus
          />
        </Field>

        <Field label="Contraseña" htmlFor="login-password" required>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Tu contraseña"
            className={inputClass}
            disabled={submitting}
          />
        </Field>

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {submitting ? 'Ingresando...' : 'Ingresar'}
        </Button>
      </form>
    </AuthShell>
  )
}
