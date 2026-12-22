export function validateResetPassword(password, confirmation) {
  const value = String(password ?? '')
  if (!value) return 'Ingresá tu nueva contraseña.'
  if (value.length < 6) return 'La contraseña debe tener al menos 6 caracteres.'
  if (value !== String(confirmation ?? '')) return 'Las contraseñas no coinciden.'
  return ''
}
