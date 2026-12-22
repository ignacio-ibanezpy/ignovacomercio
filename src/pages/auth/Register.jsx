import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/auth'
import { authErrorMessage } from '../../lib/authMessages'
import Alert from '../../components/ui/Alert'
import AuthShell from '../../components/ui/AuthShell'
import Button from '../../components/ui/Button'
import Field from '../../components/ui/Field'
import { inputClass } from '../../components/ui/formStyles'

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/

export default function Register() {
  const { user, authLoading, signUp } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sentTo, setSentTo] = useState('')

  if (!authLoading && user) return <Navigate to="/admin" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setError('')
    const cleanEmail = email.trim()

    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError('Ingresá un email válido.')
      return
    }
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.')
      return
    }
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setSubmitting(true)
    try {
      const { data, error: signUpError } = await signUp(cleanEmail, password)
      if (signUpError) {
        setError(authErrorMessage(signUpError))
        return
      }
      if (data.session) {
        navigate('/admin', { replace: true })
        return
      }
      setSentTo(cleanEmail)
    } catch {
      setError('No se pudo crear la cuenta. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setSubmitting(false)
    }
  }

  if (sentTo) {
    return (
      <AuthShell
        title="Revisá tu correo"
        subtitle="Ya casi está: falta confirmar tu email para activar la cuenta."
        footer={
          <Link
            to="/login"
            className="font-semibold text-slate-900 underline-offset-4 hover:underline"
          >
            Ir a iniciar sesión
          </Link>
        }
      >
        <Alert tone="success">
          Te enviamos un enlace de confirmación a <strong className="break-all">{sentTo}</strong>.
          Cuando lo abras, iniciá sesión para crear tu tienda.
        </Alert>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Creá tu cuenta"
      subtitle="Registrate como dueño. En el siguiente paso vas a configurar tu tienda."
      footer={
        <>
          ¿Ya tenés cuenta?{' '}
          <Link
            to="/login"
            className="font-semibold text-slate-900 underline-offset-4 hover:underline"
          >
            Iniciá sesión
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {error ? <Alert tone="error">{error}</Alert> : null}

        <Field label="Email" htmlFor="register-email" required>
          <input
            id="register-email"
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

        <Field
          label="Contraseña"
          htmlFor="register-password"
          hint="Usá al menos 6 caracteres."
          required
        >
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Creá una contraseña"
            className={inputClass}
            disabled={submitting}
          />
        </Field>

        <Field label="Repetir contraseña" htmlFor="register-confirm" required>
          <input
            id="register-confirm"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Escribila de nuevo"
            className={inputClass}
            disabled={submitting}
          />
        </Field>

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {submitting ? 'Creando cuenta...' : 'Crear cuenta'}
        </Button>
      </form>
    </AuthShell>
  )
}
