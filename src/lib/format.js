const numberFormatter = new Intl.NumberFormat('es-PY', {
  maximumFractionDigits: 0,
})

const dateTimeFormatter = new Intl.DateTimeFormat('es-PY', {
  timeZone: 'America/Asuncion',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const PAYMENT_LABELS = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
  qr: 'QR',
}

const CHANNEL_LABELS = {
  pos: 'Mostrador (POS)',
  whatsapp: 'Pedido por WhatsApp',
}

export function formatGs(value) {
  const parsed = Number(value)
  const amount = Number.isFinite(parsed) ? Math.round(parsed) : 0
  const sign = amount < 0 ? '-' : ''
  return `${sign}Gs. ${numberFormatter.format(Math.abs(amount))}`
}

export function formatDateTime(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return dateTimeFormatter.format(date)
}

export function paymentLabel(method) {
  return PAYMENT_LABELS[method] ?? method ?? ''
}

export function channelLabel(channel) {
  return CHANNEL_LABELS[channel] ?? channel ?? ''
}

export function saleCode(id) {
  return `#${String(id ?? '').slice(0, 8).toUpperCase()}`
}
