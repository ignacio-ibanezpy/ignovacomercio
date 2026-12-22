import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  PackageSearch,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShoppingCart,
} from 'lucide-react'
import { useAuth } from '../../context/auth'
import { supabase } from '../../lib/supabase'
import {
  addToCart,
  buildSaleRequest,
  cartCount,
  cartTotal,
  removeFromCart,
  syncCartWithProducts,
} from '../../lib/cart'
import { formatGs } from '../../lib/format'
import { createRequestId } from '../../lib/ids'
import { calculateDiscount } from '../../lib/discounts'
import {
  evaluateCash,
  getCashInputValue,
  validatePayment,
} from '../../lib/payments'
import {
  UNKNOWN_SALE_MESSAGE,
  friendlySaleError,
  isBusinessSaleError,
} from '../../lib/sales'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import ProductThumb from '../../components/ui/ProductThumb'
import StockBadge from '../../components/ui/StockBadge'
import { inputClass } from '../../components/ui/formStyles'
import CartPanel from '../../components/admin/CartPanel'
import ReceiptModal from '../../components/admin/ReceiptModal'

const DEFAULT_PAYMENT_METHOD = 'efectivo'
const DEFAULT_CHANNEL = 'pos'

export default function POS() {
  const { store } = useAuth()

  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [catalogError, setCatalogError] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')

  const [cart, setCart] = useState([])
  const [customerName, setCustomerName] = useState('')
  const [discountMode, setDiscountMode] = useState('amount')
  const [discountValue, setDiscountValue] = useState('')
  const [paymentMethod, setPaymentMethod] = useState(DEFAULT_PAYMENT_METHOD)
  const [channel, setChannel] = useState(DEFAULT_CHANNEL)
  const [cashReceived, setCashReceived] = useState('')
  const [cashTouched, setCashTouched] = useState(false)
  const [transferReference, setTransferReference] = useState('')
  const [cardType, setCardType] = useState('debito')
  const [cardReference, setCardReference] = useState('')
  const [qrReference, setQrReference] = useState('')
  const [processing, setProcessing] = useState(false)
  const [pendingRetry, setPendingRetry] = useState(false)
  const [saleError, setSaleError] = useState('')
  const [mobileCartOpen, setMobileCartOpen] = useState(false)

  const [lastReceipt, setLastReceipt] = useState(null)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const checkoutRef = useRef({ signature: null, requestId: null })

  const loadCatalog = useCallback(
    async ({ syncCart = false } = {}) => {
      try {
        const [productsResult, categoriesResult] = await Promise.all([
          supabase
            .from('products')
            .select('*')
            .eq('store_id', store.id)
            .eq('active', true)
            .order('name', { ascending: true }),
          supabase
            .from('categories')
            .select('*')
            .eq('store_id', store.id)
            .order('name', { ascending: true }),
        ])

        if (productsResult.error || categoriesResult.error) {
          setCatalogError('No se pudo cargar el catálogo. Revisá tu conexión e intentá de nuevo.')
          return false
        }

        const nextProducts = productsResult.data ?? []
        setProducts(nextProducts)
        setCategories(categoriesResult.data ?? [])
        setCatalogError('')
        if (syncCart) setCart((previous) => syncCartWithProducts(previous, nextProducts))
        return true
      } catch {
        setCatalogError('No se pudo cargar el catálogo. Revisá tu conexión e intentá de nuevo.')
        return false
      } finally {
        setLoading(false)
      }
    },
    [store.id],
  )

  useEffect(() => {
    loadCatalog()
  }, [loadCatalog])

  async function handleRefresh() {
    if (refreshing || processing || pendingRetry) return
    setRefreshing(true)
    try {
      await loadCatalog({ syncCart: true })
    } finally {
      setRefreshing(false)
    }
  }

  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  )

  const quantityById = useMemo(
    () => new Map(cart.map((item) => [item.product_id, item.quantity])),
    [cart],
  )

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase()
    return products.filter((product) => {
      if (categoryFilter !== 'all' && product.category_id !== categoryFilter) return false
      if (!term) return true
      return (
        product.name.toLowerCase().includes(term) ||
        (product.sku ?? '').toLowerCase().includes(term)
      )
    })
  }, [products, categoryFilter, search])

  const subtotal = cartTotal(cart)
  const discountResult = calculateDiscount(subtotal, discountMode, discountValue)
  const discountAmount = discountResult.discount
  const discountError = discountResult.error
  const total = discountResult.total
  const totalCount = cartCount(cart)
  const hasCatalogFilters = search.trim() !== '' || categoryFilter !== 'all'
  const locked = processing || pendingRetry
  const cashInputValue = getCashInputValue(total, cashReceived, cashTouched)
  const cashSummary = evaluateCash(total, cashInputValue)
  const paymentCheck = validatePayment({
    paymentMethod,
    total,
    cashReceivedValue: cashInputValue,
    transferReference,
    cardType,
    cardReference,
    qrReference,
  })

  function clearCatalogFilters() {
    setSearch('')
    setCategoryFilter('all')
  }

  function handleAdd(product) {
    if (locked) return
    setSaleError('')
    setCart((previous) => addToCart(previous, product, 1))
  }

  function handleIncrement(productId) {
    if (locked) return
    setSaleError('')
    setCart((previous) => {
      const line = previous.find((item) => item.product_id === productId)
      if (!line) return previous
      const product = products.find((item) => item.id === productId) ?? {
        id: line.product_id,
        name: line.name,
        sale_price: line.sale_price,
        stock: line.stock,
      }
      return addToCart(previous, product, 1)
    })
  }

  function handleDecrement(productId) {
    if (locked) return
    setSaleError('')
    setCart((previous) => {
      const line = previous.find((item) => item.product_id === productId)
      if (!line) return previous
      return addToCart(
        previous,
        {
          id: line.product_id,
          name: line.name,
          sale_price: line.sale_price,
          stock: line.stock,
        },
        -1,
      )
    })
  }

  function handleRemove(productId) {
    if (locked) return
    setSaleError('')
    setCart((previous) => removeFromCart(previous, productId))
  }

  function handleCustomerNameChange(value) {
    if (locked) return
    setSaleError('')
    setCustomerName(value)
  }

  function handleDiscountModeChange(value) {
    if (locked) return
    setSaleError('')
    setDiscountMode(value)
  }

  function handleDiscountValueChange(value) {
    if (locked) return
    setSaleError('')
    setDiscountValue(value)
  }

  function handlePaymentMethodChange(value) {
    if (locked) return
    setSaleError('')
    setPaymentMethod(value)
  }

  function handleChannelChange(value) {
    if (locked) return
    setSaleError('')
    setChannel(value)
  }

  function handleCashChange(value) {
    if (locked) return
    setSaleError('')
    setCashTouched(true)
    setCashReceived(value)
  }

  function handleCashQuick(kind) {
    if (locked) return
    setSaleError('')
    if (kind === 'exact') {
      setCashTouched(false)
      setCashReceived('')
      return
    }
    setCashTouched(true)
    setCashReceived(kind)
  }

  function handleTransferReferenceChange(value) {
    if (locked) return
    setSaleError('')
    setTransferReference(value)
  }

  function handleCardTypeChange(value) {
    if (locked) return
    setSaleError('')
    setCardType(value)
  }

  function handleCardReferenceChange(value) {
    if (locked) return
    setSaleError('')
    setCardReference(value)
  }

  function handleQrReferenceChange(value) {
    if (locked) return
    setSaleError('')
    setQrReference(value)
  }

  async function handleCheckout() {
    if (!cart.length || processing) return

    const checkoutCart = cart
    const checkoutCustomer = customerName
    const checkoutPayment = paymentMethod
    const checkoutChannel = channel
    const checkoutDiscount = calculateDiscount(cartTotal(checkoutCart), discountMode, discountValue)
    if (!checkoutDiscount.valid) {
      setSaleError(checkoutDiscount.error)
      return
    }
    const checkoutTotal = checkoutDiscount.total
    const checkoutCashInput = getCashInputValue(checkoutTotal, cashReceived, cashTouched)
    const payment = validatePayment({
      paymentMethod: checkoutPayment,
      total: checkoutTotal,
      cashReceivedValue: checkoutCashInput,
      transferReference,
      cardType,
      cardReference,
      qrReference,
    })

    if (payment.error) {
      setSaleError(payment.error)
      return
    }

    setSaleError('')
    setProcessing(true)

    try {
      const signature = JSON.stringify({
        items: checkoutCart.map((item) => [item.product_id, item.quantity]),
        customerName: checkoutCustomer.trim(),
        paymentMethod: checkoutPayment,
        channel: checkoutChannel,
        paymentReference: payment.paymentReference,
        cashReceived: payment.cashReceived,
        discountAmount: checkoutDiscount.discount,
      })

      if (checkoutRef.current.signature !== signature || !checkoutRef.current.requestId) {
        if (pendingRetry) {
          // Con la UI bloqueada no debería cambiar la firma; nunca rotar la clave de un intento sin confirmar.
          setSaleError(UNKNOWN_SALE_MESSAGE)
          return
        }
        checkoutRef.current = { signature, requestId: createRequestId() }
      }

      const request = buildSaleRequest({
        storeId: store.id,
        items: checkoutCart,
        customerName: checkoutCustomer,
        paymentMethod: checkoutPayment,
        channel: checkoutChannel,
        paymentReference: payment.paymentReference,
        cashReceived: payment.cashReceived,
        discountAmount: checkoutDiscount.discount,
        requestId: checkoutRef.current.requestId,
      })

      const { data: sale, error } = await supabase.rpc('register_sale', request)

      if (error) {
        if (isBusinessSaleError(error)) {
          setPendingRetry(false)
          setSaleError(friendlySaleError(error))
          await loadCatalog({ syncCart: true })
        } else {
          setPendingRetry(true)
          setSaleError(UNKNOWN_SALE_MESSAGE)
        }
        return
      }

      if (!sale?.id) {
        setPendingRetry(true)
        setSaleError(UNKNOWN_SALE_MESSAGE)
        return
      }

      // Venta confirmada. Desde acá no se debe volver al error de cobro ni dejar el carrito
      // habilitado para generar una segunda venta.
      checkoutRef.current = { signature: null, requestId: null }
      setPendingRetry(false)

      let receiptItems = checkoutCart.map((item) => ({
        product_name: item.name,
        quantity: item.quantity,
        unit_price: item.sale_price,
      }))

      try {
        const { data: savedItems, error: itemsError } = await supabase
          .from('sale_items')
          .select('product_name, quantity, unit_price')
          .eq('sale_id', sale.id)
          .order('product_name', { ascending: true })

        if (!itemsError && savedItems?.length) receiptItems = savedItems
      } catch {
        // Si no se pueden leer los ítems guardados, el ticket usa el snapshot del carrito.
      }

      setLastReceipt({ sale, items: receiptItems, store })
      setReceiptOpen(true)
      setMobileCartOpen(false)
      setCart([])
      setCustomerName('')
      setDiscountMode('amount')
      setDiscountValue('')
      setPaymentMethod(DEFAULT_PAYMENT_METHOD)
      setChannel(DEFAULT_CHANNEL)
      setCashReceived('')
      setCashTouched(false)
      setTransferReference('')
      setCardType('debito')
      setCardReference('')
      setQrReference('')

      try {
        await loadCatalog()
      } catch {
        // loadCatalog ya informa su propio error de catálogo.
      }
    } catch {
      setPendingRetry(true)
      setSaleError(UNKNOWN_SALE_MESSAGE)
    } finally {
      setProcessing(false)
    }
  }

  const paymentProps = {
    paymentMethod,
    onPaymentMethodChange: handlePaymentMethodChange,
    cashInputValue,
    cashSummary,
    onCashChange: handleCashChange,
    onCashQuick: handleCashQuick,
    transferReference,
    onTransferReferenceChange: handleTransferReferenceChange,
    cardType,
    onCardTypeChange: handleCardTypeChange,
    cardReference,
    onCardReferenceChange: handleCardReferenceChange,
    qrReference,
    onQrReferenceChange: handleQrReferenceChange,
  }

  const cartPanelProps = {
    items: cart,
    count: totalCount,
    subtotal,
    discount: discountAmount,
    discountMode,
    discountValue,
    discountError,
    onDiscountModeChange: handleDiscountModeChange,
    onDiscountValueChange: handleDiscountValueChange,
    total,
    customerName,
    onCustomerNameChange: handleCustomerNameChange,
    channel,
    onChannelChange: handleChannelChange,
    paymentProps,
    onIncrement: handleIncrement,
    onDecrement: handleDecrement,
    onRemove: handleRemove,
    onCheckout: handleCheckout,
    processing,
    locked,
    checkoutBlocked: Boolean(paymentCheck.error || discountError),
    error: saleError,
  }

  return (
    <div className="space-y-6 pb-28 lg:pb-0">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Ventas
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Punto de venta
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Tocá un producto para sumarlo al carrito. Al cobrar, el stock se descuenta en el
            servidor y se genera el ticket.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={handleRefresh}
            disabled={refreshing || processing || pendingRetry}
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
            />
            {refreshing ? 'Actualizando...' : 'Actualizar stock'}
          </Button>
          {lastReceipt ? (
            <Button variant="secondary" onClick={() => setReceiptOpen(true)}>
              <ReceiptText aria-hidden="true" className="size-4" />
              Último ticket
            </Button>
          ) : null}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-label="Catálogo para vender" className="min-w-0 space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar producto o SKU"
                aria-label="Buscar producto"
                className={`${inputClass} pl-10`}
              />
            </div>
            {hasCatalogFilters ? (
              <Button variant="ghost" size="sm" onClick={clearCatalogFilters}>
                Limpiar filtros
              </Button>
            ) : null}
          </div>

          {categories.length > 0 ? (
            <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrar por categoría">
              <button
                type="button"
                aria-pressed={categoryFilter === 'all'}
                onClick={() => setCategoryFilter('all')}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                  categoryFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Todos
              </button>
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={categoryFilter === category.id}
                  onClick={() => setCategoryFilter(category.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                    categoryFilter === category.id
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {category.name}
                </button>
              ))}
            </div>
          ) : null}

          {catalogError ? (
            <div className="space-y-3">
              <Alert tone="error">{catalogError}</Alert>
              <Button variant="secondary" size="sm" onClick={handleRefresh}>
                Reintentar
              </Button>
            </div>
          ) : null}

          {loading ? (
            <div role="status">
              <span className="sr-only">Cargando catálogo...</span>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex gap-3">
                      <div className="size-14 rounded-xl bg-slate-100" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-3/4 rounded bg-slate-100" />
                        <div className="h-3 w-1/2 rounded bg-slate-100" />
                      </div>
                    </div>
                    <div className="mt-5 h-6 w-24 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {!loading && !catalogError && products.length === 0 ? (
            <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <PackageSearch aria-hidden="true" className="size-7" />
              </span>
              <h2 className="mt-4 text-lg font-semibold tracking-tight text-slate-900">
                No hay productos activos para vender
              </h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
                Cargá productos o activá los que tengas inactivos para que aparezcan acá.
              </p>
              <Link
                to="/admin/productos"
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <Plus aria-hidden="true" className="size-4" />
                Ir a Productos
              </Link>
            </div>
          ) : null}

          {!loading && products.length > 0 && filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-sm">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <Search aria-hidden="true" className="size-5" />
              </span>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                No hay productos con esos filtros
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Probá con otra búsqueda o elegí otra categoría.
              </p>
              <Button variant="secondary" size="sm" onClick={clearCatalogFilters} className="mt-5">
                Limpiar filtros
              </Button>
            </div>
          ) : null}

          {!loading && filteredProducts.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => {
                const inCart = quantityById.get(product.id) ?? 0
                const out = product.stock <= 0
                const atMax = !out && inCart >= product.stock
                const disabled = out || atMax
                const unavailable = disabled || locked
                const categoryName = categoriesById.get(product.category_id)

                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleAdd(product)}
                    disabled={unavailable}
                    aria-label={
                      out
                        ? `${product.name}: agotado`
                        : atMax
                          ? `${product.name}: ya agregaste todo el stock disponible`
                          : locked
                            ? `${product.name}: esperá a que termine el cobro`
                            : `Agregar ${product.name} al carrito`
                    }
                    title={
                      locked
                        ? 'Esperá a que termine el cobro'
                        : atMax
                          ? 'Ya agregaste todo el stock disponible'
                          : undefined
                    }
                    className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:shadow-sm"
                  >
                    <div className="flex items-start gap-3">
                      <ProductThumb src={product.image_url} className="size-14" />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-semibold leading-5 text-slate-900">
                          {product.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          {categoryName ? (
                            <span className="truncate text-xs text-slate-500">{categoryName}</span>
                          ) : null}
                          {inCart > 0 ? (
                            <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                              {inCart} en carrito
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-end justify-between gap-3">
                      <div>
                        <p className="text-base font-bold tracking-tight tabular-nums text-slate-900">
                          {formatGs(product.sale_price)}
                        </p>
                        <div className="mt-1.5">
                          <StockBadge
                            stock={product.stock}
                            minStock={product.min_stock}
                            showCount
                          />
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
                          unavailable
                            ? 'bg-slate-100 text-slate-400'
                            : 'bg-slate-900 text-white transition group-hover:bg-slate-800'
                        }`}
                      >
                        {out ? (
                          <PackageSearch className="size-4" />
                        ) : atMax ? (
                          <ShoppingCart className="size-4" />
                        ) : (
                          <Plus className="size-4" />
                        )}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          ) : null}
        </section>

        <div className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
          <CartPanel {...cartPanelProps} idPrefix="desktop" />
        </div>
      </div>

      {totalCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-8px_30px_rgba(15,23,42,0.08)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">
                {totalCount} {totalCount === 1 ? 'unidad' : 'unidades'}
              </p>
              <p className="text-base font-bold tabular-nums text-slate-900">{formatGs(total)}</p>
            </div>
            <Button variant="accent" onClick={() => setMobileCartOpen(true)}>
              <ShoppingCart aria-hidden="true" className="size-4" />
              Ver carrito
            </Button>
          </div>
        </div>
      ) : null}

      <Modal
        open={mobileCartOpen}
        onClose={() => {
          if (!processing) setMobileCartOpen(false)
        }}
        title="Carrito"
        description="Revisá las unidades, elegí cómo cobrar y confirmá la venta."
        size="md"
        dismissible={!processing}
        bodyClassName="bg-slate-50"
      >
        <CartPanel {...cartPanelProps} idPrefix="mobile" hideTitle />
      </Modal>

      <ReceiptModal
        open={receiptOpen && Boolean(lastReceipt)}
        onClose={() => setReceiptOpen(false)}
        receipt={lastReceipt}
      />
    </div>
  )
}
