import { useMemo, useState } from 'react'
import { Download, LoaderCircle, Upload } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import {
  IMPORT_COLUMNS,
  buildImportSummary,
  buildProductInsertPayload,
  createTemplateWorkbook,
  findMissingCategories,
  getCategoryKey,
  readImportFile,
  validateImportRows,
} from '../../lib/importProducts'
import Alert from '../ui/Alert'
import Button from '../ui/Button'
import Modal from '../ui/Modal'
import { inputClass } from '../ui/formStyles'

const COLUMN_HELP = [
  ['nombre', 'Obligatoria', 'Texto, máx. 120 caracteres. Ej: Remera básica negra'],
  ['categoria', 'Obligatoria', 'Si no existe en la tienda, se crea automáticamente.'],
  ['precio', 'Obligatoria', 'Entero en Gs., sin puntos ni símbolo, mayor o igual a 0.'],
  ['costo', 'Opcional', 'Entero en Gs. mayor o igual a 0. Si está vacío, se asume 0.'],
  ['stock', 'Opcional', 'Entero mayor o igual a 0. Si está vacío, se asume 0.'],
  ['descripcion', 'Opcional', 'Texto libre.'],
  ['imagen_url', 'Opcional', 'URL válida que empiece con http:// o https://.'],
]

export default function ImportProductsModal({ storeId, onClose, onImported }) {
  const [entries, setEntries] = useState([])
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState('')

  const validEntries = useMemo(() => entries.filter((entry) => entry.valid), [entries])
  const invalidCount = entries.length - validEntries.length
  const busy = reading || importing

  async function handleDownloadTemplate() {
    setError('')
    try {
      const XLSX = await import('xlsx')
      const workbook = await createTemplateWorkbook()
      XLSX.writeFile(workbook, 'plantilla_productos.xlsx')
    } catch {
      setError('No se pudo generar la plantilla. Intentá de nuevo desde un navegador actualizado.')
    }
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setError('')
    setSummary('')
    setEntries([])
    setFileName(file.name)

    const extension = String(file.name).split('.').pop()?.toLowerCase()
    if (extension !== 'xlsx' && extension !== 'csv') {
      setError('Formato no admitido. Subí un archivo .xlsx o .csv.')
      return
    }

    setReading(true)
    try {
      const buffer = await file.arrayBuffer()
      const rows = await readImportFile(buffer)
      const parsed = validateImportRows(rows)
      if (parsed.length === 0) {
        setError('El archivo no tiene filas de productos con datos. Revisá la plantilla y volvé a intentar.')
        return
      }
      setEntries(parsed)
    } catch (readError) {
      setError(
        readError instanceof Error && readError.message
          ? readError.message
          : 'No se pudo leer el archivo. Verificá que sea un .xlsx o .csv válido.',
      )
    } finally {
      setReading(false)
    }
  }

  async function handleImport() {
    if (importing || validEntries.length === 0) return

    setImporting(true)
    setError('')

    try {
      const { data: existingCategories, error: categoriesError } = await supabase
        .from('categories')
        .select('id, name')
        .eq('store_id', storeId)

      if (categoriesError) throw categoriesError

      const missingCategories = findMissingCategories(validEntries, existingCategories ?? [])
      if (missingCategories.length > 0) {
        const { error: createCategoriesError } = await supabase
          .from('categories')
          .insert(missingCategories.map((name) => ({ store_id: storeId, name })))

        if (createCategoriesError) throw createCategoriesError
      }

      const { data: refreshedCategories, error: refreshCategoriesError } = await supabase
        .from('categories')
        .select('id, name')
        .eq('store_id', storeId)

      if (refreshCategoriesError) throw refreshCategoriesError

      const categoryIdsByKey = new Map(
        (refreshedCategories ?? []).map((category) => [getCategoryKey(category.name), category.id]),
      )

      const missingMapping = validEntries.find(
        (entry) => !categoryIdsByKey.has(getCategoryKey(entry.values.categoria)),
      )
      if (missingMapping) {
        throw new Error(
          `No se pudo crear la categoría "${missingMapping.values.categoria}". Intentá de nuevo.`,
        )
      }

      const payloads = validEntries.map((entry) =>
        buildProductInsertPayload(
          entry,
          storeId,
          categoryIdsByKey.get(getCategoryKey(entry.values.categoria)),
        ),
      )

      const { error: insertError } = await supabase.from('products').insert(payloads)
      if (insertError) throw insertError

      const message = buildImportSummary(validEntries.length, invalidCount)
      setSummary(message)
      setEntries([])
      setFileName('')
      setError('')
      await onImported?.()
    } catch (importError) {
      if (importError?.code === '23514') {
        setError('Revisá los datos: hay un valor fuera de los límites permitidos por la base de datos.')
      } else if (importError?.code === '42501') {
        setError('No tenés permiso para importar productos en esta tienda.')
      } else if (importError?.code === '23503') {
        setError('Una categoría ya no existe. Cerrá el modal, recargá la página e intentá de nuevo.')
      } else if (importError instanceof Error && importError.message) {
        setError(importError.message)
      } else {
        setError('No se pudo completar la importación. Revisá tu conexión e intentá de nuevo.')
      }
    } finally {
      setImporting(false)
    }
  }

  function handleImportAnother() {
    setSummary('')
    setError('')
    setEntries([])
    setFileName('')
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Importar productos desde Excel"
      description="Descargá la plantilla, completá tus productos y subí el archivo .xlsx o .csv. Vas a ver una vista previa antes de confirmar."
      size="xl"
      dismissible={!busy}
      footer={
        summary ? (
          <>
            <Button variant="secondary" onClick={handleImportAnother} disabled={busy}>
              Importar otro archivo
            </Button>
            <Button onClick={onClose}>Listo</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancelar
            </Button>
            <Button
              onClick={handleImport}
              loading={importing}
              disabled={busy || validEntries.length === 0}
            >
              {importing
                ? 'Importando...'
                : `Importar ${validEntries.length} ${validEntries.length === 1 ? 'producto' : 'productos'}`}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-5">
        {error ? <Alert tone="error">{error}</Alert> : null}

        {summary ? (
          <div className="space-y-3">
            <Alert tone="success">
              <p className="font-semibold">{summary}</p>
              <p className="mt-1 text-sm text-emerald-800">
                Los productos válidos ya están cargados en tu catálogo y disponibles en el POS.
              </p>
            </Alert>
          </div>
        ) : (
          <>
            <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">1. Descargá la plantilla</h3>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Incluye las columnas exactas y dos filas de ejemplo.
                  </p>
                </div>
                <Button variant="secondary" onClick={handleDownloadTemplate} disabled={busy}>
                  <Download aria-hidden="true" className="size-4" />
                  Descargar plantilla (.xlsx)
                </Button>
              </div>

              <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-slate-50 text-left uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-semibold">Columna</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Requisito</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Formato</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {COLUMN_HELP.map(([column, requirement, help]) => (
                      <tr key={column}>
                        <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-slate-800">
                          {column}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">{requirement}</td>
                        <td className="px-3 py-2 leading-5 text-slate-600">{help}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[11px] text-slate-400">
                Orden de columnas: {IMPORT_COLUMNS.join(', ')}
              </p>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-sm font-semibold text-slate-900">2. Subí tu archivo</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Formatos admitidos: .xlsx y .csv. Las filas con errores se omiten y se muestran abajo.
              </p>
              <div className="mt-3">
                <label htmlFor="import-file" className="sr-only">
                  Elegir archivo Excel o CSV
                </label>
                <input
                  id="import-file"
                  type="file"
                  accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  onChange={handleFileChange}
                  disabled={busy}
                  className={`${inputClass} file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white`}
                />
              </div>

              {reading ? (
                <p className="mt-3 flex items-center gap-2 text-sm text-slate-500">
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  Leyendo {fileName}...
                </p>
              ) : null}
            </section>

            {entries.length > 0 ? (
              <section className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      3. Vista previa ({fileName})
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Revisá las filas antes de confirmar la importación.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 ring-1 ring-inset ring-emerald-200">
                      <Upload aria-hidden="true" className="size-3" />
                      {validEntries.length} {validEntries.length === 1 ? 'válida' : 'válidas'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-red-700 ring-1 ring-inset ring-red-200">
                      {invalidCount} {invalidCount === 1 ? 'con error' : 'con errores'}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th scope="col" className="px-3 py-2.5 font-semibold">Fila</th>
                        <th scope="col" className="px-3 py-2.5 font-semibold">Estado</th>
                        <th scope="col" className="px-3 py-2.5 font-semibold">Nombre</th>
                        <th scope="col" className="px-3 py-2.5 font-semibold">Categoría</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Precio</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Costo</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Stock</th>
                        <th scope="col" className="px-3 py-2.5 font-semibold">Detalle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {entries.map((entry) => (
                        <tr
                          key={`${entry.rowNumber}-${entry.raw.nombre}-${entry.raw.precio}`}
                          className={entry.valid ? 'bg-emerald-50/40' : 'bg-red-50/50'}
                        >
                          <td className="px-3 py-2.5 align-top text-xs tabular-nums text-slate-500">
                            {entry.rowNumber}
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <span
                              className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                                entry.valid
                                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                                  : 'bg-red-50 text-red-700 ring-red-200'
                              }`}
                            >
                              {entry.valid ? 'Válida' : 'Error'}
                            </span>
                          </td>
                          <td className="max-w-[180px] px-3 py-2.5 align-top text-slate-800">
                            <span className="line-clamp-2">{entry.raw.nombre || '—'}</span>
                          </td>
                          <td className="max-w-[140px] px-3 py-2.5 align-top text-slate-600">
                            <span className="line-clamp-2">{entry.raw.categoria || '—'}</span>
                          </td>
                          <td className="px-3 py-2.5 text-right align-top tabular-nums text-slate-700">
                            {entry.raw.precio || '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right align-top tabular-nums text-slate-500">
                            {entry.raw.costo || '0'}
                          </td>
                          <td className="px-3 py-2.5 text-right align-top tabular-nums text-slate-500">
                            {entry.raw.stock || '0'}
                          </td>
                          <td className="max-w-[260px] px-3 py-2.5 align-top text-xs leading-5">
                            {entry.valid ? (
                              <span className="text-emerald-700">Se importará.</span>
                            ) : (
                              <span className="font-medium text-red-700">
                                {entry.errors.join(' ')}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {validEntries.length === 0 ? (
                  <Alert tone="error">
                    Ninguna fila es válida. Corregí el archivo y volvé a subirlo para importar.
                  </Alert>
                ) : null}
              </section>
            ) : null}
          </>
        )}
      </div>
    </Modal>
  )
}
