export function parseNonNegativeInt(value, { min = 0 } = {}) {
  if (value === '' || value === null || value === undefined) return null
  const normalized = String(value).trim()
  if (!/^-?\d+$/.test(normalized)) return null

  const parsed = Number(normalized)
  if (!Number.isSafeInteger(parsed) || parsed < min) return null
  return parsed
}

export function isValidWhatsapp(value) {
  if (!value) return true
  return /^[0-9]{8,15}$/.test(value)
}
