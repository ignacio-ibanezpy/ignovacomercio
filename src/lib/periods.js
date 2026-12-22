export const TIME_ZONE = 'America/Asuncion'

export const DATE_PRESETS = [
  { value: 'today', label: 'Hoy' },
  { value: '7d', label: '7 días' },
  { value: 'month', label: 'Este mes' },
  { value: 'all', label: 'Todo' },
]

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const partsFormatters = new Map()

function getPartsFormatter(timeZone) {
  let formatter = partsFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    partsFormatters.set(timeZone, formatter)
  }
  return formatter
}

function partsToMap(parts) {
  const values = {}
  for (const part of parts) {
    if (part.type !== 'literal') values[part.type] = part.value
  }
  return values
}

function pad(value) {
  return String(value).padStart(2, '0')
}

export function isValidDateKey(value) {
  if (typeof value !== 'string' || !DATE_KEY_PATTERN.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export function getDateKeyInTimeZone(date = new Date(), timeZone = TIME_ZONE) {
  const value = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(value.getTime())) return ''
  const parts = partsToMap(getPartsFormatter(timeZone).formatToParts(value))
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function getMonthKey(dateKey) {
  return String(dateKey ?? '').slice(0, 7)
}

export function shiftDateKey(dateKey, days) {
  const [year, month, day] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

function getTimeZoneOffsetMs(date, timeZone) {
  const parts = partsToMap(getPartsFormatter(timeZone).formatToParts(date))
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  )
  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

export function zonedDayStartUtc(dateKey, timeZone = TIME_ZONE) {
  if (!isValidDateKey(dateKey)) throw new Error(`Fecha inválida: ${dateKey}`)

  const [year, month, day] = dateKey.split('-').map(Number)
  const localMidnightAsUtc = Date.UTC(year, month - 1, day)
  const offset = getTimeZoneOffsetMs(new Date(localMidnightAsUtc), timeZone)
  let instant = localMidnightAsUtc - offset

  const refinedOffset = getTimeZoneOffsetMs(new Date(instant), timeZone)
  if (refinedOffset !== offset) instant = localMidnightAsUtc - refinedOffset

  return new Date(instant)
}

export function getPresetRange(preset, now = new Date(), timeZone = TIME_ZONE) {
  const today = getDateKeyInTimeZone(now, timeZone)

  if (preset === 'today') return { preset: 'today', fromKey: today, toKey: today }
  if (preset === '7d') {
    return { preset: '7d', fromKey: shiftDateKey(today, -6), toKey: today }
  }
  if (preset === 'month') {
    return { preset: 'month', fromKey: `${getMonthKey(today)}-01`, toKey: today }
  }
  return { preset: 'all', fromKey: '', toKey: '' }
}

export function buildDateRangeFilter(fromKey = '', toKey = '', timeZone = TIME_ZONE) {
  const from = String(fromKey ?? '').trim()
  const to = String(toKey ?? '').trim()

  if (from && !isValidDateKey(from)) return { error: 'La fecha "Desde" no es válida.' }
  if (to && !isValidDateKey(to)) return { error: 'La fecha "Hasta" no es válida.' }
  if (from && to && from > to) {
    return { error: 'La fecha "Desde" no puede ser posterior a "Hasta".' }
  }

  let lt = null
  if (to) {
    const nextDay = shiftDateKey(to, 1)
    if (!isValidDateKey(nextDay)) return { error: 'La fecha "Hasta" no es válida.' }
    lt = zonedDayStartUtc(nextDay, timeZone).toISOString()
  }

  return {
    error: '',
    fromKey: from,
    toKey: to,
    gte: from ? zonedDayStartUtc(from, timeZone).toISOString() : null,
    lt,
  }
}

function getNextMonthStartKey(monthKey) {
  const [year, month] = monthKey.split('-').map(Number)
  return month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`
}

export function getMonthBounds(now = new Date(), timeZone = TIME_ZONE) {
  const todayKey = getDateKeyInTimeZone(now, timeZone)
  const monthKey = getMonthKey(todayKey)
  return {
    todayKey,
    monthKey,
    startIso: zonedDayStartUtc(`${monthKey}-01`, timeZone).toISOString(),
    endIso: zonedDayStartUtc(getNextMonthStartKey(monthKey), timeZone).toISOString(),
  }
}
