export const MAX_DISCOUNT_AMOUNT = 2147483647

export const DISCOUNT_MODES = [
  { value: 'amount', label: 'Gs.' },
  { value: 'percent', label: '%' },
]

function invalidDiscount(subtotal, error) {
  return { valid: false, discount: 0, total: subtotal, error }
}

export function calculateDiscount(subtotal, mode = 'amount', rawValue = '') {
  const safeSubtotal = Math.max(0, Math.trunc(Number(subtotal) || 0))
  const value = String(rawValue ?? '').trim()

  if (!value) {
    return { valid: true, discount: 0, total: safeSubtotal, error: '' }
  }

  if (mode === 'percent') {
    if (!/^\d+(?:[.,]\d+)?$/.test(value)) {
      return invalidDiscount(safeSubtotal, 'Ingresá un porcentaje válido entre 0 y 100.')
    }
    const percent = Number(value.replace(',', '.'))
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      return invalidDiscount(
        safeSubtotal,
        'El porcentaje de descuento debe estar entre 0 y 100.',
      )
    }
    const discount = Math.min(safeSubtotal, Math.round((safeSubtotal * percent) / 100))
    return { valid: true, discount, total: safeSubtotal - discount, error: '' }
  }

  if (!/^\d+$/.test(value)) {
    return invalidDiscount(
      safeSubtotal,
      'Ingresá un descuento entero en guaraníes, sin puntos ni símbolos.',
    )
  }

  const amount = Number(value)
  if (!Number.isSafeInteger(amount) || amount > MAX_DISCOUNT_AMOUNT) {
    return invalidDiscount(safeSubtotal, 'El descuento supera el máximo permitido.')
  }
  if (amount > safeSubtotal) {
    return invalidDiscount(safeSubtotal, 'El descuento no puede superar el subtotal.')
  }

  return { valid: true, discount: amount, total: safeSubtotal - amount, error: '' }
}
