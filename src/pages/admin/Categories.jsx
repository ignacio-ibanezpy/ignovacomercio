import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoaderCircle, Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/auth'
import { supabase } from '../../lib/supabase'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import CategoryFormModal from '../../components/admin/CategoryFormModal'

export default function Categories() {
  const { store } = useAuth()

  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)

  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const loadData = useCallback(async () => {
    const [categoriesResult, productsResult] = await Promise.all([
      supabase.from('categories').select('*').eq('store_id', store.id).order('name', { ascending: true }),
      supabase.from('products').select('id, category_id').eq('store_id', store.id),
    ])

    if (categoriesResult.error || productsResult.error) {
      setLoadError('No se pudieron cargar las categorías. Revisá tu conexión e intentá de nuevo.')
      setLoading(false)
      return
    }

    setCategories(categoriesResult.data ?? [])
    setProducts(productsResult.data ?? [])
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

  const counts = useMemo(() => {
    const map = new Map()
    for (const product of products) {
      if (!product.category_id) continue
      map.set(product.category_id, (map.get(product.category_id) ?? 0) + 1)
    }
    return map
  }, [products])

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  function openEdit(category) {
    setEditing(category)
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

  function openDelete(category) {
    setDeleting(category)
    setDeleteError('')
  }

  async function handleDelete() {
    if (!deleting || deleteBusy) return
    setDeleteBusy(true)
    setDeleteError('')

    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', deleting.id)
      .eq('store_id', store.id)

    setDeleteBusy(false)
    if (error) {
      setDeleteError('No se pudo eliminar la categoría. Revisá tu conexión e intentá de nuevo.')
      return
    }

    setDeleting(null)
    await loadData()
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Organización
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Categorías
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Agrupá tus productos para encontrarlos más rápido en el punto de venta y en el catálogo.
          </p>
        </div>
        <Button onClick={openCreate} size="lg" className="shrink-0">
          <Plus aria-hidden="true" className="size-4" />
          Nueva categoría
        </Button>
      </header>

      {loadError ? (
        <div className="space-y-3">
          <Alert tone="error">{loadError}</Alert>
          <Button variant="secondary" size="sm" onClick={handleRetry}>
            Reintentar
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center justify-center gap-3 rounded-3xl border border-slate-200 bg-white px-6 py-16 text-sm font-medium text-slate-500 shadow-sm">
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
          Cargando categorías...
        </div>
      ) : null}

      {!loading && !loadError && categories.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Tags aria-hidden="true" className="size-7" />
          </span>
          <h2 className="mt-4 text-lg font-semibold tracking-tight text-slate-900">
            Agrupá tus productos
          </h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
            Creá categorías como Ropa, Bebidas o Accesorios para filtrar más rápido en el POS y
            ordenar tu catálogo.
          </p>
          <Button onClick={openCreate} className="mt-6">
            <Plus aria-hidden="true" className="size-4" />
            Crear primera categoría
          </Button>
        </div>
      ) : null}

      {!loading && !loadError && categories.length > 0 ? (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {categories.map((category) => {
              const count = counts.get(category.id) ?? 0
              return (
                <li
                  key={category.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                      <Tags aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{category.name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {count} {count === 1 ? 'producto' : 'productos'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${category.name}`}
                      title="Editar"
                      onClick={() => openEdit(category)}
                    >
                      <Pencil aria-hidden="true" className="size-4" />
                    </Button>
                    <Button
                      variant="dangerGhost"
                      size="icon"
                      aria-label={`Eliminar ${category.name}`}
                      title="Eliminar"
                      onClick={() => openDelete(category)}
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="text-xs leading-5 text-slate-500">
            Al eliminar una categoría, sus productos quedan sin categoría. No se elimina ningún
            producto.
          </p>
        </>
      ) : null}

      {formOpen ? (
        <CategoryFormModal
          category={editing}
          categories={categories}
          storeId={store.id}
          onClose={closeForm}
          onSaved={handleSaved}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={deleting ? `¿Eliminar la categoría "${deleting.name}"?` : '¿Eliminar categoría?'}
        description="Los productos que usan esta categoría van a quedar sin categoría. No se elimina ningún producto."
        confirmLabel="Eliminar categoría"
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
