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
import {
  buildDateRangeFilter,
  getDateKeyInTimeZone,
  getMonthBounds,
  getPresetRange,
  shiftDateKey,
  zonedDayStartUtc,
} from '../src/lib/periods.js'
import {
  getLowStockProducts,
  mergeRecentMovements,
  summarizeExpenses,
  summarizeFinance,
  summarizeSales,
} from '../src/lib/finance.js'
import { buildStorePublicUrl } from '../src/lib/store.js'
import { clipWithOverflow, fetchAllPages } from '../src/lib/pagination.js'
import {
  buildPaymentReference,
  evaluateCash,
  getCashInputValue,
  validatePayment,
} from '../src/lib/payments.js'
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppOrderUrl,
  filterCatalogProducts,
} from '../src/lib/storefront.js'
import {
  IMPORT_COLUMNS,
  TEMPLATE_ROWS,
  buildImportSummary,
  buildProductInsertPayload,
  createTemplateWorkbook,
  findMissingCategories,
  readImportFile,
  validateImportRows,
} from '../src/lib/importProducts.js'
import * as XLSX from 'xlsx'
import { calculateDiscount } from '../src/lib/discounts.js'
import {
  MAX_IMAGE_INPUT_BYTES,
  buildProductImagePath,
  computeTargetSize,
  uploadProductImage,
  validateImageFile,
} from '../src/lib/images.js'
import { validateResetPassword } from '../src/lib/password.js'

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
  assert.equal(channelLabel('pos'), 'Mostrador (POS)')
  assert.equal(channelLabel('whatsapp'), 'Pedido por WhatsApp')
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
    paymentReference: '  Transferencia 00123  ',
    cashReceived: null,
    requestId,
  })

  assert.deepEqual(request, {
    p_store_id: 'store-1',
    p_items: [{ product_id: 'prod-a', quantity: 2 }],
    p_payment_method: 'transferencia',
    p_channel: 'whatsapp',
    p_customer_name: 'Ana',
    p_payment_reference: '  Transferencia 00123  ',
    p_cash_received: null,
    p_discount_amount: 0,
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
    cashReceived: 250000,
    requestId,
  })
  assert.equal(withoutCustomer.p_customer_name, null)
  assert.equal(withoutCustomer.p_payment_reference, null)
  assert.equal(withoutCustomer.p_cash_received, 250000)
  assert.equal(withoutCustomer.p_discount_amount, 0)

  const discounted = buildSaleRequest({
    storeId: 'store-1',
    items: cart,
    customerName: '',
    paymentMethod: 'efectivo',
    channel: 'pos',
    cashReceived: 180000,
    discountAmount: 20000,
    requestId,
  })
  assert.equal(discounted.p_discount_amount, 20000)
})

test('evaluateCash calcula vuelto, faltante y rechaza montos vacíos o negativos', () => {
  assert.deepEqual(evaluateCash(150000, '200000'), {
    valid: true,
    received: 200000,
    change: 50000,
    missing: 0,
    error: '',
  })
  assert.deepEqual(evaluateCash(150000, '150000'), {
    valid: true,
    received: 150000,
    change: 0,
    missing: 0,
    error: '',
  })

  const short = evaluateCash(150000, '100000')
  assert.equal(short.valid, false)
  assert.equal(short.received, 100000)
  assert.equal(short.change, null)
  assert.equal(short.missing, 50000)
  assert.equal(short.error, '')

  assert.equal(evaluateCash(150000, '').valid, false)
  assert.match(evaluateCash(150000, '').error, /Ingresá el monto/)
  assert.equal(evaluateCash(150000, '-1').valid, false)
  assert.equal(evaluateCash(150000, 'abc').valid, false)
})

test('evaluateCash rechaza montos o totales que no caben en integer', () => {
  const huge = evaluateCash(100000, '3000000000')
  assert.equal(huge.valid, false)
  assert.equal(huge.change, null)
  assert.match(huge.error, /máximo permitido/i)

  const hugeTotal = evaluateCash(3000000000, '3000000000')
  assert.equal(hugeTotal.valid, false)
  assert.match(hugeTotal.error, /total de la venta supera/i)

  const validated = validatePayment({
    paymentMethod: 'efectivo',
    total: 100000,
    cashReceivedValue: '3000000000',
  })
  assert.match(validated.error, /máximo permitido/i)
  assert.equal(validated.cashReceived, null)
})

