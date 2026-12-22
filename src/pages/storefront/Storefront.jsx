import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Clock,
  LoaderCircle,
  MapPin,
  MessageCircle,
  Package,
  Search,
  ShoppingCart,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { formatGs } from '../../lib/format'
import {
  addToCart,
  cartCount,
  cartTotal,
  removeFromCart,
  syncCartWithProducts,
} from '../../lib/cart'
import { buildWhatsAppOrderUrl, filterCatalogProducts } from '../../lib/storefront'
import Alert from '../../components/ui/Alert'
import Brand from '../../components/ui/Brand'
import Button from '../../components/ui/Button'
import ProductThumb from '../../components/ui/ProductThumb'
import CartDrawer from '../../components/storefront/CartDrawer'
import { inputClass } from '../../components/ui/formStyles'

const CATALOG_COLUMNS =
  'id, store_id, category_id, name, description, sale_price, stock, image_url, active, created_at'

export default function Storefront() {
  const { slug } = useParams()

  const [store, setStore] = useState(null)
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState('')

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')

  const [cart, setCart] = useState([])
  const [customerName, setCustomerName] = useState('')
  const [cartOpen, setCartOpen] = useState(false)

  const storeId = store?.id

  const loadStore = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    setNotFound(false)
    setStore(null)
    setCategories([])
    setProducts([])
    setCart([])

    const { data: storeData, error: storeError } = await supabase
      .from('stores')
      .select('id, name, slug, description, whatsapp, address, hours, logo_url, primary_color')
      .eq('slug', slug)
      .maybeSingle()

    if (storeError) {
      setLoadError('No pudimos cargar la tienda. Revisá tu conexión e intentá de nuevo.')
      setLoading(false)
      return
    }

    if (!storeData) {
      setStore(null)
      setNotFound(true)
      setLoading(false)
      return
    }

    const [categoriesResult, productsResult] = await Promise.all([
      supabase
        .from('categories')
        .select('id, name')
        .eq('store_id', storeData.id)
        .order('name', { ascending: true }),
      supabase
        .from('catalog_products')
        .select(CATALOG_COLUMNS)
        .eq('store_id', storeData.id)
        .order('name', { ascending: true }),
    ])

    setStore(storeData)

    if (categoriesResult.error || productsResult.error) {
      setLoadError('No pudimos cargar el catálogo. Revisá tu conexión e intentá de nuevo.')
      setLoading(false)
      return
    }

    setCategories(categoriesResult.data ?? [])
    setProducts(productsResult.data ?? [])
    setLoading(false)
  }, [slug])

  useEffect(() => {
    loadStore()
  }, [loadStore])

  const refreshProducts = useCallback(async () => {
    if (!storeId) return
    const { data, error } = await supabase
      .from('catalog_products')
      .select(CATALOG_COLUMNS)
      .eq('store_id', storeId)
      .order('name', { ascending: true })

    if (!error && data) setProducts(data)
  }, [storeId])

  useEffect(() => {
    if (!storeId) return undefined

    const intervalId = window.setInterval(refreshProducts, 5000)

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') refreshProducts()
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', refreshProducts)

    return () => {
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('focus', refreshProducts)
    }
  }, [storeId, refreshProducts])

  useEffect(() => {
    if (!storeId) return undefined

    const channel = supabase
      .channel(`storefront-catalog-${storeId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'catalog_products',
          filter: `store_id=eq.${storeId}`,
        },
        () => {
          refreshProducts()
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [storeId, refreshProducts])

  useEffect(() => {
    setCart((current) => syncCartWithProducts(current, products))
  }, [products])

  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  )

  const visibleCategories = useMemo(
    () => categories.filter((category) => products.some((product) => product.category_id === category.id)),
    [categories, products],
  )

  const filteredProducts = useMemo(
    () => filterCatalogProducts(products, { search, categoryId: categoryFilter }),
    [products, search, categoryFilter],
  )

  const count = cartCount(cart)
  const total = cartTotal(cart)

  function handleAdd(product) {
    setCart((current) => addToCart(current, product))
    setCartOpen(true)
  }

  function handleIncrement(productId) {
    const product = products.find((item) => item.id === productId)
    if (!product) return
    setCart((current) => addToCart(current, product, 1))
  }

  function handleDecrement(productId) {
    const product = products.find((item) => item.id === productId)
    if (!product) return
    setCart((current) => addToCart(current, product, -1))
  }

  function handleRemove(productId) {
    setCart((current) => removeFromCart(current, productId))
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-12">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
          Cargando tienda...
        </div>
      </main>
    )
  }

  if (notFound) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-12">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="flex justify-center">
            <Brand />
          </div>
          <span className="mt-8 inline-flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Package aria-hidden="true" className="size-6" />
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">
            Tienda no encontrada
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            No existe una tienda con la dirección “/tienda/{slug}”. Verificá el link compartido.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Volver al inicio
          </Link>
        </div>
      </main>
    )
  }

  if (!store) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-12">
        <div className="w-full max-w-md space-y-4">
          <Alert tone="error">{loadError || 'No pudimos cargar la tienda.'}</Alert>
          <Button onClick={loadStore} className="w-full">
            Reintentar
          </Button>
        </div>
      </main>
    )
  }

  const whatsappUrl = buildWhatsAppOrderUrl(
    store.whatsapp,
    `Hola ${store.name}! Quiero hacer una consulta.`,
  )

  return (
    <main
      className="min-h-screen bg-slate-50 pb-24"
      style={{ '--brand': store.primary_color || '#0f172a' }}
    >
      <header className="border-b border-slate-200 bg-white">
        <div className="h-1.5 bg-[var(--brand)]" />
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <ProductThumb src={store.logo_url} alt={store.name} className="size-16 sm:size-20" />
              <div className="min-w-0">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                  {store.name}
                </h1>
                {store.description ? (
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                    {store.description}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-500">
                  {store.address ? (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin aria-hidden="true" className="size-3.5" />
                      {store.address}
                    </span>
                  ) : null}
                  {store.hours ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock aria-hidden="true" className="size-3.5" />
                      {store.hours}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  <MessageCircle aria-hidden="true" className="size-4" />
                  Consultar
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                aria-label={`Abrir carrito, ${count} ${count === 1 ? 'unidad' : 'unidades'}`}
                className="relative inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                <ShoppingCart aria-hidden="true" className="size-4" />
                Carrito
                {count > 0 ? (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-white/20 px-1.5 py-0.5 text-xs tabular-nums">
                    {count}
                  </span>
                ) : null}
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {loadError ? (
          <div className="mb-6 space-y-3">
            <Alert tone="error">{loadError}</Alert>
            <Button variant="secondary" size="sm" onClick={loadStore}>
              Reintentar
            </Button>
          </div>
        ) : null}

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-md">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar productos..."
                aria-label="Buscar productos"
                className={`${inputClass} pl-10`}
              />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrar por categoría">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                aria-pressed={categoryFilter === 'all'}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ring-inset transition ${
                  categoryFilter === 'all'
                    ? 'text-white ring-transparent'
                    : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
                }`}
                style={
                  categoryFilter === 'all'
                    ? { backgroundColor: 'var(--brand)' }
                    : undefined
                }
              >
                Todas
              </button>
              {visibleCategories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setCategoryFilter(category.id)}
                  aria-pressed={categoryFilter === category.id}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ring-inset transition ${
                    categoryFilter === category.id
                      ? 'text-white ring-transparent'
                      : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
                  }`}
                  style={
                    categoryFilter === category.id
                      ? { backgroundColor: 'var(--brand)' }
                      : undefined
                  }
                >
                  {category.name}
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Mostrando {filteredProducts.length} de {products.length} productos
          </p>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <Search aria-hidden="true" className="size-5" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              {products.length === 0 ? 'Todavía no hay productos' : 'No encontramos productos'}
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-600">
              {products.length === 0
                ? 'El negocio todavía no publicó productos en su catálogo.'
                : 'Probá con otra búsqueda o cambiá la categoría.'}
            </p>
            {products.length > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch('')
                  setCategoryFilter('all')
                }}
                className="mt-5"
              >
                Limpiar filtros
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProducts.map((product) => {
              const outOfStock = Number(product.stock) <= 0
              const categoryName = categoriesById.get(product.category_id)

              return (
                <article
                  key={product.id}
                  className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
                >
                  <div className="relative">
                    <ProductThumb
                      src={product.image_url}
                      alt={product.name}
                      className="aspect-[4/3] w-full"
                    />
                    {outOfStock ? (
                      <span className="absolute left-3 top-3 rounded-full bg-red-600 px-2.5 py-1 text-xs font-semibold text-white shadow-sm">
                        Agotado
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-semibold leading-6 text-slate-900">
                        {product.name}
                      </h2>
                      {categoryName ? (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                          {categoryName}
                        </span>
                      ) : null}
                    </div>

                    {product.description ? (
                      <p className="mt-1.5 line-clamp-2 text-sm leading-5 text-slate-500">
                        {product.description}
                      </p>
                    ) : null}

                    <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                      <div>
                        <p className="text-lg font-bold tracking-tight tabular-nums text-slate-900">
                          {formatGs(product.sale_price)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {outOfStock ? 'Sin stock' : `${product.stock} disponibles`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAdd(product)}
                        disabled={outOfStock}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:opacity-100"
                        style={outOfStock ? undefined : { backgroundColor: 'var(--brand)' }}
                      >
                        <ShoppingCart aria-hidden="true" className="size-4" />
                        {outOfStock ? 'Agotado' : 'Agregar'}
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {count > 0 && !cartOpen ? (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-xl transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <ShoppingCart aria-hidden="true" className="size-4" />
          Ver carrito ({count}) · {formatGs(total)}
        </button>
      ) : null}

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        storeName={store.name}
        whatsapp={store.whatsapp}
        items={cart}
        count={count}
        total={total}
        customerName={customerName}
        onCustomerNameChange={setCustomerName}
        onIncrement={handleIncrement}
        onDecrement={handleDecrement}
        onRemove={handleRemove}
      />
    </main>
  )
}
