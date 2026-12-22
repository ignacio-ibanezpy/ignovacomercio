import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  channelLabel,
  formatGs,
  paymentLabel,
  saleCode,
} from '../src/lib/format.js'
import { isValidSlug, slugify } from '../src/lib/slug.js'
import {
  addToCart,
  buildSaleRequest,
  cartCount,
  cartTotal,
  removeFromCart,
  syncCartWithProducts,
} from '../src/lib/cart.js'
import {
  UNKNOWN_SALE_MESSAGE,
  friendlySaleError,
  isBusinessSaleError,
} from '../src/lib/sales.js'
import {
  isValidWhatsapp,
  parseNonNegativeInt,
} from '../src/lib/validation.js'
import { buildProductMutation, getStockStatus } from '../src/lib/products.js'
import { authErrorMessage } from '../src/lib/authMessages.js'
import { createRequestId } from '../src/lib/ids.js'

const PRODUCT_A = {
  id: 'prod-a',
  name: 'Remera',
  sale_price: 100000,
  stock: 3,
  active: true,
}

const PRODUCT_B = {
  id: 'prod-b',
  name: 'Camisa',
  sale_price: 180000,
  stock: 1,
  active: true,
}

test('formatGs formatea guaraníes con punto de miles y sin decimales', () => {
  assert.equal(formatGs(0), 'Gs. 0')
  assert.equal(formatGs(150000), 'Gs. 150.000')
  assert.equal(formatGs(1234567), 'Gs. 1.234.567')
  assert.equal(formatGs(2500.4), 'Gs. 2.500')
  assert.equal(formatGs(-1500), '-Gs. 1.500')
  assert.equal(formatGs(null), 'Gs. 0')
})

test('etiquetas de pago, canal y código de venta', () => {
  assert.equal(paymentLabel('efectivo'), 'Efectivo')
  assert.equal(paymentLabel('transferencia'), 'Transferencia')
  assert.equal(paymentLabel('tarjeta'), 'Tarjeta')
  assert.equal(paymentLabel('qr'), 'QR')
  assert.equal(paymentLabel('otro'), 'otro')
  assert.equal(channelLabel('pos'), 'POS')
  assert.equal(channelLabel('whatsapp'), 'WhatsApp')
  assert.equal(saleCode('a1b2c3d4-0000-4000-8000-000000000000'), '#A1B2C3D4')
})

test('slugify normaliza nombres de tienda a slugs válidos', () => {
  assert.equal(slugify('Mi Tienda Ñandú'), 'mi-tienda-nandu')
  assert.equal(slugify('  --Ropa & Accesorios--  '), 'ropa-accesorios')
  assert.equal(slugify('Café / Bar 24 hs'), 'cafe-bar-24-hs')
  assert.equal(slugify(''), '')
  assert.equal(slugify('!!!'), '')

  const longSlug = slugify('a'.repeat(100) + '-' + 'b'.repeat(20))
  assert.ok(longSlug.length <= 80)
  assert.equal(longSlug.endsWith('-'), false)
})

test('isValidSlug exige minúsculas, guiones simples y longitud 2 a 80', () => {
  assert.equal(isValidSlug('mi-tienda'), true)
  assert.equal(isValidSlug('ab'), true)
  assert.equal(isValidSlug('a'), false)
  assert.equal(isValidSlug('Mi-Tienda'), false)
  assert.equal(isValidSlug('-mi-tienda'), false)
  assert.equal(isValidSlug('mi--tienda'), false)
  assert.equal(isValidSlug('mi tienda'), false)
  assert.equal(isValidSlug('a'.repeat(81)), false)
})

test('addToCart agrega productos, respeta el stock y quita al llegar a cero', () => {
  let cart = []
  cart = addToCart(cart, PRODUCT_A)
  assert.deepEqual(cart, [
    { product_id: 'prod-a', name: 'Remera', sale_price: 100000, stock: 3, quantity: 1 },
  ])

  cart = addToCart(cart, PRODUCT_A)
  assert.equal(cart[0].quantity, 2)

  cart = addToCart(cart, PRODUCT_A, 5)
  assert.equal(cart[0].quantity, 3)

  const same = addToCart(cart, PRODUCT_A, 1)
  assert.equal(same, cart, 'no debe crear una copia si ya está en el máximo')

  cart = addToCart(cart, { ...PRODUCT_B, stock: 0 })
  assert.equal(cart.length, 1, 'no debe agregar productos agotados')

  cart = addToCart(cart, PRODUCT_A, -3)
  assert.deepEqual(cart, [])
})

