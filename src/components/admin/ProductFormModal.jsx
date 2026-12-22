import { useEffect, useRef, useState } from 'react'
import { ImagePlus, LoaderCircle, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { buildProductMutation } from '../../lib/products'
import { parseNonNegativeInt } from '../../lib/validation'
import { compressImageFile, uploadProductImage, validateImageFile } from '../../lib/images'
import Alert from '../ui/Alert'
import Button from '../ui/Button'
import Field from '../ui/Field'
import Modal from '../ui/Modal'
import ProductThumb from '../ui/ProductThumb'
import { inputClass } from '../ui/formStyles'

const MAX_INT = 2147483647
const FORM_ID = 'product-form'

function initialValues(product) {
  if (!product) {
    return {
      name: '',
      category_id: '',
      sku: '',
      description: '',
      cost_price: '0',
      sale_price: '',
      stock: '0',
      min_stock: '5',
      image_url: '',
      active: true,
    }
  }

  return {
    name: product.name ?? '',
    category_id: product.category_id ?? '',
    sku: product.sku ?? '',
    description: product.description ?? '',
    cost_price: String(product.cost_price ?? 0),
    sale_price: String(product.sale_price ?? ''),
    stock: String(product.stock ?? 0),
    min_stock: String(product.min_stock ?? 5),
    image_url: product.image_url ?? '',
    active: product.active ?? true,
  }
}

export default function ProductFormModal({
  product,
  categories,
  storeId,
  onClose,
  onSaved,
}) {
  const [values, setValues] = useState(() => initialValues(product))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [pendingImage, setPendingImage] = useState(null)
  const [imageProcessing, setImageProcessing] = useState(false)
  const [imageError, setImageError] = useState('')
  const fileInputRef = useRef(null)
  const imageJobRef = useRef(0)

  useEffect(
    () => () => {
      imageJobRef.current += 1
    },
    [],
  )

  useEffect(() => {
    const previewUrl = pendingImage?.previewUrl
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [pendingImage?.previewUrl])

  function updateField(field, value) {
    setValues((previous) => ({ ...previous, [field]: value }))
    setErrors((previous) => (previous[field] ? { ...previous, [field]: undefined } : previous))
    setFormError('')
  }

  async function handleImageSelect(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const validationError = validateImageFile(file)
    if (validationError) {
      setImageError(validationError)
      return
    }

    setImageError('')
    setFormError('')
    const jobId = ++imageJobRef.current
    const immediateUrl = URL.createObjectURL(file)
    setPendingImage({
      blob: null,
      mimeType: file.type,
      previewUrl: immediateUrl,
      width: null,
      height: null,
    })
    setImageProcessing(true)

    try {
      const compressed = await compressImageFile(file)
      if (jobId !== imageJobRef.current) return
      const compressedUrl = URL.createObjectURL(compressed.blob)
      setPendingImage({
        blob: compressed.blob,
        mimeType: compressed.mimeType,
        previewUrl: compressedUrl,
        width: compressed.width,
        height: compressed.height,
      })
    } catch (error) {
      if (jobId !== imageJobRef.current) return
      setPendingImage(null)
      setImageError(
        error instanceof Error && error.message
          ? error.message
          : 'No se pudo procesar la imagen. Probá con otro archivo.',
      )
    } finally {
      if (jobId === imageJobRef.current) setImageProcessing(false)
    }
  }

  function handleRemoveImage() {
    imageJobRef.current += 1
    setPendingImage(null)
    setImageProcessing(false)
    setImageError('')
    setValues((previous) => ({ ...previous, image_url: '' }))
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving) return
    if (imageProcessing) {
      setFormError('Esperá a que terminemos de procesar la imagen antes de guardar.')
      return
    }

    setFormError('')
    const nextErrors = {}
    const cleanName = values.name.trim()

    if (!cleanName) nextErrors.name = 'Ingresá un nombre para el producto.'
    else if (cleanName.length > 160) nextErrors.name = 'Usá 160 caracteres como máximo.'

    const salePrice = parseNonNegativeInt(values.sale_price)
    if (salePrice === null || salePrice > MAX_INT) {
      nextErrors.sale_price = 'Ingresá un precio entero en guaraníes, sin decimales.'
    }

    const costPrice = values.cost_price.trim() === '' ? 0 : parseNonNegativeInt(values.cost_price)
    if (costPrice === null || costPrice > MAX_INT) {
      nextErrors.cost_price = 'Ingresá un costo entero en guaraníes, sin decimales.'
    }

    const stock = parseNonNegativeInt(values.stock)
    if (stock === null || stock > MAX_INT) {
      nextErrors.stock = 'Ingresá la cantidad de unidades (entero de 0 o más).'
    }

    const minStock = parseNonNegativeInt(values.min_stock)
    if (minStock === null || minStock > MAX_INT) {
      nextErrors.min_stock = 'Ingresá el stock mínimo (entero de 0 o más).'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setErrors({})
    setSaving(true)

    let uploadedImageUrl = null
    try {
      if (pendingImage) {
        if (!pendingImage.blob) {
          setFormError('La imagen todavía no terminó de procesarse. Esperá un momento y volvé a intentar.')
          return
        }
        try {
          const uploaded = await uploadProductImage({
            supabaseClient: supabase,
            storeId,
            blob: pendingImage.blob,
            mimeType: pendingImage.mimeType,
          })
          uploadedImageUrl = uploaded.publicUrl
          setPendingImage(null)
          setValues((previous) => ({ ...previous, image_url: uploaded.publicUrl }))
        } catch {
          setFormError(
            'No se pudo subir la imagen. Verificá tu conexión, que el bucket product-images esté configurado y que tu sesión siga activa.',
          )
          return
        }
      }

      const parsedValues = {
        name: cleanName,
        category_id: values.category_id || null,
        sku: values.sku.trim() || null,
        description: values.description.trim() || null,
        cost_price: costPrice,
        sale_price: salePrice,
        stock,
        min_stock: minStock,
        image_url: uploadedImageUrl ?? (values.image_url.trim() || null),
        active: values.active,
      }
      const { payload, stockGuard } = buildProductMutation(product, parsedValues)

      let query

      if (product) {
        query = supabase
          .from('products')
          .update(payload)
          .eq('id', product.id)
          .eq('store_id', storeId)
        if (stockGuard !== null) query = query.eq('stock', stockGuard)
        query = query.select('id').single()
      } else {
        query = supabase
          .from('products')
          .insert({ ...payload, store_id: storeId })
          .select('id')
          .single()
      }

      const { error } = await query
      if (error) {
        if (error.code === '23514') {
          setFormError('Revisá los valores: hay un dato fuera de los límites permitidos.')
        } else if (error.code === '42501') {
          setFormError('No tenés permiso para guardar este producto.')
        } else if (error.code === '23503') {
          setFormError('La categoría seleccionada ya no existe. Recargá la página e intentá de nuevo.')
        } else if (error.code === 'PGRST116') {
          setFormError(
            'El producto cambió mientras lo editabas (por ejemplo, por una venta). Cerrá el formulario, recargá la lista y volvé a intentar.',
          )
        } else {
          setFormError('No se pudo guardar el producto. Revisá tu conexión e intentá de nuevo.')
        }
        return
      }

      await onSaved()
    } catch {
      setFormError('No se pudo guardar el producto. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={product ? 'Editar producto' : 'Nuevo producto'}
      description={
        product
          ? 'Los cambios se aplican al catálogo y al punto de venta.'
          : 'Completá los datos básicos. Después podés editarlo cuando quieras.'
      }
      size="lg"
      dismissible={!saving}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} loading={saving}>
            {saving ? 'Guardando...' : product ? 'Guardar cambios' : 'Crear producto'}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-5">
        {formError ? <Alert tone="error">{formError}</Alert> : null}

        <Field label="Nombre" htmlFor="product-name" error={errors.name} required>
          <input
            id="product-name"
            type="text"
            value={values.name}
            onChange={(event) => updateField('name', event.target.value)}
            placeholder="Ej: Remera algodón negra"
            maxLength={160}
            className={inputClass}
            disabled={saving}
            autoFocus
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Categoría"
            htmlFor="product-category"
            hint={categories.length === 0 ? 'Todavía no hay categorías. Podés crearlas en Categorías.' : undefined}
          >
            <select
              id="product-category"
              value={values.category_id}
              onChange={(event) => updateField('category_id', event.target.value)}
              className={inputClass}
              disabled={saving}
            >
              <option value="">Sin categoría</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="SKU o código" htmlFor="product-sku" error={errors.sku}>
            <input
              id="product-sku"
              type="text"
              value={values.sku}
              onChange={(event) => updateField('sku', event.target.value)}
              placeholder="Ej: REM-NEG-M"
              className={inputClass}
              disabled={saving}
            />
          </Field>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Precio de venta (Gs.)" htmlFor="product-sale-price" error={errors.sale_price} required>
            <input
              id="product-sale-price"
              type="number"
              inputMode="numeric"
              min="0"
              max={MAX_INT}
              step="1"
              value={values.sale_price}
              onChange={(event) => updateField('sale_price', event.target.value)}
              placeholder="150000"
              className={inputClass}
              disabled={saving}
            />
          </Field>

          <Field
            label="Costo (Gs.)"
            htmlFor="product-cost-price"
            error={errors.cost_price}
            hint="Se usa para calcular la ganancia real."
          >
            <input
              id="product-cost-price"
              type="number"
              inputMode="numeric"
              min="0"
              max={MAX_INT}
              step="1"
              value={values.cost_price}
              onChange={(event) => updateField('cost_price', event.target.value)}
              placeholder="0"
              className={inputClass}
              disabled={saving}
            />
          </Field>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Stock actual (unidades)" htmlFor="product-stock" error={errors.stock}>
            <input
              id="product-stock"
              type="number"
              inputMode="numeric"
              min="0"
              max={MAX_INT}
              step="1"
              value={values.stock}
              onChange={(event) => updateField('stock', event.target.value)}
              placeholder="0"
              className={inputClass}
              disabled={saving}
            />
          </Field>

          <Field
            label="Stock mínimo (alerta)"
            htmlFor="product-min-stock"
            error={errors.min_stock}
            hint="Se marca como stock bajo cuando queda esta cantidad o menos."
          >
            <input
              id="product-min-stock"
              type="number"
              inputMode="numeric"
              min="0"
              max={MAX_INT}
              step="1"
              value={values.min_stock}
              onChange={(event) => updateField('min_stock', event.target.value)}
              placeholder="5"
              className={inputClass}
              disabled={saving}
            />
          </Field>
        </div>

        <Field
          label="Imagen del producto"
          htmlFor="product-image-file"
          error={imageError}
          hint="Subí una foto (JPG, PNG o WebP, máx. 15 MB). Se redimensiona a 1000 px y se comprime automáticamente antes de subirla."
        >
          <div className="space-y-3">
            {pendingImage?.previewUrl || values.image_url.trim() ? (
              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <ProductThumb
                  src={pendingImage?.previewUrl || values.image_url.trim()}
                  alt="Vista previa de la imagen del producto"
                  className="size-24"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  {imageProcessing ? (
                    <p className="flex items-center gap-2 text-xs font-medium text-slate-600">
                      <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                      Procesando imagen...
                    </p>
                  ) : pendingImage?.blob ? (
                    <p className="text-xs leading-5 text-slate-500">
                      Imagen optimizada: {pendingImage.width} × {pendingImage.height} px ·{' '}
                      {Math.max(1, Math.round(pendingImage.blob.size / 1024))} KB
                    </p>
                  ) : (
                    <p className="text-xs leading-5 text-slate-500">
                      {pendingImage ? 'Vista previa de la imagen.' : 'Imagen cargada por URL.'}
                    </p>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleRemoveImage}
                    disabled={saving}
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                    Quitar imagen
                  </Button>
                </div>
              </div>
            ) : null}

            <input
              ref={fileInputRef}
              id="product-image-file"
              type="file"
              accept="image/*"
              onChange={handleImageSelect}
              disabled={saving || imageProcessing}
              className={`${inputClass} file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white disabled:cursor-not-allowed`}
            />
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <ImagePlus aria-hidden="true" className="size-3.5" />
              Si subís un archivo, se usa esa imagen en lugar del link.
            </p>
          </div>
        </Field>

        <Field
          label="URL de la imagen (opcional)"
          htmlFor="product-image-url"
          hint="También podés pegar un link público http:// o https://, o importarlo desde Excel."
        >
          <input
            id="product-image-url"
            type="url"
            value={values.image_url}
            onChange={(event) => updateField('image_url', event.target.value)}
            placeholder="https://..."
            className={inputClass}
            disabled={saving}
          />
        </Field>

        <Field label="Descripción" htmlFor="product-description">
          <textarea
            id="product-description"
            rows={3}
            value={values.description}
            onChange={(event) => updateField('description', event.target.value)}
            placeholder="Detalles, talle, color o lo que quieras mostrar en el catálogo."
            className={`${inputClass} resize-y`}
            disabled={saving}
          />
        </Field>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <input
            type="checkbox"
            checked={values.active}
            onChange={(event) => updateField('active', event.target.checked)}
            className="mt-0.5 size-4 accent-slate-900"
            disabled={saving}
          />
          <span>
            <span className="block text-sm font-medium text-slate-800">Producto activo</span>
            <span className="mt-0.5 block text-xs leading-5 text-slate-500">
              Los productos inactivos no se muestran en el catálogo público ni en el punto de venta.
            </span>
          </span>
        </label>
      </form>
    </Modal>
  )
}
