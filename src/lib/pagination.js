export const SUPABASE_PAGE_SIZE = 1000

// Recibe hasta limit + 1 filas: si vino una de más, hay más registros que los mostrados.
export function clipWithOverflow(rows, limit) {
  const list = rows ?? []
  return { rows: list.slice(0, limit), hasMore: list.length > limit }
}

// PostgREST devuelve como máximo 1000 filas por request (db-max-rows de Supabase).
// Itera con range() hasta recibir una página incompleta.
export async function fetchAllPages(
  fetchPage,
  { pageSize = SUPABASE_PAGE_SIZE, maxPages = 100 } = {},
) {
  const rows = []

  for (let page = 0; page < maxPages; page += 1) {
    const from = page * pageSize
    const to = from + pageSize - 1

    let result
    try {
      result = await fetchPage(from, to)
    } catch (error) {
      return { data: null, error, truncated: false }
    }

    if (result?.error) return { data: null, error: result.error, truncated: false }

    const batch = result?.data ?? []
    rows.push(...batch)
    if (batch.length < pageSize) return { data: rows, error: null, truncated: false }
  }

  return { data: rows, error: null, truncated: true }
}
