import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LoaderCircle, ReceiptText, ShoppingCart } from 'lucide-react'
import { useAuth } from '../../context/auth'
import { supabase } from '../../lib/supabase'
import {
  channelLabel,
  formatDateTime,
  formatGs,
  paymentLabel,
  saleCode,
} from '../../lib/format'
import { buildDateRangeFilter, getPresetRange } from '../../lib/periods'
import { summarizeSales } from '../../lib/finance'
import { clipWithOverflow } from '../../lib/pagination'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import StatCard from '../../components/ui/StatCard'
import DateRangeFilter from '../../components/admin/DateRangeFilter'
import ReceiptModal from '../../components/admin/ReceiptModal'

const HISTORY_LIMIT = 200
const LOAD_ERROR = 'No se pudieron cargar las ventas. Revisá tu conexión e intentá de nuevo.'

function saleItemsOf(sale) {
  return Array.isArray(sale?.sale_items) ? sale.sale_items : []
}

function saleUnits(sale) {
  return saleItemsOf(sale).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
}

export default function Sales() {
  const { store } = useAuth()
  const [filters, setFilters] = useState(() => getPresetRange('month'))
  const [sales, setSales] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [viewingSale, setViewingSale] = useState(null)
  const requestSeq = useRef(0)

  const range = useMemo(
    () => buildDateRangeFilter(filters.fromKey, filters.toKey),
    [filters.fromKey, filters.toKey],
  )

  const loadSales = useCallback(
    async (filter) => {
      const seq = ++requestSeq.current
      setLoading(true)
      setLoadError('')

      try {
        let query = supabase
          .from('sales')
          .select(
            'id,total,total_cost,payment_method,channel,customer_name,payment_reference,cash_received,created_at,sale_items(product_name,quantity,unit_price,unit_cost)',
          )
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
        setSales(clipped.rows)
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
    loadSales(filter)
  }, [filters.fromKey, filters.toKey, loadSales])

  function handleRetry() {
    const filter = buildDateRangeFilter(filters.fromKey, filters.toKey)
    if (!filter.error) loadSales(filter)
  }

  const summary = useMemo(() => summarizeSales(sales), [sales])
  const truncated = hasMore

  const receipt = viewingSale
    ? {
        sale: viewingSale,
        items: saleItemsOf(viewingSale).map((item) => ({
          product_name: item.product_name,
          quantity: item.quantity,
          unit_price: item.unit_price,
        })),
        store,
      }
    : null

  const summaryCards = [
    {
      label: 'Ventas',
      value: String(summary.count),
      hint: truncated ? `Últimas ${HISTORY_LIMIT} del rango` : 'Cantidad de ventas del rango',
    },
    { label: 'Facturado', value: formatGs(summary.total), hint: 'Total vendido en el rango' },
    {
      label: 'Costo de mercadería',
      value: formatGs(summary.cogs),
      hint: 'Costo de lo vendido en el rango',
    },
    {
      label: 'Ganancia bruta',
      value: formatGs(summary.grossProfit),
      valueClassName: summary.grossProfit < 0 ? 'text-red-600' : 'text-emerald-700',
      hint: 'Facturado − costo de mercadería',
    },
  ]

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Movimientos
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Ventas
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Historial de ventas del POS y de pedidos de WhatsApp. Los filtros usan las fechas de
            Asunción.
          </p>
        </div>
        <Link
          to="/admin/pos"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <ShoppingCart aria-hidden="true" className="size-4" />
          Ir al POS
        </Link>
      </header>

      <DateRangeFilter
        preset={filters.preset}
        fromKey={filters.fromKey}
        toKey={filters.toKey}
        onChange={setFilters}
        error={range.error}
      />

      {range.error ? (
        <Alert tone="info">Corregí el rango de fechas para ver las ventas.</Alert>
      ) : null}

      {!range.error && loading ? (
        <div className="flex items-center justify-center gap-3 rounded-3xl border border-slate-200 bg-white px-6 py-16 text-sm font-medium text-slate-500 shadow-sm">
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
          Cargando ventas...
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
          <div
            aria-label="Resumen de ventas"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            {summaryCards.map((card) => (
              <StatCard key={card.label} {...card} />
            ))}
          </div>

          {truncated ? (
            <Alert tone="info">
              Se muestran las últimas {HISTORY_LIMIT} ventas del rango. Los totales corresponden a
              ese listado; achicá el rango de fechas para ver más detalle.
            </Alert>
          ) : null}

          {sales.length === 0 ? (
            <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <ReceiptText aria-hidden="true" className="size-7" />
              </span>
              <h2 className="mt-4 text-lg font-semibold tracking-tight text-slate-900">
                No hay ventas en este rango
              </h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
                Probá ampliando las fechas o registrá una venta desde el punto de venta.
              </p>
              <Link
                to="/admin/pos"
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <ShoppingCart aria-hidden="true" className="size-4" />
                Registrar una venta
              </Link>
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
                          Venta
                        </th>
                        <th scope="col" className="px-5 py-3 font-semibold">
                          Cliente
                        </th>
                        <th scope="col" className="px-5 py-3 font-semibold">
                          Pago
                        </th>
                        <th scope="col" className="px-5 py-3 text-right font-semibold">
                          Ítems
                        </th>
                        <th scope="col" className="px-5 py-3 text-right font-semibold">
                          Total
                        </th>
                        <th scope="col" className="px-5 py-3 text-right font-semibold">
                          <span className="sr-only">Acciones</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sales.map((sale) => (
                        <tr key={sale.id} className="transition hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                            {formatDateTime(sale.created_at)}
                          </td>
                          <td className="px-5 py-4">
                            <p className="font-mono text-sm font-semibold text-slate-900">
                              {saleCode(sale.id)}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {channelLabel(sale.channel)}
                            </p>
                          </td>
                          <td className="px-5 py-4 text-slate-700">
                            {sale.customer_name || 'Sin cliente'}
                          </td>
                          <td className="px-5 py-4">
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                              {paymentLabel(sale.payment_method)}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right tabular-nums text-slate-600">
                            {saleUnits(sale)} u.
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums text-slate-900">
                            {formatGs(sale.total)}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <Button
                              variant="secondary"
                              size="sm"
                              aria-label={`Ver ticket ${saleCode(sale.id)}`}
                              onClick={() => setViewingSale(sale)}
                            >
                              <ReceiptText aria-hidden="true" className="size-3.5" />
                              Ver ticket
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <ul className="space-y-3 md:hidden">
                {sales.map((sale) => (
                  <li
                    key={sale.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-sm font-semibold text-slate-900">
                          {saleCode(sale.id)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatDateTime(sale.created_at)}
                        </p>
                      </div>
                      <p className="text-base font-semibold tabular-nums text-slate-900">
                        {formatGs(sale.total)}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                        {paymentLabel(sale.payment_method)}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                        {channelLabel(sale.channel)}
                      </span>
                      <span className="text-xs text-slate-500">{saleUnits(sale)} u.</span>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      <p className="min-w-0 truncate text-sm text-slate-700">
                        {sale.customer_name || 'Sin cliente'}
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Ver ticket ${saleCode(sale.id)}`}
                        onClick={() => setViewingSale(sale)}
                      >
                        <ReceiptText aria-hidden="true" className="size-3.5" />
                        Ver ticket
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : null}

      <ReceiptModal
        open={Boolean(viewingSale)}
        onClose={() => setViewingSale(null)}
        receipt={receipt}
        reopened
      />
    </div>
  )
}
