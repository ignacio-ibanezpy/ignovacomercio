import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { authErrorMessage } from '../../lib/authMessages'
import { validateResetPassword } from '../../lib/password'
import Alert from '../../components/ui/Alert'
import AuthShell from '../../components/ui/AuthShell'
import Button from '../../components/ui/Button'
import Field from '../../components/ui/Field'
import { inputClass } from '../../components/ui/formStyles'

export default function ResetPassword() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setError('')
    const validationError = validateResetPassword(password, confirmation)
    if (validationError) {
      setError(validationError)
      return
    }

    setSubmitting(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        const message = updateError.message ?? ''
        if (/session|token|expired|invalid/i.test(message)) {
          setError(
            'El enlace para restablecer la contraseña expiró o no es válido. Pedí uno nuevo desde el inicio de sesión.',
          )
        } else {
          setError(authErrorMessage(updateError))
        }
        return
      }

      try {
        await supabase.auth.signOut({ scope: 'local' })
      } catch {
        // La contraseña ya se actualizó; si falla el cierre local, igual volvemos al login.
      }

      navigate('/login', {
        replace: true,
        state: {
          message: 'Tu contraseña se actualizó correctamente. Ya podés iniciar sesión.',
        },
      })
    } catch {
      setError('No se pudo actualizar la contraseña. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Nueva contraseña"
      subtitle="Ingresá una contraseña nueva para tu cuenta. Después vas a volver al inicio de sesión."
      footer={
        <Link
          to="/login"
          className="font-semibold text-slate-900 underline-offset-4 hover:underline"
        >
          Volver a iniciar sesión
        </Link>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {error ? <Alert tone="error">{error}</Alert> : null}

        <Field
          label="Nueva contraseña"
          htmlFor="reset-password"
          hint="Mínimo 6 caracteres."
          required
        >
          <input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Tu nueva contraseña"
            className={inputClass}
            disabled={submitting}
            autoFocus
          />
        </Field>

        <Field label="Repetí la contraseña" htmlFor="reset-password-confirmation" required>
          <input
            id="reset-password-confirmation"
            type="password"
            autoComplete="new-password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            placeholder="Repetí la contraseña"
            className={inputClass}
            disabled={submitting}
          />
        </Field>

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {submitting ? 'Guardando...' : 'Guardar nueva contraseña'}
        </Button>
      </form>
    </AuthShell>
  )
}
