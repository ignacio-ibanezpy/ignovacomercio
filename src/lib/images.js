import { createRequestId } from './ids.js'

export const PRODUCT_IMAGES_BUCKET = 'product-images'
export const MAX_IMAGE_INPUT_BYTES = 15 * 1024 * 1024
export const MAX_IMAGE_WIDTH = 1000
export const IMAGE_QUALITY = 0.8

const MIME_EXTENSIONS = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
}

export function validateImageFile(file) {
  if (!file) return 'Elegí una imagen para subir.'
  const type = String(file.type ?? '').toLowerCase()
  if (!type.startsWith('image/')) {
    return 'El archivo debe ser una imagen (JPG, PNG, WebP, etc.).'
  }
  const size = Number(file.size) || 0
  if (size <= 0) return 'La imagen está vacía.'
  if (size > MAX_IMAGE_INPUT_BYTES) {
    return 'La imagen supera los 15 MB permitidos. Probá con una más liviana.'
  }
  return ''
}

export function computeTargetSize(width, height, maxWidth = MAX_IMAGE_WIDTH) {
  const safeWidth = Math.max(1, Math.round(Number(width) || 0))
  const safeHeight = Math.max(1, Math.round(Number(height) || 0))
  const limit = Math.max(1, Math.trunc(Number(maxWidth) || MAX_IMAGE_WIDTH))

  if (safeWidth <= limit) return { width: safeWidth, height: safeHeight }

  const scale = limit / safeWidth
  return {
    width: limit,
    height: Math.max(1, Math.round(safeHeight * scale)),
  }
}

export function getImageExtension(mimeType) {
  const type = String(mimeType ?? '').toLowerCase()
  return MIME_EXTENSIONS[type] ?? 'jpg'
}

export function buildProductImagePath(storeId, mimeType, id = createRequestId()) {
  const cleanStoreId = String(storeId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9-]/g, '')
  if (!cleanStoreId) throw new Error('No se pudo identificar la tienda para subir la imagen.')

  const cleanId = String(id ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9-]/g, '')
  if (!cleanId) throw new Error('No se pudo generar un nombre válido para la imagen.')

  return `${cleanStoreId}/${cleanId}.${getImageExtension(mimeType)}`
}

function loadImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file).catch(() => loadImageElement(file))
  }
  return loadImageElement(file)
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('No se pudo leer la imagen. Probá con otro archivo.'))
    }
    image.src = url
  })
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

export async function compressImageFile(
  file,
  { maxWidth = MAX_IMAGE_WIDTH, quality = IMAGE_QUALITY } = {},
) {
  const validationError = validateImageFile(file)
  if (validationError) throw new Error(validationError)

  const source = await loadImageSource(file)
  try {
    const sourceWidth = source.width ?? source.naturalWidth
    const sourceHeight = source.height ?? source.naturalHeight
    const target = computeTargetSize(sourceWidth, sourceHeight, maxWidth)

    const canvas = document.createElement('canvas')
    canvas.width = target.width
    canvas.height = target.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No se pudo procesar la imagen en este navegador.')

    context.drawImage(source, 0, 0, target.width, target.height)

    let blob = await canvasToBlob(canvas, 'image/webp', quality)
    let mimeType = 'image/webp'

    if (!blob || blob.type !== 'image/webp') {
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, target.width, target.height)
      context.drawImage(source, 0, 0, target.width, target.height)
      blob = await canvasToBlob(canvas, 'image/jpeg', quality)
      mimeType = 'image/jpeg'
    }

    if (!blob) throw new Error('No se pudo comprimir la imagen. Probá con otro archivo.')

    return {
      blob,
      mimeType: blob.type || mimeType,
      width: target.width,
      height: target.height,
    }
  } finally {
    source.close?.()
  }
}

export async function uploadProductImage({
  supabaseClient,
  storeId,
  blob,
  mimeType = blob?.type || 'image/jpeg',
  id = createRequestId(),
}) {
  if (!supabaseClient?.storage) {
    throw new Error('Supabase Storage no está disponible.')
  }

  const path = buildProductImagePath(storeId, mimeType, id)
  const bucket = supabaseClient.storage.from(PRODUCT_IMAGES_BUCKET)
  const { error } = await bucket.upload(path, blob, {
    contentType: mimeType,
    upsert: false,
    cacheControl: '31536000',
  })
  if (error) throw error

  const { data } = bucket.getPublicUrl(path)
  return { path, publicUrl: data.publicUrl }
}