test('getCashInputValue usa el total exacto hasta que el cajero edita el monto', () => {
  assert.equal(getCashInputValue(150000, '', false), '150000')
  assert.equal(getCashInputValue(150000, '200000', false), '150000')
  assert.equal(getCashInputValue(150000, '200000', true), '200000')
  assert.equal(getCashInputValue(150000, '', true), '')
})

test('buildPaymentReference arma la referencia según el método de pago', () => {
  assert.equal(buildPaymentReference('efectivo', {}), null)
  assert.equal(
    buildPaymentReference('transferencia', { transferReference: '  00123 · Itaú  ' }),
    '00123 · Itaú',
  )
  assert.equal(buildPaymentReference('transferencia', { transferReference: '   ' }), null)
  assert.equal(buildPaymentReference('tarjeta', { cardType: 'debito', cardReference: '4821' }), 'Débito · 4821')
  assert.equal(buildPaymentReference('tarjeta', { cardType: 'credito', cardReference: '  ' }), 'Crédito')
  assert.equal(buildPaymentReference('qr', { qrReference: ' OP-99 ' }), 'OP-99')
  assert.equal(buildPaymentReference('qr', {}), null)
})

test('validatePayment exige efectivo suficiente y limita la referencia a 120 caracteres', () => {
  assert.deepEqual(
    validatePayment({ paymentMethod: 'efectivo', total: 150000, cashReceivedValue: '200000' }),
    { error: '', cashReceived: 200000, paymentReference: null },
  )

  const short = validatePayment({ paymentMethod: 'efectivo', total: 150000, cashReceivedValue: '100000' })
  assert.match(short.error, /no alcanza/i)
  assert.match(short.error, /50\.000/)
  assert.equal(short.cashReceived, null)

  const blank = validatePayment({ paymentMethod: 'efectivo', total: 150000, cashReceivedValue: '' })
  assert.match(blank.error, /Ingresá el monto/)

  assert.deepEqual(
    validatePayment({
      paymentMethod: 'tarjeta',
      total: 150000,
      cashReceivedValue: '999999',
      cardType: 'credito',
      cardReference: '4821',
    }),
    { error: '', cashReceived: null, paymentReference: 'Crédito · 4821' },
  )

  assert.deepEqual(
    validatePayment({
      paymentMethod: 'transferencia',
      total: 150000,
      transferReference: ' 00123 ',
    }),
    { error: '', cashReceived: null, paymentReference: '00123' },
  )

  const tooLong = validatePayment({
    paymentMethod: 'qr',
    total: 150000,
    qrReference: 'x'.repeat(121),
  })
  assert.match(tooLong.error, /120 caracteres/i)
  assert.equal(tooLong.paymentReference, null)
})

