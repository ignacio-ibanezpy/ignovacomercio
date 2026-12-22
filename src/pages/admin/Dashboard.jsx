import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CircleCheck,
  Clock,
  Package,
  PiggyBank,
  ReceiptText,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { useAuth } from '../../context/auth'
import { supabase } from '../../lib/supabase'
import {
  channelLabel,
  formatDateTime,
  formatGs,
  paymentLabel,
  saleCode,
} from '../../lib/format'
import {
  getDateKeyInTimeZone,
  getMonthBounds,
  getMonthKey,
} from '../../lib/periods'
import {
  getLowStockProducts,
  mergeRecentMovements,
  summarizeFinance,
} from '../../lib/finance'
import { fetchAllPages } from '../../lib/pagination'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import StatCard from '../../components/ui/StatCard'
import StockBadge from '../../components/ui/StockBadge'

const LOAD_ERROR =
  'No se pudieron cargar los indicadores. Revisá tu conexión e intentá de nuevo.'
const LOW_STOCK_VISIBLE = 8
const RECENT_MOVEMENTS_LIMIT = 6

function monthLabelFor(date) {
  if (!date) return ''
  const monthKey = getMonthKey(getDateKeyInTimeZone(date))
  const label = new Intl.DateTimeFormat('es-PY', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${monthKey}-01T00:00:00.000Z`))
  return label.charAt(0).toUpperCase() + label.slice(1)
}

function DashboardSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Cargando indicadores...</span>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div className="h-3 w-24 rounded bg-slate-100" />
            <div className="mt-4 h-7 w-36 rounded bg-slate-100" />
            <div className="mt-5 h-3 w-28 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" aria-hidden="true">
        <div className="h-80 animate-pulse rounded-3xl border border-slate-200 bg-white" />
        <div className="h-80 animate-pulse rounded-3xl border border-slate-200 bg-white" />
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { store } = useAuth()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [loadedAt, setLoadedAt] = useState(null)
  const [partialData, setPartialData] = useState(false)

  const [sales, setSales] = useState([])
  const [expenses, setExpenses] = useState([])
  const [recentSales, setRecentSales] = useState([])
  const [recentExpenses, setRecentExpenses] = useState([])
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])

  const loadDashboard = useCallback(async () => {
    const now = new Date()
    const bounds = getMonthBounds(now)

    const monthSalesPage = (from, to) =>
      supabase
        .from('sales')
        .select('id,total,total_cost,created_at')
        .eq('store_id', store.id)
        .eq('status', 'completed')
        .gte('created_at', bounds.startIso)
        .lt('created_at', bounds.endIso)
        .order('created_at', { ascending: false })
        .range(from, to)

    const monthExpensesPage = (from, to) =>
      supabase
        .from('expenses')
        .select('id,amount,created_at')
        .eq('store_id', store.id)
        .gte('created_at', bounds.startIso)
        .lt('created_at', bounds.endIso)
        .order('created_at', { ascending: false })
        .range(from, to)

    const productsPage = (from, to) =>
      supabase
        .from('products')
        .select('id,name,stock,min_stock,active,category_id')
        .eq('store_id', store.id)
        .eq('active', true)
        .order('stock', { ascending: true })
        .range(from, to)

    const categoriesPage = (from, to) =>
      supabase
        .from('categories')
        .select('id,name')
        .eq('store_id', store.id)
        .order('name', { ascending: true })
        .range(from, to)

    try {
      const [
        salesResult,
        expensesResult,
        recentSalesResult,
        recentExpensesResult,
        productsResult,
        categoriesResult,
      ] = await Promise.all([
        fetchAllPages(monthSalesPage),
        fetchAllPages(monthExpensesPage),
        supabase
          .from('sales')
          .select('id,total,payment_method,channel,customer_name,created_at')
          .eq('store_id', store.id)
          .eq('status', 'completed')
          .order('created_at', { ascending: false })
          .limit(RECENT_MOVEMENTS_LIMIT),
        supabase
          .from('expenses')
          .select('id,description,amount,category,created_at')
          .eq('store_id', store.id)
          .order('created_at', { ascending: false })
          .limit(RECENT_MOVEMENTS_LIMIT),
        fetchAllPages(productsPage),
        fetchAllPages(categoriesPage),
      ])

      if (
        salesResult.error ||
        expensesResult.error ||
        recentSalesResult.error ||
        recentExpensesResult.error ||
        productsResult.error ||
        categoriesResult.error
      ) {
        setLoadError(LOAD_ERROR)
        return false
      }

      setSales(salesResult.data ?? [])
      setExpenses(expensesResult.data ?? [])
      setRecentSales(recentSalesResult.data ?? [])
      setRecentExpenses(recentExpensesResult.data ?? [])
      setProducts(productsResult.data ?? [])
      setCategories(categoriesResult.data ?? [])
      setPartialData(
        Boolean(
          salesResult.truncated ||
            expensesResult.truncated ||
            productsResult.truncated ||
            categoriesResult.truncated,
        ),
      )
      setLoadedAt(now)
      setLoadError('')
      return true
    } catch {
      setLoadError(LOAD_ERROR)
      return false
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [store.id])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  async function handleRefresh() {
    if (refreshing) return
    setRefreshing(true)
    await loadDashboard()
  }

  const summary = useMemo(
    () => summarizeFinance(sales, expenses, loadedAt ?? new Date(0)),
    [sales, expenses, loadedAt],
  )

  const movements = useMemo(
    () => mergeRecentMovements(recentSales, recentExpenses, RECENT_MOVEMENTS_LIMIT),
    [recentSales, recentExpenses],
  )

  const lowStock = useMemo(() => getLowStockProducts(products), [products])

  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  )

  const monthLabel = useMemo(() => monthLabelFor(loadedAt), [loadedAt])
  const { day, month } = summary
  const visibleLowStock = lowStock.slice(0, LOW_STOCK_VISIBLE)

  const kpis = [
    {
      label: 'Ventas totales',
      value: formatGs(month.salesTotal),
      secondary: `Hoy: ${formatGs(day.salesTotal)} · ${day.salesCount} ${day.salesCount === 1 ? 'venta' : 'ventas'}`,
      icon: TrendingUp,
      tone: 'emerald',
    },
    {
      label: 'Costo de mercadería',
      value: formatGs(month.cogs),
      secondary: `Hoy: ${formatGs(day.cogs)}`,
      icon: Package,
      tone: 'amber',
    },
    {
      label: 'Egresos',
      value: formatGs(month.expenses),
      secondary: `Hoy: ${formatGs(day.expenses)} · solo gastos operativos`,
      icon: Wallet,
      tone: 'red',
    },
    {
      label: 'Ganancia Neta Real',
      value: formatGs(month.netProfit),
      valueClassName: month.netProfit < 0 ? 'text-red-600' : 'text-emerald-700',
      secondary: `Hoy: ${formatGs(day.netProfit)}`,
      hint: 'Ventas − costo de mercadería − egresos.',
      icon: PiggyBank,
      tone: 'sky',
    },
  ]

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Resumen
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Dashboard
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {monthLabel
              ? `Ventas, costos y egresos de ${monthLabel}, con el día de hoy en horario de Asunción.`
              : 'Ventas, costos y egresos del mes, con el día de hoy en horario de Asunción.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={handleRefresh}
            disabled={refreshing || loading}
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
            />
            {refreshing ? 'Actualizando...' : 'Actualizar'}
          </Button>
          <Link
            to="/admin/pos"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Abrir POS
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </header>

      {loading ? <DashboardSkeleton /> : null}

      {!loading && loadError && !loadedAt ? (
        <div className="space-y-3">
          <Alert tone="error">{loadError}</Alert>
          <Button variant="secondary" size="sm" onClick={handleRefresh}>
            Reintentar
          </Button>
        </div>
      ) : null}

      {!loading && loadError && loadedAt ? (
        <div className="space-y-3">
          <Alert tone="error">{loadError} Se muestran los últimos datos cargados.</Alert>
          <Button variant="secondary" size="sm" onClick={handleRefresh}>
            Reintentar
          </Button>
        </div>
      ) : null}

      {!loading && loadedAt && partialData ? (
        <Alert tone="info">
          Se alcanzó el límite de lecturas del dashboard; los indicadores pueden estar
          incompletos.
        </Alert>
      ) : null}

      {!loading && loadedAt ? (
        <>
          <section aria-label="Indicadores del mes y de hoy">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-700">{monthLabel}</h2>
              <p className="text-xs text-slate-500">Cada tarjeta muestra el mes y, debajo, hoy.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {kpis.map((kpi) => (
                <StatCard key={kpi.label} {...kpi} />
              ))}
            </div>
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-slate-900">
                    Últimos movimientos
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Ventas y egresos más recientes.
                  </p>
                </div>
                <Clock aria-hidden="true" className="size-5 shrink-0 text-slate-400" />
              </div>

              {movements.length === 0 ? (
                <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                    <ReceiptText aria-hidden="true" className="size-5" />
                  </span>
                  <p className="mt-3 text-sm font-semibold text-slate-800">
                    Todavía no hay movimientos
                  </p>
                  <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">
                    Cuando registres una venta o un egreso, va a aparecer acá.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Link
                      to="/admin/pos"
                      className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      Abrir POS
                    </Link>
                    <Link
                      to="/admin/egresos"
                      className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      Registrar egreso
                    </Link>
                  </div>
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {movements.map((movement) => {
                    const isSale = movement.type === 'sale'
                    const record = movement.record
                    const title = isSale
                      ? `Venta ${saleCode(record.id)}${record.customer_name ? ` · ${record.customer_name}` : ''}`
                      : record.description
                    const subtitle = isSale
                      ? `${paymentLabel(record.payment_method)} · ${channelLabel(record.channel)} · ${formatDateTime(record.created_at)}`
                      : `${record.category} · ${formatDateTime(record.created_at)}`

                    return (
                      <li
                        key={`${movement.type}-${movement.id}`}
                        className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <span
                          aria-hidden="true"
                          className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
                            isSale
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {isSale ? (
                            <ReceiptText className="size-4" />
                          ) : (
                            <Wallet className="size-4" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-500">{subtitle}</p>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-semibold tabular-nums ${
                            isSale ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {isSale ? '+' : '−'}
                          {formatGs(isSale ? record.total : record.amount)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}

              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-sm font-semibold">
                <Link
                  to="/admin/ventas"
                  className="text-slate-900 underline-offset-4 hover:underline"
                >
                  Ver historial de ventas
                </Link>
                <Link
                  to="/admin/egresos"
                  className="text-slate-900 underline-offset-4 hover:underline"
                >
                  Ver egresos
                </Link>
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-slate-900">
                    Alertas de stock bajo
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Productos activos en su mínimo o agotados.
                  </p>
                </div>
                {lowStock.length > 0 ? (
                  <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                    {lowStock.length}
                  </span>
                ) : (
                  <CircleCheck
                    aria-hidden="true"
                    className="size-5 shrink-0 text-emerald-600"
                  />
                )}
              </div>

              {lowStock.length === 0 ? (
                <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/40 px-4 py-10 text-center">
                  <CircleCheck aria-hidden="true" className="size-7 text-emerald-600" />
                  <p className="mt-3 text-sm font-semibold text-slate-800">
                    Todo el stock está en orden
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Ningún producto activo llegó a su stock mínimo.
                  </p>
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {visibleLowStock.map((product) => (
                    <li
                      key={product.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {product.name}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {categoriesById.get(product.category_id) ?? 'Sin categoría'} · mínimo{' '}
                          {Number(product.min_stock) || 0} u.
                        </p>
                      </div>
                      <StockBadge
                        stock={product.stock}
                        minStock={product.min_stock}
                        showCount
                      />
                    </li>
                  ))}
                </ul>
              )}

              {lowStock.length > visibleLowStock.length ? (
                <p className="mt-4 text-xs text-slate-500">
                  Y {lowStock.length - visibleLowStock.length}{' '}
                  {lowStock.length - visibleLowStock.length === 1
                    ? 'producto más'
                    : 'productos más'}{' '}
                  con stock bajo.
                </p>
              ) : null}

              <div className="mt-5 border-t border-slate-100 pt-4">
                <Link
                  to="/admin/productos"
                  className="text-sm font-semibold text-slate-900 underline-offset-4 hover:underline"
                >
                  Gestionar productos
                </Link>
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  )
}
