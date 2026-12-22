import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/auth'
import { supabase } from '../../lib/supabase'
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
  const [notice, setNotice] = useState(() => location.state?.message ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [resetting, setResetting] = useState(false)

  const from = location.state?.from
  const redirectTo = from ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}` : '/admin'

  if (!authLoading && user) return <Navigate to={redirectTo} replace />

  async function handleForgotPassword() {
    if (submitting || resetting) return
    setError('')
    setNotice('')

    const cleanEmail = email.trim()
    if (!cleanEmail) {
      setError('Ingresá tu email para enviarte el enlace de recuperación.')
      return
    }

    setResetting(true)
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (resetError) {
        setError(authErrorMessage(resetError))
        return
      }
      setNotice(
        'Si el email está registrado, te enviamos un enlace para restablecer tu contraseña. Revisá tu bandeja de entrada.',
      )
    } catch {
      setError('No se pudo enviar el enlace. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setResetting(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setError('')
    setNotice('')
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
        {notice ? <Alert tone="success">{notice}</Alert> : null}

        <Field label="Email" htmlFor="login-email" required>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="vos@tutienda.com"
            className={inputClass}
            disabled={submitting || resetting}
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
            disabled={submitting || resetting}
          />
        </Field>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleForgotPassword}
            disabled={submitting || resetting}
            className="text-sm font-medium text-slate-700 underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          >
            {resetting ? 'Enviando enlace...' : '¿Olvidaste tu contraseña?'}
          </button>
        </div>

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {submitting ? 'Ingresando...' : 'Ingresar'}
        </Button>
      </form>
    </AuthShell>
  )
}
