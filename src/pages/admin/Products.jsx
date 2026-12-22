import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoaderCircle, Package, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react'
import { useAuth } from '../../context/auth'
import { supabase } from '../../lib/supabase'
import { formatGs } from '../../lib/format'
import { getStockStatus } from '../../lib/products'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import ProductThumb from '../../components/ui/ProductThumb'
import StockBadge from '../../components/ui/StockBadge'
import ProductFormModal from '../../components/admin/ProductFormModal'
import ImportProductsModal from '../../components/admin/ImportProductsModal'
import { inputClass } from '../../components/ui/formStyles'

export default function Products() {
  const { store } = useAuth()

  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [importOpen, setImportOpen] = useState(false)

  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const loadData = useCallback(async () => {
    const [productsResult, categoriesResult] = await Promise.all([
      supabase.from('products').select('*').eq('store_id', store.id).order('name', { ascending: true }),
      supabase.from('categories').select('*').eq('store_id', store.id).order('name', { ascending: true }),
    ])

    if (productsResult.error || categoriesResult.error) {
      setLoadError('No se pudieron cargar los productos. Revisá tu conexión e intentá de nuevo.')
      setLoading(false)
      return
    }

    setProducts(productsResult.data ?? [])
    setCategories(categoriesResult.data ?? [])
    setLoadError('')
    setLoading(false)
  }, [store.id])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleRetry() {
    setLoadError('')
    setLoading(true)
    await loadData()
  }

  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  )

  const stats = useMemo(() => {
    let low = 0
    let out = 0
    for (const product of products) {
      if (!product.active) continue
      const status = getStockStatus(product.stock, product.min_stock)
      if (status === 'low') low += 1
      if (status === 'out') out += 1
    }
    return { low, out }
  }, [products])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return products.filter((product) => {
      if (categoryFilter !== 'all' && product.category_id !== categoryFilter) return false
      if (!term) return true
      const categoryName = categoriesById.get(product.category_id) ?? ''
      return [product.name, product.sku ?? '', categoryName].some((value) =>
        value.toLowerCase().includes(term),
      )
    })
  }, [products, categoriesById, categoryFilter, search])

  const hasFilters = search.trim() !== '' || categoryFilter !== 'all'

  function clearFilters() {
    setSearch('')
    setCategoryFilter('all')
  }

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  function openEdit(product) {
    setEditing(product)
    setFormOpen(true)
  }

  function closeForm() {
    setFormOpen(false)
    setEditing(null)
  }

  async function handleSaved() {
    closeForm()
    await loadData()
  }

  function openDelete(product) {
    setDeleting(product)
    setDeleteError('')
  }

  async function handleDelete() {
    if (!deleting || deleteBusy) return
    setDeleteBusy(true)
    setDeleteError('')

    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', deleting.id)
      .eq('store_id', store.id)

    setDeleteBusy(false)
    if (error) {
      setDeleteError('No se pudo eliminar el producto. Revisá tu conexión e intentá de nuevo.')
      return
    }

    setDeleting(null)
    await loadData()
  }

  const errorBanner = loadError ? (
    <div className="space-y-3">
      <Alert tone="error">{loadError}</Alert>
      <Button variant="secondary" size="sm" onClick={handleRetry}>
        Reintentar
      </Button>
    </div>
  ) : null

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Catálogo
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Productos
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Cargá precios, costos y stock. Los productos activos aparecen en el catálogo público y
            en el punto de venta.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="secondary" size="lg" onClick={() => setImportOpen(true)}>
            <Upload aria-hidden="true" className="size-4" />
            Importar Excel
          </Button>
          <Button onClick={openCreate} size="lg">
            <Plus aria-hidden="true" className="size-4" />
            Nuevo producto
          </Button>
        </div>
      </header>

      {!loading && !loadError && products.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Productos cargados</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-slate-900">
              {products.length}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Con stock bajo</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-amber-700">
              {stats.low}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Agotados (activos)</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-red-700">
              {stats.out}
            </p>
          </div>
        </div>
      ) : null}

      {errorBanner}

      {loading ? (
        <div className="flex items-center justify-center gap-3 rounded-3xl border border-slate-200 bg-white px-6 py-16 text-sm font-medium text-slate-500 shadow-sm">
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
          Cargando productos...
        </div>
      ) : null}

      {!loading && !loadError && products.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Package aria-hidden="true" className="size-7" />
          </span>
          <h2 className="mt-4 text-lg font-semibold tracking-tight text-slate-900">
            Todavía no hay productos
          </h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
            Cargá tu primer producto para empezar a vender desde el punto de venta y mostrar tu
            catálogo.
          </p>
          <Button onClick={openCreate} className="mt-6">
            <Plus aria-hidden="true" className="size-4" />
            Crear primer producto
          </Button>
        </div>
      ) : null}

      {!loading && !loadError && products.length > 0 ? (
        <>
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
                placeholder="Buscar por nombre, SKU o categoría"
                aria-label="Buscar productos"
                className={`${inputClass} pl-10`}
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filtrar por categoría"
              className={`${inputClass} sm:w-60`}
            >
              <option value="all">Todas las categorías</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            {hasFilters ? (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Limpiar filtros
              </Button>
            ) : null}
          </div>

          <p className="text-xs text-slate-500">
            Mostrando {filtered.length} de {products.length} productos
          </p>

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-sm">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <Search aria-hidden="true" className="size-5" />
              </span>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                No encontramos productos
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Probá con otra búsqueda o cambiá la categoría.
              </p>
              <Button variant="secondary" size="sm" onClick={clearFilters} className="mt-5">
                Limpiar filtros
              </Button>
            </div>
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm md:block">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th scope="col" className="px-5 py-3 font-semibold">
                          Producto
                        </th>
                        <th scope="col" className="px-5 py-3 font-semibold">
                          Categoría
                        </th>
                        <th scope="col" className="px-5 py-3 text-right font-semibold">
                          Precio venta
                        </th>
                        <th scope="col" className="px-5 py-3 text-right font-semibold">
                          Costo
                        </th>
                        <th scope="col" className="px-5 py-3 font-semibold">
                          Stock
                        </th>
                        <th scope="col" className="px-5 py-3 font-semibold">
                          Estado
                        </th>
                        <th scope="col" className="px-5 py-3 text-right font-semibold">
                          <span className="sr-only">Acciones</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filtered.map((product) => (
                        <tr key={product.id} className="transition hover:bg-slate-50/70">
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <ProductThumb src={product.image_url} className="size-11" />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900">{product.name}</p>
                                {product.sku ? (
                                  <p className="mt-0.5 font-mono text-xs text-slate-500">
                                    {product.sku}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                              {categoriesById.get(product.category_id) ?? 'Sin categoría'}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right font-semibold tabular-nums text-slate-900">
                            {formatGs(product.sale_price)}
                          </td>
                          <td className="px-5 py-4 text-right tabular-nums text-slate-500">
                            {formatGs(product.cost_price)}
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex flex-col items-start gap-1.5">
                              <span className="text-xs tabular-nums text-slate-500">
                                {product.stock} u.
                              </span>
                              <StockBadge stock={product.stock} minStock={product.min_stock} />
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                                product.active
                                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                                  : 'bg-slate-100 text-slate-600 ring-slate-200'
                              }`}
                            >
                              {product.active ? 'Activo' : 'Inactivo'}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Editar ${product.name}`}
                                title="Editar"
                                onClick={() => openEdit(product)}
                              >
                                <Pencil aria-hidden="true" className="size-4" />
                              </Button>
                              <Button
                                variant="dangerGhost"
                                size="icon"
                                aria-label={`Eliminar ${product.name}`}
                                title="Eliminar"
                                onClick={() => openDelete(product)}
                              >
                                <Trash2 aria-hidden="true" className="size-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <ul className="space-y-3 md:hidden">
                {filtered.map((product) => (
                  <li
                    key={product.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start gap-3">
                      <ProductThumb src={product.image_url} className="size-12" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{product.name}</p>
                            {product.sku ? (
                              <p className="mt-0.5 font-mono text-xs text-slate-500">
                                {product.sku}
                              </p>
                            ) : null}
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                              product.active
                                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                                : 'bg-slate-100 text-slate-600 ring-slate-200'
                            }`}
                          >
                            {product.active ? 'Activo' : 'Inactivo'}
                          </span>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <StockBadge
                            stock={product.stock}
                            minStock={product.min_stock}
                            showCount
                          />
                          <span className="text-xs text-slate-500">
                            {categoriesById.get(product.category_id) ?? 'Sin categoría'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      <div>
                        <p className="text-sm font-semibold tabular-nums text-slate-900">
                          {formatGs(product.sale_price)}
                        </p>
                        <p className="text-xs tabular-nums text-slate-500">
                          Costo {formatGs(product.cost_price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button variant="secondary" size="sm" onClick={() => openEdit(product)}>
                          <Pencil aria-hidden="true" className="size-3.5" />
                          Editar
                        </Button>
                        <Button
                          variant="dangerGhost"
                          size="icon"
                          aria-label={`Eliminar ${product.name}`}
                          onClick={() => openDelete(product)}
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : null}

      {formOpen ? (
        <ProductFormModal
          product={editing}
          categories={categories}
          storeId={store.id}
          onClose={closeForm}
          onSaved={handleSaved}
        />
      ) : null}

      {importOpen ? (
        <ImportProductsModal
          storeId={store.id}
          onClose={() => setImportOpen(false)}
          onImported={loadData}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={deleting ? `¿Eliminar "${deleting.name}"?` : '¿Eliminar producto?'}
        description="El producto dejará de aparecer en el catálogo y en el POS. Las ventas ya registradas conservan su nombre y precio."
        confirmLabel="Eliminar producto"
        loading={deleteBusy}
        onClose={() => {
          if (!deleteBusy) {
            setDeleting(null)
            setDeleteError('')
          }
        }}
        onConfirm={handleDelete}
      >
        {deleteError ? <Alert tone="error">{deleteError}</Alert> : null}
      </ConfirmDialog>
    </div>
  )
}
