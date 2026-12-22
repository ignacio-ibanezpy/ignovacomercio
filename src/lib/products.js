export const STOCK_STATUS = {
  out: {
    label: 'Agotado',
    className: 'bg-red-50 text-red-700 ring-red-200',
    dotClassName: 'bg-red-500',
  },
  low: {
    label: 'Stock bajo',
    className: 'bg-amber-50 text-amber-800 ring-amber-200',
    dotClassName: 'bg-amber-500',
  },
  ok: {
    label: 'Disponible',
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dotClassName: 'bg-emerald-500',
  },
}

export function getStockStatus(stock, minStock) {
  const current = Number(stock) || 0
  const threshold = Math.max(0, Number(minStock) || 0)
  if (current <= 0) return 'out'
  if (current <= threshold) return 'low'
  return 'ok'
}
