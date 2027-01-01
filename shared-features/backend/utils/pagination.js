/**
 * Parse page/limit query parameters safely.
 * @param {Record<string, any>} query
 * @param {{ defaultLimit?: number, maxLimit?: number }} [options]
 */
export function parsePagination(query = {}, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const rawPage = Number.parseInt(query.page, 10)
  const rawLimit = Number.parseInt(query.limit, 10)

  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, maxLimit) : defaultLimit
  const offset = (page - 1) * limit

  return { page, limit, offset }
}

/**
 * Build a standard paginated payload envelope.
 */
export function buildPaginationMeta({ page, limit, total }) {
  const totalCount = Number(total) || 0
  return {
    page,
    limit,
    total: totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / limit)),
  }
}
