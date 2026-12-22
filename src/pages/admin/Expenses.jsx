import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle, Plus, Trash2, Wallet } from 'lucide-react'
import { useAuth } from '../../context/auth'
import { supabase } from '../../lib/supabase'
import { formatDateTime, formatGs } from '../../lib/format'
import { buildDateRangeFilter, getPresetRange } from '../../lib/periods'
import { summarizeExpenses } from '../../lib/finance'
import { clipWithOverflow } from '../../lib/pagination'
import { parseNonNegativeInt } from '../../lib/validation'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Field from '../../components/ui/Field'
import StatCard from '../../components/ui/StatCard'
import { inputClass } from '../../components/ui/formStyles'
import DateRangeFilter from '../../components/admin/DateRangeFilter'

const HISTORY_LIMIT = 200
const MAX_INT = 2147483647
const LOAD_ERROR = 'No se pudieron cargar los egresos. Revisá tu conexión e intentá de nuevo.'
const CATEGORY_SUGGESTIONS = [
  'General',
  'Servicios',
  'Alquiler',
  'Sueldos',
  'Impuestos',
  'Marketing',
  'Logística',
  'Otros',
]

export default function Expenses() {
  const { store } = useAuth()
  const [filters, setFilters] = useState(() => getPresetRange('month'))
  const [expenses, setExpenses] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [formSuccess, setFormSuccess] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const requestSeq = useRef(0)

  const range = useMemo(
    () => buildDateRangeFilter(filters.fromKey, filters.toKey),
    [filters.fromKey, filters.toKey],
  )

  const loadExpenses = useCallback(
    async (filter) => {
      const seq = ++requestSeq.current
      setLoading(true)
      setLoadError('')

      try {
        let query = supabase
          .from('expenses')
          .select('id,description,amount,category,created_at')
          .eq('store_id', store.id)

        if (filter.gte) query = query.gte('created_at', filter.gte)
        if (filter.lt) query = query.lt('created_at', filter.lt)

        const { data, error } = await query
          .order('created_at', { ascending: false })
          .limit(HISTORY_LIMIT + 1)

        if (seq !== requestSeq.current) return
        if (error) {
          setLoadError(LOAD_ERROR)
          return
        }
        const clipped = clipWithOverflow(data, HISTORY_LIMIT)
        setExpenses(clipped.rows)
        setHasMore(clipped.hasMore)
      } catch {
        if (seq === requestSeq.current) setLoadError(LOAD_ERROR)
      } finally {
        if (seq === requestSeq.current) setLoading(false)
      }
    },
    [store.id],
  )

  useEffect(() => {
    const filter = buildDateRangeFilter(filters.fromKey, filters.toKey)
    if (filter.error) {
      requestSeq.current += 1
      return
    }
    loadExpenses(filter)
  }, [filters.fromKey, filters.toKey, loadExpenses])

  function handleRetry() {
    const filter = buildDateRangeFilter(filters.fromKey, filters.toKey)
    if (!filter.error) loadExpenses(filter)
  }

  const summary = useMemo(() => summarizeExpenses(expenses), [expenses])
  const truncated = hasMore

  function updateField(field, value) {
    if (field === 'description') setDescription(value)
    if (field === 'amount') setAmount(value)
    if (field === 'category') setCategory(value)
    setErrors((previous) => (previous[field] ? { ...previous, [field]: undefined } : previous))
    setFormSuccess('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving) return

    setFormError('')
    setFormSuccess('')
    const nextErrors = {}
    const cleanDescription = description.trim()
    const cleanCategory = category.trim() || 'General'

    if (!cleanDescription) {
      nextErrors.description = 'Ingresá una descripción para el egreso.'
    } else if (cleanDescription.length > 200) {
      nextErrors.description = 'Usá 200 caracteres como máximo.'
    }

    const parsedAmount = parseNonNegativeInt(amount, { min: 1 })
    if (parsedAmount === null || parsedAmount > MAX_INT) {
      nextErrors.amount = 'Ingresá un monto entero en guaraníes, mayor a cero.'
    }

    if (cleanCategory.length > 60) {
      nextErrors.category = 'Usá 60 caracteres como máximo.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setErrors({})
    setSaving(true)

    try {
      const { error } = await supabase
        .from('expenses')
        .insert({
          store_id: store.id,
          description: cleanDescription,
          amount: parsedAmount,
          category: cleanCategory,
        })
        .select('id')
        .single()

      if (error) {
        if (error.code === '23514') {
          setFormError('Revisá los datos: el monto debe ser mayor a cero y la categoría no puede estar vacía.')
        } else if (error.code === '42501') {
          setFormError('No tenés permiso para registrar egresos en esta tienda.')
        } else {
          setFormError('No se pudo registrar el egreso. Revisá tu conexión e intentá de nuevo.')
        }
        return
      }

      setDescription('')
      setAmount('')
      setFormSuccess('Egreso registrado correctamente.')

      const filter = buildDateRangeFilter(filters.fromKey, filters.toKey)
      const nowIso = new Date().toISOString()
      const withinCurrentRange =
        !filter.error &&
        (!filter.gte || filter.gte <= nowIso) &&
        (!filter.lt || nowIso < filter.lt)

      if (withinCurrentRange) {
        await loadExpenses(filter)
      } else {
        setFilters(getPresetRange('today'))
      }
    } catch {
      setFormError('No se pudo registrar el egreso. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  function openDelete(expense) {
    setDeleting(expense)
    setDeleteError('')
  }

  async function handleDelete() {
    if (!deleting || deleteBusy) return
    setDeleteBusy(true)
    setDeleteError('')

    try {
      const { data, error } = await supabase
        .from('expenses')
        .delete()
        .eq('id', deleting.id)
        .eq('store_id', store.id)
        .select('id')

      if (error) throw error
      if (!data || data.length === 0) {
        setDeleteError('El egreso ya no existe o no tenés permiso para eliminarlo.')
        return
      }

      setDeleting(null)
      const filter = buildDateRangeFilter(filters.fromKey, filters.toKey)
      if (!filter.error) await loadExpenses(filter)
    } catch {
      setDeleteError('No se pudo eliminar el egreso. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setDeleteBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Gastos operativos
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Egresos
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Registrá alquiler, servicios, sueldos y otros gastos del negocio. El costo de la
            mercadería se calcula desde las ventas, no se carga acá.
          </p>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="order-2 space-y-4 xl:order-1">
          <DateRangeFilter
            preset={filters.preset}
            fromKey={filters.fromKey}
            toKey={filters.toKey}
            onChange={setFilters}
            error={range.error}
          />

          {range.error ? (
            <Alert tone="info">Corregí el rango de fechas para ver los egresos.</Alert>
          ) : null}

          {!range.error && loading ? (
            <div className="flex items-center justify-center gap-3 rounded-3xl border border-slate-200 bg-white px-6 py-16 text-sm font-medium text-slate-500 shadow-sm">
              <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
              Cargando egresos...
            </div>
          ) : null}

          {!range.error && !loading && loadError ? (
            <div className="space-y-3">
              <Alert tone="error">{loadError}</Alert>
              <Button variant="secondary" size="sm" onClick={handleRetry}>
                Reintentar
              </Button>
            </div>
          ) : null}

          {!range.error && !loading && !loadError ? (
            <>
              <div aria-label="Resumen de egresos" className="grid gap-4 sm:grid-cols-2">
                <StatCard
                  label="Total de egresos"
                  value={formatGs(summary.total)}
                  hint={
                    truncated
                      ? `Últimos ${HISTORY_LIMIT} registros del rango`
                      : 'Suma de los egresos del rango'
                  }
                  icon={Wallet}
                  tone="red"
                />
                <StatCard
                  label="Registros"
                  value={String(summary.count)}
                  hint="Cantidad de egresos del rango"
                  icon={Plus}
                  tone="slate"
                />
              </div>

              {truncated ? (
                <Alert tone="info">
                  Se muestran los últimos {HISTORY_LIMIT} egresos del rango. Los totales
                  corresponden a ese listado; achicá el rango de fechas para ver más detalle.
                </Alert>
              ) : null}

              {expenses.length === 0 ? (
                <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                    <Wallet aria-hidden="true" className="size-7" />
                  </span>
                  <h2 className="mt-4 text-lg font-semibold tracking-tight text-slate-900">
                    No hay egresos en este rango
                  </h2>
                  <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
                    Registrá uno con el formulario o ampliá las fechas para ver movimientos
                    anteriores.
                  </p>
                </div>
              ) : (
                <>
                  <div className="hidden overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm md:block">
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                          <tr>
                            <th scope="col" className="px-5 py-3 font-semibold">
                              Fecha
                            </th>
                            <th scope="col" className="px-5 py-3 font-semibold">
                              Descripción
                            </th>
                            <th scope="col" className="px-5 py-3 font-semibold">
                              Categoría
                            </th>
                            <th scope="col" className="px-5 py-3 text-right font-semibold">
                              Monto
                            </th>
                            <th scope="col" className="px-5 py-3 text-right font-semibold">
                              <span className="sr-only">Acciones</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {expenses.map((expense) => (
                            <tr key={expense.id} className="transition hover:bg-slate-50/70">
                              <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                                {formatDateTime(expense.created_at)}
                              </td>
                              <td className="px-5 py-4 font-medium text-slate-900">
                                {expense.description}
                              </td>
                              <td className="px-5 py-4">
                                <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                                  {expense.category}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums text-red-700">
                                {formatGs(expense.amount)}
                              </td>
                              <td className="px-5 py-4 text-right">
                                <Button
                                  variant="dangerGhost"
                                  size="icon"
                                  aria-label={`Eliminar egreso ${expense.description}`}
                                  title="Eliminar"
                                  onClick={() => openDelete(expense)}
                                >
                                  <Trash2 aria-hidden="true" className="size-4" />
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <ul className="space-y-3 md:hidden">
                    {expenses.map((expense) => (
                      <li
                        key={expense.id}
                        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{expense.description}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {formatDateTime(expense.created_at)}
                            </p>
                          </div>
                          <p className="shrink-0 font-semibold tabular-nums text-red-700">
                            {formatGs(expense.amount)}
                          </p>
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                            {expense.category}
                          </span>
                          <Button
                            variant="dangerGhost"
                            size="sm"
                            aria-label={`Eliminar egreso ${expense.description}`}
                            onClick={() => openDelete(expense)}
                          >
                            <Trash2 aria-hidden="true" className="size-3.5" />
                            Eliminar
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          ) : null}
        </div>

        <div className="order-1 xl:order-2 xl:sticky xl:top-24 xl:self-start">
          <section
            aria-label="Registrar egreso"
            className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-700"
              >
                <Wallet className="size-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold tracking-tight text-slate-900">
                  Registrar egreso
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Se guarda con la fecha y hora actual.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              {formError ? <Alert tone="error">{formError}</Alert> : null}
              {formSuccess ? <Alert tone="success">{formSuccess}</Alert> : null}

              <Field
                label="Descripción"
                htmlFor="expense-description"
                error={errors.description}
                required
              >
                <input
                  id="expense-description"
                  type="text"
                  value={description}
                  onChange={(event) => updateField('description', event.target.value)}
                  placeholder="Ej: Alquiler de diciembre"
                  maxLength={200}
                  className={inputClass}
                  disabled={saving}
                />
              </Field>

              <Field label="Monto (Gs.)" htmlFor="expense-amount" error={errors.amount} required>
                <input
                  id="expense-amount"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max={MAX_INT}
                  step="1"
                  value={amount}
                  onChange={(event) => updateField('amount', event.target.value)}
                  placeholder="500000"
                  className={inputClass}
                  disabled={saving}
                />
              </Field>

              <Field
                label="Categoría"
                htmlFor="expense-category"
                error={errors.category}
                hint="Elegí una sugerencia o escribí la tuya."
              >
                <input
                  id="expense-category"
                  type="text"
                  list="expense-category-options"
                  value={category}
                  onChange={(event) => updateField('category', event.target.value)}
                  placeholder="General"
                  maxLength={60}
                  className={inputClass}
                  disabled={saving}
                />
                <datalist id="expense-category-options">
                  {CATEGORY_SUGGESTIONS.map((option) => (
                    <option key={option} value={option} />
                  ))}
                </datalist>
              </Field>

              <Button type="submit" size="lg" loading={saving} className="w-full">
                {saving ? 'Registrando...' : 'Registrar egreso'}
              </Button>
            </form>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        title={deleting ? `¿Eliminar "${deleting.description}"?` : '¿Eliminar egreso?'}
        description="El egreso se quita del historial y deja de restar en la ganancia neta."
        confirmLabel="Eliminar egreso"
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