test('clipWithOverflow no marca truncamiento cuando hay exactamente el límite', () => {
  const exact = clipWithOverflow(Array.from({ length: 200 }, (_, index) => index), 200)
  assert.equal(exact.rows.length, 200)
  assert.equal(exact.hasMore, false)

  const overflow = clipWithOverflow(Array.from({ length: 201 }, (_, index) => index), 200)
  assert.equal(overflow.rows.length, 200)
  assert.equal(overflow.hasMore, true)

  assert.deepEqual(clipWithOverflow([], 200), { rows: [], hasMore: false })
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

test('getDateKeyInTimeZone usa la fecha local de Asunción, no UTC', () => {
  assert.equal(getDateKeyInTimeZone(new Date('2026-12-21T02:30:00.000Z')), '2026-12-20')
  assert.equal(getDateKeyInTimeZone(new Date('2026-12-21T03:00:00.000Z')), '2026-12-21')
  assert.equal(getDateKeyInTimeZone(new Date('2027-01-01T02:59:59.000Z')), '2026-12-31')
})

test('shiftDateKey y zonedDayStartUtc convierten medianoche local a UTC', () => {
  assert.equal(shiftDateKey('2026-12-21', 1), '2026-12-22')
  assert.equal(shiftDateKey('2026-12-31', 1), '2027-01-01')
  assert.equal(shiftDateKey('2026-03-01', -1), '2026-02-28')
  assert.equal(zonedDayStartUtc('2026-12-21').toISOString(), '2026-12-21T03:00:00.000Z')
  assert.equal(zonedDayStartUtc('2027-01-01').toISOString(), '2027-01-01T03:00:00.000Z')
  assert.throws(() => zonedDayStartUtc('2026-02-31'), /Fecha inválida/)
})

test('getPresetRange arma Hoy, 7 días, Este mes y Todo', () => {
  const now = new Date('2026-12-21T03:30:00.000Z')
  assert.deepEqual(getPresetRange('today', now), {
    preset: 'today',
    fromKey: '2026-12-21',
    toKey: '2026-12-21',
  })
  assert.deepEqual(getPresetRange('7d', now), {
    preset: '7d',
    fromKey: '2026-12-15',
    toKey: '2026-12-21',
  })
  assert.deepEqual(getPresetRange('month', now), {
    preset: 'month',
    fromKey: '2026-12-01',
    toKey: '2026-12-21',
  })
  assert.deepEqual(getPresetRange('all', now), { preset: 'all', fromKey: '', toKey: '' })

  assert.equal(getPresetRange('today', new Date('2026-12-21T02:30:00.000Z')).fromKey, '2026-12-20')
})

test('buildDateRangeFilter valida fechas y calcula límites UTC inclusivos por día local', () => {
  const filter = buildDateRangeFilter('2026-12-01', '2026-12-21')
  assert.equal(filter.error, '')
  assert.equal(filter.gte, '2026-12-01T03:00:00.000Z')
  assert.equal(filter.lt, '2026-12-22T03:00:00.000Z')

  const open = buildDateRangeFilter('', '')
  assert.equal(open.error, '')
  assert.equal(open.gte, null)
  assert.equal(open.lt, null)

  assert.match(buildDateRangeFilter('2026-12-21', '2026-12-01').error, /posterior/i)
  assert.match(buildDateRangeFilter('2026-02-31', '').error, /válida/i)
  assert.match(buildDateRangeFilter('', '21-12-2026').error, /válida/i)
})

test('buildDateRangeFilter no rompe con la fecha Hasta máxima del input date', () => {
  const result = buildDateRangeFilter('', '9999-12-31')
  assert.equal(result.error, 'La fecha "Hasta" no es válida.')
  assert.equal(result.lt, undefined)

  assert.match(buildDateRangeFilter('9999-12-31', '9999-12-31').error, /válida/i)
})

test('fetchAllPages pagina hasta traer todas las filas y corta cuando la página viene incompleta', async () => {
  const calls = []
  const allRows = Array.from({ length: 5 }, (_, index) => ({ id: index + 1 }))
  const fetchPage = async (from, to) => {
    calls.push([from, to])
    return { data: allRows.slice(from, to + 1), error: null }
  }

  const result = await fetchAllPages(fetchPage, { pageSize: 2 })
  assert.deepEqual(calls, [
    [0, 1],
    [2, 3],
    [4, 5],
  ])
  assert.deepEqual(result, { data: allRows, error: null, truncated: false })
})

test('fetchAllPages hace una página extra vacía si la última vino completa', async () => {
  const calls = []
  const fetchPage = async (from, to) => {
    calls.push([from, to])
    return { data: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }].slice(from, to + 1), error: null }
  }

  const result = await fetchAllPages(fetchPage, { pageSize: 2 })
  assert.deepEqual(calls, [
    [0, 1],
    [2, 3],
    [4, 5],
  ])
  assert.equal(result.data.length, 4)
  assert.equal(result.truncated, false)
})

test('fetchAllPages propaga errores y marca truncamiento al agotar maxPages', async () => {
  const failed = await fetchAllPages(
    async (from) => (from === 0 ? { data: [{ id: 1 }], error: null } : { data: null, error: { message: 'boom' } }),
    { pageSize: 1 },
  )
  assert.deepEqual(failed, { data: null, error: { message: 'boom' }, truncated: false })

  const capped = await fetchAllPages(
    async (from, to) => ({ data: [{ id: from }, { id: to }], error: null }),
    { pageSize: 2, maxPages: 2 },
  )
  assert.equal(capped.data.length, 4)
  assert.equal(capped.truncated, true)
  assert.equal(capped.error, null)
})

test('getMonthBounds devuelve el mes local completo en UTC', () => {
  assert.deepEqual(getMonthBounds(new Date('2026-12-21T03:30:00.000Z')), {
    todayKey: '2026-12-21',
    monthKey: '2026-12',
    startIso: '2026-12-01T03:00:00.000Z',
    endIso: '2027-01-01T03:00:00.000Z',
  })
})

