const BUSINESS_CODES = new Set(['22023', '42501', '22003', '28000'])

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
  /no alcanza para cubrir el total/i,
  /monto abonado no puede ser negativo/i,
  /referencia de pago no puede superar/i,
  /ten[eé]s que iniciar sesi[oó]n/i,
]

export const UNKNOWN_SALE_MESSAGE =
  'No pudimos confirmar si la venta se registró. Reintentá el cobro sin modificar el carrito para evitar una venta duplicada.'

function errorMessage(error) {
  return typeof error === 'string' ? error : error?.message ?? ''
}

export function isBusinessSaleError(error) {
  const message = errorMessage(error)
  const code = typeof error === 'object' && error ? error.code ?? '' : ''

  if (BUSINESS_CODES.has(code)) return true
  // P0001 es un código genérico de PL/pgSQL: solo es de negocio si el mensaje es de stock.
  if (code === 'P0001' && /stock insuficiente/i.test(message)) return true

  return BUSINESS_ERROR_PATTERNS.some((pattern) => pattern.test(message))
}

export function friendlySaleError(error) {
  const message = errorMessage(error)
  if (isBusinessSaleError(error)) return message
  return 'No se pudo registrar la venta. Revisá la conexión e intentá de nuevo.'
}
