import { TIME_ZONE, getDateKeyInTimeZone, getMonthKey } from './periods.js'

function emptyTotals() {
  return {
    salesTotal: 0,
    cogs: 0,
    expenses: 0,
    netProfit: 0,
    salesCount: 0,
  }
}

export function summarizeFinance(sales = [], expenses = [], now = new Date(), timeZone = TIME_ZONE) {
  const todayKey = getDateKeyInTimeZone(now, timeZone)
  const monthKey = getMonthKey(todayKey)
  const day = emptyTotals()
  const month = emptyTotals()

  for (const sale of sales) {
    if (sale.status === 'voided') continue
    const key = getDateKeyInTimeZone(new Date(sale.created_at), timeZone)
    if (getMonthKey(key) !== monthKey) continue

    const total = Number(sale.total) || 0
    const cost = Number(sale.total_cost) || 0

    month.salesTotal += total
    month.cogs += cost
    month.salesCount += 1

    if (key === todayKey) {
      day.salesTotal += total
      day.cogs += cost
      day.salesCount += 1
    }
  }

  for (const expense of expenses) {
    const key = getDateKeyInTimeZone(new Date(expense.created_at), timeZone)
    if (getMonthKey(key) !== monthKey) continue

    const amount = Number(expense.amount) || 0
    month.expenses += amount
    if (key === todayKey) day.expenses += amount
  }

  day.netProfit = day.salesTotal - day.cogs - day.expenses
  month.netProfit = month.salesTotal - month.cogs - month.expenses

  return { day, month }
}

export function summarizeSales(sales = []) {
  let total = 0
  let cogs = 0

  let count = 0
  for (const sale of sales) {
    if (sale.status === 'voided') continue
    total += Number(sale.total) || 0
    cogs += Number(sale.total_cost) || 0
    count += 1
  }

  return { total, cogs, grossProfit: total - cogs, count }
}

export function summarizeExpenses(expenses = []) {
  let total = 0
  for (const expense of expenses) total += Number(expense.amount) || 0
  return { total, count: expenses.length }
}

export function mergeRecentMovements(sales = [], expenses = [], limit = 6) {
  const movements = [
    ...sales
      .filter((sale) => sale.status !== 'voided')
      .map((sale) => ({
        type: 'sale',
        id: sale.id,
        created_at: sale.created_at,
        record: sale,
      })),
    ...expenses.map((expense) => ({
      type: 'expense',
      id: expense.id,
      created_at: expense.created_at,
      record: expense,
    })),
  ]

  movements.sort(
    (a, b) => (new Date(b.created_at).getTime() || 0) - (new Date(a.created_at).getTime() || 0),
  )

  return movements.slice(0, limit)
}

export function getLowStockProducts(products = []) {
  return products
    .filter(
      (product) =>
        product.active !== false && Number(product.stock) <= Number(product.min_stock ?? 0),
    )
    .sort((a, b) => {
      const aOut = Number(a.stock) <= 0 ? 0 : 1
      const bOut = Number(b.stock) <= 0 ? 0 : 1
      if (aOut !== bOut) return aOut - bOut
      const stockDiff = Number(a.stock || 0) - Number(b.stock || 0)
      if (stockDiff !== 0) return stockDiff
      return String(a.name ?? '').localeCompare(String(b.name ?? ''), 'es')
    })
}
