import { getStockStatus, STOCK_STATUS } from '../../lib/products'

export default function StockBadge({ stock, minStock = 5, showCount = false }) {
  const status = getStockStatus(stock, minStock)
  const config = STOCK_STATUS[status]
  const label = showCount && status !== 'out' ? `${config.label} · ${stock} u.` : config.label

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${config.className}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${config.dotClassName}`} />
      {label}
    </span>
  )
}
