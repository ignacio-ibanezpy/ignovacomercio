import { formatGs } from './format.js'

export function filterCatalogProducts(products, { search = '', categoryId = 'all' } = {}) {
  const term = String(search ?? '').trim().toLowerCase()
  const category = String(categoryId ?? 'all')

  return (products ?? []).filter((product) => {
    if (product.active === false) return false
    if (category !== 'all' && product.category_id !== category) return false
    if (!term) return true

    return [product.name, product.description].some((value) =>
      String(value ?? '').toLowerCase().includes(term),
    )
  })
}

export function buildWhatsAppOrderMessage({ storeName, items = [], total = 0, customerName = '' }) {
  const cleanStoreName = String(storeName ?? '').trim() || 'tienda'
  const lines = [`Hola ${cleanStoreName}! Quiero hacer un pedido:`]

  for (const item of items) {
    const quantity = Number(item.quantity) || 0
    const unitPrice = Number(item.sale_price) || 0
    lines.push(`• ${quantity} x ${item.name} — ${formatGs(unitPrice * quantity)}`)
  }

  lines.push('', `Total: ${formatGs(total)}`)

  const cleanCustomerName = String(customerName ?? '').trim()
  if (cleanCustomerName) lines.push(`Cliente: ${cleanCustomerName}`)

  return lines.join('\n')
}

export function buildWhatsAppOrderUrl(whatsapp, message) {
  const digits = String(whatsapp ?? '').replace(/\D/g, '')
  if (digits.length < 8) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(String(message ?? ''))}`
}