test('summarizeFinance calcula KPIs de hoy y del mes con límites locales y ganancia neta real', () => {
  const now = new Date('2026-12-21T15:00:00.000Z')
  const sales = [
    { total: 400000, total_cost: 250000, created_at: '2026-12-21T14:00:00.000Z' },
    { total: 100000, total_cost: 60000, created_at: '2026-12-01T03:30:00.000Z' },
    { total: 500000, total_cost: 200000, created_at: '2026-12-01T02:30:00.000Z' },
  ]
  const expenses = [
    { amount: 20000, created_at: '2026-12-21T13:00:00.000Z' },
    { amount: 30000, created_at: '2026-12-10T15:00:00.000Z' },
    { amount: 99999, created_at: '2026-12-01T02:59:00.000Z' },
  ]

  const summary = summarizeFinance(sales, expenses, now)

  assert.deepEqual(summary.day, {
    salesTotal: 400000,
    cogs: 250000,
    expenses: 20000,
    netProfit: 130000,
    salesCount: 1,
  })
  assert.deepEqual(summary.month, {
    salesTotal: 500000,
    cogs: 310000,
    expenses: 50000,
    netProfit: 140000,
    salesCount: 2,
  })
})

test('summarizeFinance devuelve ceros sin movimientos y permite ganancia negativa', () => {
  const now = new Date('2026-12-21T15:00:00.000Z')
  assert.deepEqual(summarizeFinance([], [], now).month, {
    salesTotal: 0,
    cogs: 0,
    expenses: 0,
    netProfit: 0,
    salesCount: 0,
  })

  const summary = summarizeFinance(
    [{ total: 1000, total_cost: 800, created_at: '2026-12-21T14:00:00.000Z' }],
    [{ amount: 500, created_at: '2026-12-21T14:00:00.000Z' }],
    now,
  )
  assert.equal(summary.day.netProfit, -300)
})

test('summarizeSales y summarizeExpenses totalizan listados', () => {
  const sales = [
    { total: 400000, total_cost: 250000 },
    { total: 100000, total_cost: 60000 },
  ]
  assert.deepEqual(summarizeSales(sales), {
    total: 500000,
    cogs: 310000,
    grossProfit: 190000,
    count: 2,
  })
  assert.deepEqual(summarizeSales([]), { total: 0, cogs: 0, grossProfit: 0, count: 0 })

  assert.deepEqual(summarizeExpenses([{ amount: 20000 }, { amount: 30000 }]), {
    total: 50000,
    count: 2,
  })
  assert.deepEqual(summarizeExpenses([]), { total: 0, count: 0 })
})

test('mergeRecentMovements mezcla ventas y egresos por fecha descendente y corta el límite', () => {
  const sales = [
    { id: 's1', total: 100, created_at: '2026-12-21T10:00:00.000Z' },
    { id: 's2', total: 200, created_at: '2026-12-21T14:00:00.000Z' },
  ]
  const expenses = [
    { id: 'e1', amount: 50, created_at: '2026-12-21T12:00:00.000Z' },
    { id: 'e2', amount: 70, created_at: '2026-12-20T12:00:00.000Z' },
  ]

  const movements = mergeRecentMovements(sales, expenses, 3)
  assert.deepEqual(movements.map((movement) => `${movement.type}:${movement.id}`), [
    'sale:s2',
    'expense:e1',
    'sale:s1',
  ])
  assert.equal(mergeRecentMovements(sales, expenses).length, 4)
})

test('los resúmenes ignoran ventas anuladas', () => {
  const now = new Date('2026-12-21T15:00:00.000Z')
  const sales = [
    {
      id: 's1',
      total: 100000,
      total_cost: 60000,
      status: 'completed',
      created_at: '2026-12-21T14:00:00.000Z',
    },
    {
      id: 's2',
      total: 500000,
      total_cost: 200000,
      status: 'voided',
      created_at: '2026-12-21T13:00:00.000Z',
    },
  ]

  assert.deepEqual(summarizeFinance(sales, [], now).day, {
    salesTotal: 100000,
    cogs: 60000,
    expenses: 0,
    netProfit: 40000,
    salesCount: 1,
  })
  assert.deepEqual(summarizeSales(sales), {
    total: 100000,
    cogs: 60000,
    grossProfit: 40000,
    count: 1,
  })

  const movements = mergeRecentMovements(sales, [], 10)
  assert.deepEqual(movements.map((movement) => movement.id), ['s1'])
})

test('getLowStockProducts prioriza agotados, incluye stock bajo y excluye inactivos o sanos', () => {
  const products = [
    { id: 'ok', name: 'Sano', stock: 10, min_stock: 2, active: true },
    { id: 'low-b', name: 'Bajo B', stock: 3, min_stock: 3, active: true },
    { id: 'out', name: 'Agotado', stock: 0, min_stock: 5, active: true },
    { id: 'low-a', name: 'Bajo A', stock: 1, min_stock: 5, active: true },
    { id: 'inactive', name: 'Inactivo', stock: 0, min_stock: 5, active: false },
  ]

  assert.deepEqual(getLowStockProducts(products).map((product) => product.id), [
    'out',
    'low-a',
    'low-b',
  ])
  assert.deepEqual(getLowStockProducts([]), [])
})

