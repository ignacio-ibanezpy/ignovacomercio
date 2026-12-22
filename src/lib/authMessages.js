const AUTH_ERROR_MESSAGES = [
  [/invalid login credentials/i, 'Email o contraseña incorrectos.'],
  [/email not confirmed/i, 'Confirmá tu email desde el enlace que te enviamos antes de iniciar sesión.'],
  [/user already registered|already been registered/i, 'Ya existe una cuenta con ese email.'],
  [/password should be at least|weak password|password.*6 characters/i, 'La contraseña debe tener al menos 6 caracteres.'],
  [/email rate limit|rate limit exceeded|too many requests|for security purposes.*only request this after/i, 'Demasiados intentos. Esperá unos minutos y volvé a probar.'],
  [/unable to validate email|invalid email/i, 'Ingresá un email válido.'],
  [/signups not allowed|signup is disabled/i, 'El registro está deshabilitado por el momento.'],
]

export function authErrorMessage(error) {
  const message = typeof error === 'string' ? error : error?.message ?? ''
  const code = typeof error === 'object' && error ? error.error_code ?? error.code ?? '' : ''

  if (code === 'weak_password' || code === 'email_not_confirmed') {
    return code === 'weak_password'
      ? 'La contraseña debe tener al menos 6 caracteres.'
      : 'Confirmá tu email desde el enlace que te enviamos antes de iniciar sesión.'
  }

  const match = AUTH_ERROR_MESSAGES.find(([pattern]) => pattern.test(message))
  return match ? match[1] : 'No se pudo completar la operación. Intentá de nuevo.'
}