test('addToCart agrega un producto distinto sin pisar el anterior', () => {
  const cart = addToCart(addToCart([], PRODUCT_A), PRODUCT_B)
  assert.deepEqual(cart.map((item) => [item.product_id, item.quantity]), [
    ['prod-a', 1],
    ['prod-b', 1],
  ])
})

test('cartTotal, cartCount y removeFromCart', () => {
  let cart = addToCart(addToCart(addToCart([], PRODUCT_A), PRODUCT_A), PRODUCT_B)
  assert.equal(cartTotal(cart), 380000)
  assert.equal(cartCount(cart), 3)

  cart = removeFromCart(cart, 'prod-a')
  assert.deepEqual(cart.map((item) => item.product_id), ['prod-b'])
  assert.equal(cartTotal(cart), 180000)
  assert.equal(cartCount(cart), 1)
  assert.equal(cartTotal([]), 0)
})

test('syncCartWithProducts actualiza precio/stock, limita cantidades y descarta no disponibles', () => {
  const cart = [
    { product_id: 'prod-a', name: 'Remera', sale_price: 100000, stock: 3, quantity: 3 },
    { product_id: 'prod-b', name: 'Camisa', sale_price: 180000, stock: 1, quantity: 1 },
    { product_id: 'prod-c', name: 'Pantalón', sale_price: 220000, stock: 2, quantity: 1 },
  ]

  const synced = syncCartWithProducts(cart, [
    { ...PRODUCT_A, sale_price: 110000, stock: 2 },
    { ...PRODUCT_B, stock: 0 },
  ])

  assert.deepEqual(synced, [
    { product_id: 'prod-a', name: 'Remera', sale_price: 110000, stock: 2, quantity: 2 },
  ])
})

test('buildSaleRequest envía solo id y cantidad, con null para cliente vacío', () => {
  const cart = addToCart(addToCart([], PRODUCT_A), PRODUCT_A)
  const requestId = '70000000-0000-4000-8000-000000000099'

  const request = buildSaleRequest({
    storeId: 'store-1',
    items: cart,
    customerName: '  Ana  ',
    paymentMethod: 'transferencia',
    channel: 'whatsapp',
    requestId,
  })

  assert.deepEqual(request, {
    p_store_id: 'store-1',
    p_items: [{ product_id: 'prod-a', quantity: 2 }],
    p_payment_method: 'transferencia',
    p_channel: 'whatsapp',
    p_customer_name: 'Ana',
    p_client_request_id: requestId,
  })
  assert.equal('sale_price' in request.p_items[0], false)
  assert.equal('unit_price' in request.p_items[0], false)

  const withoutCustomer = buildSaleRequest({
    storeId: 'store-1',
    items: cart,
    customerName: '   ',
    paymentMethod: 'efectivo',
    channel: 'pos',
    requestId,
  })
  assert.equal(withoutCustomer.p_customer_name, null)
})

test('friendlySaleError muestra mensajes de negocio y oculta errores técnicos', () => {
  assert.equal(
    friendlySaleError({ message: 'Stock insuficiente para "Remera": disponible 1, solicitado 2.' }),
    'Stock insuficiente para "Remera": disponible 1, solicitado 2.',
  )
  assert.equal(
    friendlySaleError({ message: 'La tienda no existe o no tenés permiso para operar en ella.' }),
    'La tienda no existe o no tenés permiso para operar en ella.',
  )
  assert.equal(
    friendlySaleError({ message: 'Failed to fetch' }),
    'No se pudo registrar la venta. Revisá la conexión e intentá de nuevo.',
  )
  assert.equal(
    friendlySaleError(null),
    'No se pudo registrar la venta. Revisá la conexión e intentá de nuevo.',
  )
})

test('isBusinessSaleError distingue errores de negocio de errores de red', () => {
  assert.equal(isBusinessSaleError({ message: 'Stock insuficiente para "Remera": disponible 1, solicitado 2.' }), true)
  assert.equal(isBusinessSaleError({ message: 'El carrito está vacío.' }), true)
  assert.equal(isBusinessSaleError({ message: 'Failed to fetch' }), false)
  assert.equal(isBusinessSaleError(null), false)
})

test('isBusinessSaleError reconoce códigos SQL de negocio y no confunde P0001 genérico', () => {
  assert.equal(isBusinessSaleError({ code: '22023', message: 'texto cambiado' }), true)
  assert.equal(isBusinessSaleError({ code: '42501', message: 'texto cambiado' }), true)
  assert.equal(isBusinessSaleError({ code: '22003', message: 'texto cambiado' }), true)
  assert.equal(isBusinessSaleError({ code: 'P0001', message: 'Stock insuficiente para "Remera".' }), true)
  assert.equal(isBusinessSaleError({ code: 'P0001', message: 'No se pudo recuperar la venta existente.' }), false)
  assert.equal(isBusinessSaleError({ code: 'PGRST301', message: 'JWT expired' }), false)
  assert.match(UNKNOWN_SALE_MESSAGE, /sin modificar el carrito/i)
})