test('buildStorePublicUrl arma el link público sin barras duplicadas', () => {
  assert.equal(
    buildStorePublicUrl('https://ignova.app/', 'bodega-dona-rosa'),
    'https://ignova.app/tienda/bodega-dona-rosa',
  )
  assert.equal(
    buildStorePublicUrl('http://localhost:5173', 'mi-tienda'),
    'http://localhost:5173/tienda/mi-tienda',
  )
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

const CATALOG_PRODUCTS = [
  { id: 'p1', name: 'Remera Negra', description: 'Algodón', category_id: 'c1', sale_price: 85000, stock: 3 },
  { id: 'p2', name: 'Gorra Clásica', description: 'Talle único', category_id: 'c2', sale_price: 50000, stock: 0 },
  { id: 'p3', name: 'Pantalón Jean', description: 'Azul', category_id: 'c1', sale_price: 150000, stock: 2 },
]

test('filterCatalogProducts busca por nombre/descripción y filtra por categoría', () => {
  assert.deepEqual(
    filterCatalogProducts(CATALOG_PRODUCTS, { search: 'remera', categoryId: 'all' }).map((p) => p.id),
    ['p1'],
  )
  assert.deepEqual(
    filterCatalogProducts(CATALOG_PRODUCTS, { search: 'algodón', categoryId: 'all' }).map((p) => p.id),
    ['p1'],
  )
  assert.deepEqual(
    filterCatalogProducts(CATALOG_PRODUCTS, { search: '', categoryId: 'c1' }).map((p) => p.id),
    ['p1', 'p3'],
  )
  assert.deepEqual(
    filterCatalogProducts(CATALOG_PRODUCTS, { search: 'gorra', categoryId: 'c1' }),
    [],
  )
  assert.equal(filterCatalogProducts(CATALOG_PRODUCTS, { search: '  ' }).length, 3)
})

test('buildWhatsAppOrderMessage arma el pedido con cantidades, precios y total', () => {
  const message = buildWhatsAppOrderMessage({
    storeName: 'Bodega Doña Rosa',
    customerName: '  Ana  ',
    items: [
      { name: 'Remera Negra', sale_price: 85000, quantity: 2 },
      { name: 'Gorra Clásica', sale_price: 50000, quantity: 1 },
    ],
    total: 220000,
  })

  assert.equal(
    message,
    [
      'Hola Bodega Doña Rosa! Quiero hacer un pedido:',
      '• 2 x Remera Negra — Gs. 170.000',
      '• 1 x Gorra Clásica — Gs. 50.000',
      '',
      'Total: Gs. 220.000',
      'Cliente: Ana',
    ].join('\n'),
  )

  const withoutCustomer = buildWhatsAppOrderMessage({
    storeName: 'Mi Tienda',
    items: [{ name: 'Producto', sale_price: 1000, quantity: 1 }],
    total: 1000,
  })
  assert.match(withoutCustomer, /^Hola Mi Tienda!/)
  assert.doesNotMatch(withoutCustomer, /Cliente:/)
})

test('buildWhatsAppOrderUrl codifica el mensaje y rechaza teléfonos vacíos', () => {
  const message = 'Hola & pedido\nTotal: Gs. 1.000'
  const url = buildWhatsAppOrderUrl('+595 981 123-456', message)
  assert.equal(
    url,
    `https://wa.me/595981123456?text=${encodeURIComponent(message)}`,
  )
  assert.equal(buildWhatsAppOrderUrl('', message), null)
  assert.equal(buildWhatsAppOrderUrl('abc', message), null)
})

const VALID_IMPORT_ROWS = [
  {
    nombre: 'Remera básica negra',
    categoria: 'Indumentaria',
    precio: 85000,
    costo: 45000,
    stock: 20,
    descripcion: 'Algodón 100%, talles S al XL',
    imagen_url: 'https://ejemplo.com/remera.jpg',
  },
  {
    nombre: 'Gorra clásica',
    categoria: 'Accesorios',
    precio: '50000',
    costo: '',
    stock: '',
    descripcion: '',
    imagen_url: '',
  },
]

test('plantilla de importación tiene columnas exactas y dos filas de ejemplo', async () => {
  assert.deepEqual(IMPORT_COLUMNS, [
    'nombre',
    'categoria',
    'precio',
    'costo',
    'stock',
    'descripcion',
    'imagen_url',
  ])
  assert.deepEqual(TEMPLATE_ROWS, [
    {
      nombre: 'Remera básica negra',
      categoria: 'Indumentaria',
      precio: 85000,
      costo: 45000,
      stock: 20,
      descripcion: 'Algodón 100%, talles S al XL',
      imagen_url: '',
    },
    {
      nombre: 'Gorra clásica',
      categoria: 'Accesorios',
      precio: 50000,
      costo: 25000,
      stock: 15,
      descripcion: 'Talle único ajustable',
      imagen_url: '',
    },
  ])

  const workbook = await createTemplateWorkbook()
  const sheet = workbook.Sheets[workbook.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' })
  assert.deepEqual(rows, TEMPLATE_ROWS)
})

test('validateImportRows acepta filas válidas y aplica defaults en opcionales', () => {
  const entries = validateImportRows(VALID_IMPORT_ROWS)

  assert.equal(entries.length, 2)
  assert.equal(entries[0].rowNumber, 2)
  assert.equal(entries[0].valid, true)
  assert.deepEqual(entries[0].values, {
    nombre: 'Remera básica negra',
    categoria: 'Indumentaria',
    precio: 85000,
    costo: 45000,
    stock: 20,
    descripcion: 'Algodón 100%, talles S al XL',
    imagen_url: 'https://ejemplo.com/remera.jpg',
  })
  assert.equal(entries[1].rowNumber, 3)
  assert.equal(entries[1].valid, true)
  assert.deepEqual(entries[1].values, {
    nombre: 'Gorra clásica',
    categoria: 'Accesorios',
    precio: 50000,
    costo: 0,
    stock: 0,
    descripcion: '',
    imagen_url: '',
  })
})

test('validateImportRows marca errores de campos obligatorios y valores inválidos', () => {
  const entries = validateImportRows([
    { nombre: '', categoria: 'Ropa', precio: 1000 },
    { nombre: 'Sin categoría', categoria: '   ', precio: 1000 },
    { nombre: 'Precio negativo', categoria: 'Ropa', precio: -5 },
    { nombre: 'Precio decimal', categoria: 'Ropa', precio: '10.5' },
    { nombre: 'Precio con puntos', categoria: 'Ropa', precio: '85.000' },
    { nombre: 'Precio texto', categoria: 'Ropa', precio: 'abc' },
    { nombre: 'Costo negativo', categoria: 'Ropa', precio: 1000, costo: -1 },
    { nombre: 'Stock decimal', categoria: 'Ropa', precio: 1000, stock: 1.5 },
    { nombre: 'URL inválida', categoria: 'Ropa', precio: 1000, imagen_url: 'ftp://imagen.jpg' },
    { nombre: 'URL sin protocolo', categoria: 'Ropa', precio: 1000, imagen_url: 'ejemplo.com/a.jpg' },
    { nombre: 'x'.repeat(121), categoria: 'Ropa', precio: 1000 },
    { nombre: 'Categoría larga', categoria: 'c'.repeat(81), precio: 1000 },
  ])

  assert.equal(entries.length, 12)
  assert.ok(entries.every((entry) => entry.valid === false))
  assert.match(entries[0].errors.join(' '), /nombre/i)
  assert.match(entries[1].errors.join(' '), /categoría/i)
  assert.match(entries[2].errors.join(' '), /precio/i)
  assert.match(entries[3].errors.join(' '), /precio/i)
  assert.match(entries[4].errors.join(' '), /precio/i)
  assert.match(entries[5].errors.join(' '), /precio/i)
  assert.match(entries[6].errors.join(' '), /costo/i)
  assert.match(entries[7].errors.join(' '), /stock/i)
  assert.match(entries[8].errors.join(' '), /imagen|URL/i)
  assert.match(entries[9].errors.join(' '), /imagen|URL/i)
  assert.match(entries[10].errors.join(' '), /120/)
  assert.match(entries[11].errors.join(' '), /80/)
})

test('validateImportRows ignora filas vacías y normaliza encabezados con mayúsculas o espacios', () => {
  const entries = validateImportRows([
    { ' Nombre ': 'Remera', CATEGORIA: ' Ropa ', Precio: ' 85000 ', Costo: '45000', Stock: 10 },
    { nombre: '   ', categoria: '', precio: '', costo: '', stock: '', descripcion: '', imagen_url: '' },
  ])

  assert.equal(entries.length, 1)
  assert.equal(entries[0].rowNumber, 2)
  assert.equal(entries[0].valid, true)
  assert.equal(entries[0].values.nombre, 'Remera')
  assert.equal(entries[0].values.categoria, 'Ropa')
  assert.equal(entries[0].values.precio, 85000)
  assert.equal(entries[0].values.costo, 45000)
  assert.equal(entries[0].values.stock, 10)
})

test('findMissingCategories devuelve categorías nuevas sin duplicar por mayúsculas', () => {
  const entries = [
    { valid: true, values: { categoria: 'Indumentaria' } },
    { valid: true, values: { categoria: 'indumentaria' } },
    { valid: true, values: { categoria: 'Accesorios' } },
    { valid: true, values: { categoria: 'Ropa' } },
    { valid: false, values: { categoria: 'Ignorada' } },
  ]

  assert.deepEqual(
    findMissingCategories(entries, [{ name: 'ropa' }]),
    ['Indumentaria', 'Accesorios'],
  )
  assert.deepEqual(findMissingCategories([], []), [])
})

test('buildProductInsertPayload arma el producto para Supabase', () => {
  const [entry] = validateImportRows([
    {
      nombre: '  Remera básica negra  ',
      categoria: 'Indumentaria',
      precio: 85000,
      costo: 45000,
      stock: 20,
      descripcion: '  Algodón  ',
      imagen_url: ' https://ejemplo.com/remera.jpg ',
    },
  ])

  assert.deepEqual(
    buildProductInsertPayload(entry, 'store-1', 'cat-1'),
    {
      store_id: 'store-1',
      category_id: 'cat-1',
      name: 'Remera básica negra',
      description: 'Algodón',
      cost_price: 45000,
      sale_price: 85000,
      stock: 20,
      image_url: 'https://ejemplo.com/remera.jpg',
      active: true,
    },
  )

  const [minimal] = validateImportRows([
    { nombre: 'Gorra', categoria: 'Accesorios', precio: 50000, descripcion: '', imagen_url: '' },
  ])
  assert.equal(buildProductInsertPayload(minimal, 'store-1', 'cat-2').description, null)
  assert.equal(buildProductInsertPayload(minimal, 'store-1', 'cat-2').image_url, null)
  assert.equal(buildProductInsertPayload(minimal, 'store-1', 'cat-2').cost_price, 0)
  assert.equal(buildProductInsertPayload(minimal, 'store-1', 'cat-2').stock, 0)
})

test('buildImportSummary informa importados y omitidos con singular y plural', () => {
  assert.equal(buildImportSummary(15, 2), '15 productos importados, 2 omitidos por error')
  assert.equal(buildImportSummary(1, 1), '1 producto importado, 1 omitido por error')
  assert.equal(buildImportSummary(0, 0), '0 productos importados, 0 omitidos por error')
})

test('validateImportRows rechaza precios que superan el máximo de integer', () => {
  const [entry] = validateImportRows([
    { nombre: 'Muy caro', categoria: 'Ropa', precio: 2147483648 },
  ])
  assert.equal(entry.valid, false)
  assert.match(entry.errors.join(' '), /precio/i)
})

test('readImportFile lee xlsx y csv, normaliza encabezados y conserva el número de fila', async () => {
  const buffer = XLSX.write(await createTemplateWorkbook(), { type: 'array', bookType: 'xlsx' })
  const xlsxRows = await readImportFile(buffer)
  assert.equal(xlsxRows.length, 2)
  assert.equal(xlsxRows[0].__rowNumber, 2)
  assert.equal(xlsxRows[0].nombre, 'Remera básica negra')
  assert.equal(xlsxRows[1].__rowNumber, 3)
  assert.equal(xlsxRows[1].categoria, 'Accesorios')

  const csv = new TextEncoder().encode(
    'Nombre,Categoría,Precio\nGorra,Ropa,50000\n\nRemera,Indumentaria,85000',
  )
  const csvEntries = validateImportRows(await readImportFile(csv.buffer))
  assert.equal(csvEntries.length, 2)
  assert.equal(csvEntries[0].rowNumber, 2)
  assert.equal(csvEntries[0].values.nombre, 'Gorra')
  assert.equal(csvEntries[1].rowNumber, 4)
  assert.equal(csvEntries[1].values.precio, 85000)
})

test('calculateDiscount valida montos en guaraníes y porcentajes', () => {
  assert.deepEqual(calculateDiscount(100000, 'amount', ''), {
    valid: true,
    discount: 0,
    total: 100000,
    error: '',
  })
  assert.deepEqual(calculateDiscount(100000, 'amount', '15000'), {
    valid: true,
    discount: 15000,
    total: 85000,
    error: '',
  })
  assert.deepEqual(calculateDiscount(100000, 'percent', '10'), {
    valid: true,
    discount: 10000,
    total: 90000,
    error: '',
  })
  assert.deepEqual(calculateDiscount(99999, 'percent', '12,5'), {
    valid: true,
    discount: 12500,
    total: 87499,
    error: '',
  })
  assert.deepEqual(calculateDiscount(100000, 'percent', '100'), {
    valid: true,
    discount: 100000,
    total: 0,
    error: '',
  })

  const tooMuch = calculateDiscount(100000, 'amount', '100001')
  assert.equal(tooMuch.valid, false)
  assert.equal(tooMuch.total, 100000)
  assert.match(tooMuch.error, /superar el subtotal/i)

  assert.equal(calculateDiscount(100000, 'amount', '-1').valid, false)
  assert.equal(calculateDiscount(100000, 'amount', '10.5').valid, false)
  assert.equal(calculateDiscount(100000, 'amount', '10.000').valid, false)
  assert.equal(calculateDiscount(100000, 'amount', 'abc').valid, false)
  assert.equal(calculateDiscount(100000, 'percent', '101').valid, false)
  assert.equal(calculateDiscount(100000, 'percent', '-5').valid, false)
  assert.equal(calculateDiscount(100000, 'percent', 'abc').valid, false)
})

test('validateImageFile acepta imágenes válidas y rechaza archivos inválidos o muy pesados', () => {
  assert.equal(validateImageFile({ type: 'image/webp', size: 1024 }), '')
  assert.equal(validateImageFile({ type: 'image/jpeg', size: MAX_IMAGE_INPUT_BYTES }), '')
  assert.match(validateImageFile(null), /imagen/i)
  assert.match(validateImageFile({ type: 'application/pdf', size: 1024 }), /imagen/i)
  assert.match(validateImageFile({ type: 'image/png', size: 0 }), /vacía/i)
  assert.match(
    validateImageFile({ type: 'image/png', size: MAX_IMAGE_INPUT_BYTES + 1 }),
    /15 MB/i,
  )
})

test('computeTargetSize redimensiona manteniendo proporción sin agrandar imágenes chicas', () => {
  assert.deepEqual(computeTargetSize(2000, 1000), { width: 1000, height: 500 })
  assert.deepEqual(computeTargetSize(800, 600), { width: 800, height: 600 })
  assert.deepEqual(computeTargetSize(3000, 4000, 1000), { width: 1000, height: 1333 })
  assert.deepEqual(computeTargetSize(2000, 10), { width: 1000, height: 5 })
})

test('buildProductImagePath usa carpeta de tienda y extensión según el tipo', () => {
  assert.equal(
    buildProductImagePath('store-1', 'image/webp', 'abc-123'),
    'store-1/abc-123.webp',
  )
  assert.equal(
    buildProductImagePath('store-1', 'image/jpeg', 'abc-123'),
    'store-1/abc-123.jpg',
  )
  assert.throws(() => buildProductImagePath('', 'image/webp', 'abc'), /tienda/i)
  assert.equal(
    buildProductImagePath('../otra', 'image/webp', 'abc',),
    'otra/abc.webp',
  )
})

test('uploadProductImage sube a product-images y devuelve la URL pública', async () => {
  const calls = []
  const blob = new Blob(['x'], { type: 'image/webp' })
  const fakeClient = {
    storage: {
      from(bucket) {
        return {
          async upload(path, file, options) {
            calls.push({ bucket, path, file, options })
            return { error: null }
          },
          getPublicUrl(path) {
            return { data: { publicUrl: `https://cdn.example.com/product-images/${path}` } }
          },
        }
      },
    },
  }

  const result = await uploadProductImage({
    supabaseClient: fakeClient,
    storeId: 'store-1',
    blob,
    mimeType: 'image/webp',
    id: 'foto-1',
  })

  assert.equal(calls.length, 1)
  assert.equal(calls[0].bucket, 'product-images')
  assert.equal(calls[0].path, 'store-1/foto-1.webp')
  assert.equal(calls[0].file, blob)
  assert.equal(calls[0].options.contentType, 'image/webp')
  assert.equal(calls[0].options.upsert, false)
  assert.equal(
    result.publicUrl,
    'https://cdn.example.com/product-images/store-1/foto-1.webp',
  )
})

test('validateResetPassword exige mínimo 6 caracteres y confirmación coincidente', () => {
  assert.equal(validateResetPassword('nueva123', 'nueva123'), '')
  assert.match(validateResetPassword('', ''), /nueva contraseña/i)
  assert.match(validateResetPassword('12345', '12345'), /6 caracteres/i)
  assert.match(validateResetPassword('nueva123', 'otra123'), /no coinciden/i)
})
