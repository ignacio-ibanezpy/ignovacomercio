export const IMPORT_COLUMNS = [
  'nombre',
  'categoria',
  'precio',
  'costo',
  'stock',
  'descripcion',
  'imagen_url',
]

export const TEMPLATE_ROWS = [
  {
    nombre: 'Remera básica negra',
    categoria: 'Indumentaria',
    precio: 85000,
    costo: 45000,
    stock: 20,
    descripcion: 'Algodón 100%, talles S al XL',
    imagen_url: '',
  },
  {
    nombre: 'Gorra clásica',
    categoria: 'Accesorios',
    precio: 50000,
    costo: 25000,
    stock: 15,
    descripcion: 'Talle único ajustable',
    imagen_url: '',
  },
]

const MAX_INT = 2147483647
const MAX_NAME_LENGTH = 120
const MAX_CATEGORY_LENGTH = 80

function normalizeHeader(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

export function getCategoryKey(name) {
  return String(name ?? '').trim().toLowerCase()
}

function buildNormalizedRecord(record) {
  const normalized = {}
  for (const [key, value] of Object.entries(record ?? {})) {
    normalized[normalizeHeader(key)] = value
  }
  return normalized
}

function fieldText(value) {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

function parseInteger(value) {
  if (value === null || value === undefined) return { empty: true }
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < 0 || value > MAX_INT) {
      return { empty: false, invalid: true }
    }
    return { empty: false, value }
  }

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed === '') return { empty: true }
    if (!/^\d+$/.test(trimmed)) return { empty: false, invalid: true }
    const parsed = Number(trimmed)
    if (!Number.isSafeInteger(parsed) || parsed > MAX_INT) {
      return { empty: false, invalid: true }
    }
    return { empty: false, value: parsed }
  }

  return { empty: false, invalid: true }
}

function isValidHttpUrl(value) {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname)
  } catch {
    return false
  }
}

function isBlankRecord(record) {
  return IMPORT_COLUMNS.every((column) => fieldText(record[column]) === '')
}

export function validateImportRows(rows) {
  const entries = []

  ;(rows ?? []).forEach((rawRow, index) => {
    const record = buildNormalizedRecord(rawRow)
    if (isBlankRecord(record)) return

    const rowNumber = Number(rawRow?.__rowNumber) || index + 2
    const nombre = fieldText(record.nombre)
    const categoria = fieldText(record.categoria)
    const descripcion = fieldText(record.descripcion)
    const imagenUrl = fieldText(record.imagen_url)
    const precio = parseInteger(record.precio)
    const costo = parseInteger(record.costo)
    const stock = parseInteger(record.stock)
    const errors = []

    if (!nombre) errors.push('Falta el nombre.')
    else if (nombre.length > MAX_NAME_LENGTH) {
      errors.push(`El nombre no puede superar los ${MAX_NAME_LENGTH} caracteres.`)
    }

    if (!categoria) errors.push('Falta la categoría.')
    else if (categoria.length > MAX_CATEGORY_LENGTH) {
      errors.push(`La categoría no puede superar los ${MAX_CATEGORY_LENGTH} caracteres.`)
    }

    if (precio.empty) errors.push('Falta el precio.')
    else if (precio.invalid) {
      errors.push('El precio debe ser un número entero mayor o igual a 0 (sin puntos ni símbolo).')
    }

    if (costo.invalid) {
      errors.push('El costo debe ser un número entero mayor o igual a 0.')
    }

    if (stock.invalid) {
      errors.push('El stock debe ser un número entero mayor o igual a 0.')
    }

    if (imagenUrl && !isValidHttpUrl(imagenUrl)) {
      errors.push('La URL de la imagen debe ser válida y empezar con http:// o https://.')
    }

    entries.push({
      rowNumber,
      raw: {
        nombre: fieldText(record.nombre),
        categoria: fieldText(record.categoria),
        precio: fieldText(record.precio),
        costo: fieldText(record.costo),
        stock: fieldText(record.stock),
        descripcion,
        imagen_url: imagenUrl,
      },
      values: {
        nombre,
        categoria,
        precio: precio.value ?? 0,
        costo: costo.empty ? 0 : costo.value,
        stock: stock.empty ? 0 : stock.value,
        descripcion,
        imagen_url: imagenUrl,
      },
      errors,
      valid: errors.length === 0,
    })
  })

  return entries
}

export async function readImportFile(arrayBuffer) {
  const XLSX = await import('xlsx')
  const workbook = XLSX.read(arrayBuffer, { type: 'array' })
  const sheetName = workbook.SheetNames?.[0]
  const sheet = sheetName ? workbook.Sheets[sheetName] : null
  if (!sheet) throw new Error('El archivo no contiene ninguna hoja de cálculo.')

  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: true })
  if (!Array.isArray(matrix) || matrix.length === 0) {
    throw new Error('El archivo está vacío.')
  }

  const headers = (matrix[0] ?? []).map(normalizeHeader)
  const records = []

  for (let index = 1; index < matrix.length; index += 1) {
    const cells = matrix[index] ?? []
    const record = { __rowNumber: index + 1 }
    headers.forEach((header, columnIndex) => {
      if (header) record[header] = cells[columnIndex] ?? ''
    })
    records.push(record)
  }

  return records
}

export function findMissingCategories(entries, existingCategories = []) {
  const existingKeys = new Set(
    existingCategories.map((category) =>
      getCategoryKey(typeof category === 'string' ? category : category?.name),
    ),
  )
  const seen = new Set()
  const missing = []

  for (const entry of entries ?? []) {
    if (!entry?.valid) continue
    const name = String(entry.values?.categoria ?? '').trim()
    const key = getCategoryKey(name)
    if (!key || existingKeys.has(key) || seen.has(key)) continue
    seen.add(key)
    missing.push(name)
  }

  return missing
}

export function buildProductInsertPayload(entry, storeId, categoryId) {
  const values = entry.values
  return {
    store_id: storeId,
    category_id: categoryId ?? null,
    name: values.nombre,
    description: values.descripcion || null,
    cost_price: values.costo,
    sale_price: values.precio,
    stock: values.stock,
    image_url: values.imagen_url || null,
    active: true,
  }
}

export function buildImportSummary(importedCount, skippedCount) {
  const imported = Number(importedCount) || 0
  const skipped = Number(skippedCount) || 0
  const importedLabel = imported === 1 ? 'producto importado' : 'productos importados'
  const skippedLabel = skipped === 1 ? 'omitido por error' : 'omitidos por error'
  return `${imported} ${importedLabel}, ${skipped} ${skippedLabel}`
}

export async function createTemplateWorkbook() {
  const XLSX = await import('xlsx')
  const worksheet = XLSX.utils.aoa_to_sheet([
    IMPORT_COLUMNS,
    ...TEMPLATE_ROWS.map((row) => IMPORT_COLUMNS.map((column) => row[column] ?? '')),
  ])
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Productos')
  return workbook
}
