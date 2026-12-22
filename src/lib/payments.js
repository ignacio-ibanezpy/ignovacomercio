import { formatGs } from './format.js'
import { parseNonNegativeInt } from './validation.js'

export const MAX_CASH_AMOUNT = 2147483647

export const PAYMENT_OPTIONS = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'qr', label: 'QR' },
]

export const CHANNEL_OPTIONS = [
  { value: 'pos', label: 'Mostrador (POS)' },
  { value: 'whatsapp', label: 'Pedido por WhatsApp' },
]

export const CARD_TYPE_OPTIONS = [
  { value: 'debito', label: 'Débito' },
  { value: 'credito', label: 'Crédito' },
]

export function evaluateCash(total, cashReceivedValue) {
  const safeTotal = Math.max(0, Math.trunc(Number(total) || 0))

  if (safeTotal > MAX_CASH_AMOUNT) {
    return {
      valid: false,
      received: null,
      change: null,
      missing: null,
      error: 'El total de la venta supera el máximo permitido.',
    }
  }

  const received = parseNonNegativeInt(cashReceivedValue)

  if (received === null) {
    return {
      valid: false,
      received: null,
      change: null,
      missing: null,
      error: 'Ingresá el monto con el que abona el cliente.',
    }
  }

  if (received > MAX_CASH_AMOUNT) {
    return {
      valid: false,
      received: null,
      change: null,
      missing: null,
      error: 'El monto abonado supera el máximo permitido.',
    }
  }

  if (received < safeTotal) {
    return {
      valid: false,
      received,
      change: null,
      missing: safeTotal - received,
      error: '',
    }
  }

  return {
    valid: true,
    received,
    change: received - safeTotal,
    missing: 0,
    error: '',
  }
}

export function getCashInputValue(total, cashReceived, cashTouched) {
  if (cashTouched) return cashReceived
  return String(Math.max(0, Math.trunc(Number(total) || 0)))
}

export function buildPaymentReference(
  paymentMethod,
  { transferReference = '', cardType = 'debito', cardReference = '', qrReference = '' } = {},
) {
  const clean = (value) => String(value ?? '').trim()

  if (paymentMethod === 'transferencia') return clean(transferReference) || null
  if (paymentMethod === 'tarjeta') {
    const typeLabel = cardType === 'credito' ? 'Crédito' : 'Débito'
    const reference = clean(cardReference)
    return reference ? `${typeLabel} · ${reference}` : typeLabel
  }
  if (paymentMethod === 'qr') return clean(qrReference) || null
  return null
}

export function validatePayment({
  paymentMethod,
  total,
  cashReceivedValue = '',
  transferReference = '',
  cardType = 'debito',
  cardReference = '',
  qrReference = '',
}) {
  if (paymentMethod === 'efectivo') {
    const cash = evaluateCash(total, cashReceivedValue)
    if (!cash.valid) {
      const error = cash.error || `El monto abonado no alcanza: faltan ${formatGs(cash.missing)}.`
      return { error, cashReceived: null, paymentReference: null }
    }
    return { error: '', cashReceived: cash.received, paymentReference: null }
  }

  const paymentReference = buildPaymentReference(paymentMethod, {
    transferReference,
    cardType,
    cardReference,
    qrReference,
  })

  if (paymentReference && paymentReference.length > 120) {
    return {
      error: 'La referencia de pago no puede superar los 120 caracteres.',
      cashReceived: null,
      paymentReference: null,
    }
  }

  return { error: '', cashReceived: null, paymentReference }
}
