const BUSINESS_ERROR_PATTERNS = [
  /stock insuficiente/i,
  /no pertenece a la tienda/i,
  /no ten[eé]s permiso/i,
  /carrito est[aá] vac[ií]o/i,
  /formato de [ií]tems inv[aá]lido/i,
  /cantidad entera positiva/i,
  /m[eé]todo de pago inv[aá]lido/i,
  /canal de venta inv[aá]lido/i,
  /supera el m[aá]ximo permitido/i,
  /120 caracteres/i,
  /ten[eé]s que iniciar sesi[oó]n/i,
]

function errorMessage(error) {
  return typeof error === 'string' ? error : error?.message ?? ''
}

export function isBusinessSaleError(error) {
  const message = errorMessage(error)
  return BUSINESS_ERROR_PATTERNS.some((pattern) => pattern.test(message))
}

export function friendlySaleError(error) {
  const message = errorMessage(error)
  if (isBusinessSaleError(error)) return message
  return 'No se pudo registrar la venta. Revisá la conexión e intentá de nuevo.'
}
