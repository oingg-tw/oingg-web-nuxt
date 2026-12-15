// GET /api/hub/metrics?codes=roe,grossMargin — 型錄裡的幾支，含說明、限制與常見誤讀（getCatalogMetrics）。全部指標的精簡版在 /api/hub/filter-schema，
// 同一份快取一小時的 GET /metrics
export default defineEventHandler(async (event) => {
  // 指標代碼只有英數與底線：其他字串不往下查
  const codes = String(getQuery(event).codes ?? '')
  if (!/^\w+(,\w+){0,9}$/.test(codes)) throw createError({ statusCode: 400, statusMessage: 'codes must be metric codes' })
  return getCatalogMetrics(codes.split(',')).catch(() => {
    throw createError({ statusCode: 503, statusMessage: 'metric catalog unavailable' })
  })
})