test('createRequestId usa randomUUID si existe y genera un UUID v4 con getRandomValues si no', () => {
  assert.equal(createRequestId({ randomUUID: () => 'uuid-provisto' }), 'uuid-provisto')

  const fakeCrypto = {
    getRandomValues: (bytes) => {
      bytes.set([0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88])
      return bytes
    },
  }
  assert.equal(
    createRequestId(fakeCrypto),
    '12345678-9abc-4ef0-9122-334455667788',
  )
})

test('buildProductMutation no pisa el stock si no cambió y lo protege si cambió', () => {
  const original = { stock: 10 }

  const priceOnly = buildProductMutation(original, { name: 'Remera', sale_price: 120000, stock: 10 })
  assert.equal('stock' in priceOnly.payload, false)
  assert.equal(priceOnly.stockGuard, null)

  const stockChanged = buildProductMutation(original, { name: 'Remera', sale_price: 100000, stock: 12 })
  assert.equal(stockChanged.payload.stock, 12)
  assert.equal(stockChanged.stockGuard, 10)

  const insert = buildProductMutation(null, { name: 'Nueva', sale_price: 1000, stock: 3 })
  assert.equal(insert.payload.stock, 3)
  assert.equal(insert.stockGuard, null)
})

test('authErrorMessage traduce los errores frecuentes de Supabase Auth', () => {
  assert.equal(authErrorMessage({ message: 'Invalid login credentials' }), 'Email o contraseña incorrectos.')
  assert.equal(
    authErrorMessage({ message: 'Email not confirmed' }),
    'Confirmá tu email desde el enlace que te enviamos antes de iniciar sesión.',
  )
  assert.equal(authErrorMessage({ message: 'User already registered' }), 'Ya existe una cuenta con ese email.')
  assert.equal(
    authErrorMessage({ message: 'Password should be at least 6 characters.' }),
    'La contraseña debe tener al menos 6 caracteres.',
  )
  assert.equal(authErrorMessage({ error_code: 'weak_password', message: 'Weak password' }), 'La contraseña debe tener al menos 6 caracteres.')
  assert.equal(
    authErrorMessage({ message: 'Email rate limit exceeded' }),
    'Demasiados intentos. Esperá unos minutos y volvé a probar.',
  )
  assert.equal(authErrorMessage(null), 'No se pudo completar la operación. Intentá de nuevo.')
})

test('parseNonNegativeInt acepta enteros no negativos y rechaza decimales, negativos y texto', () => {
  assert.equal(parseNonNegativeInt('0'), 0)
  assert.equal(parseNonNegativeInt('150000'), 150000)
  assert.equal(parseNonNegativeInt(' 42 '), 42)
  assert.equal(parseNonNegativeInt(''), null)
  assert.equal(parseNonNegativeInt('1.5'), null)
  assert.equal(parseNonNegativeInt('1,5'), null)
  assert.equal(parseNonNegativeInt('-1'), null)
  assert.equal(parseNonNegativeInt('12abc'), null)
  assert.equal(parseNonNegativeInt('999999999999999999999'), null)
  assert.equal(parseNonNegativeInt('10', { min: 1 }), 10)
  assert.equal(parseNonNegativeInt('0', { min: 1 }), null)
})

test('isValidWhatsapp acepta vacío o 8 a 15 dígitos', () => {
  assert.equal(isValidWhatsapp(''), true)
  assert.equal(isValidWhatsapp('595981123456'), true)
  assert.equal(isValidWhatsapp('12345678'), true)
  assert.equal(isValidWhatsapp('1234567'), false)
  assert.equal(isValidWhatsapp('+595 981 123456'), false)
  assert.equal(isValidWhatsapp('1234567890123456'), false)
})

test('getStockStatus clasifica agotado, stock bajo y disponible', () => {
  assert.equal(getStockStatus(0, 5), 'out')
  assert.equal(getStockStatus(-2, 5), 'out')
  assert.equal(getStockStatus(5, 5), 'low')
  assert.equal(getStockStatus(1, 5), 'low')
  assert.equal(getStockStatus(6, 5), 'ok')
  assert.equal(getStockStatus(1, 0), 'ok')
  assert.equal(getStockStatus(0, 0), 'out')
})
