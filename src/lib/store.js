export function buildStorePublicUrl(origin, slug) {
  const base = String(origin ?? '').replace(/\/+$/, '')
  return `${base}/tienda/${encodeURIComponent(String(slug ?? '').trim())}`
}
