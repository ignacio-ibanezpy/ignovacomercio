function normalizeStock(stock) {
  return Math.max(0, Math.trunc(Number(stock) || 0))
}

function cartLine(product, quantity) {
  return {
    product_id: product.id,
    name: product.name,
    sale_price: Number(product.sale_price) || 0,
    stock: normalizeStock(product.stock),
    quantity,
  }
}

export function addToCart(items, product, delta = 1) {
  const stock = normalizeStock(product.stock)
  const existing = items.find((item) => item.product_id === product.id)
  const current = existing?.quantity ?? 0
  const desired = Math.min(current + delta, stock)

  if (desired <= 0) {
    return existing ? items.filter((item) => item.product_id !== product.id) : items
  }
  if (existing && desired === current) return items

  const nextLine = cartLine(product, desired)
  return existing
    ? items.map((item) => (item.product_id === product.id ? nextLine : item))
    : [...items, nextLine]
}

export function removeFromCart(items, productId) {
  return items.filter((item) => item.product_id !== productId)
}

export function cartTotal(items) {
  return items.reduce((total, item) => total + item.sale_price * item.quantity, 0)
}

export function cartCount(items) {
  return items.reduce((count, item) => count + item.quantity, 0)
}

export function syncCartWithProducts(items, products) {
  const productsById = new Map(products.map((product) => [product.id, product]))

  return items.flatMap((item) => {
    const product = productsById.get(item.product_id)
    if (!product || !product.active) return []

    const stock = normalizeStock(product.stock)
    const quantity = Math.min(item.quantity, stock)
    if (quantity <= 0) return []

    return [cartLine(product, quantity)]
  })
}

export function buildSaleRequest({
  storeId,
  items,
  customerName,
  paymentMethod,
  channel,
  paymentReference = null,
  cashReceived = null,
  discountAmount = 0,
  requestId,
}) {
  return {
    p_store_id: storeId,
    p_items: items.map((item) => ({
      product_id: item.product_id,
      quantity: item.quantity,
    })),
    p_payment_method: paymentMethod,
    p_channel: channel,
    p_customer_name: customerName.trim() || null,
    p_payment_reference: paymentReference,
    p_cash_received: cashReceived,
    p_discount_amount: discountAmount,
    p_client_request_id: requestId,
  }
}
