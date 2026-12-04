// GET /api/hub/formula/:metricKey — 指標公式在伺服器排好的 HTML（getFormulaHtml，2026-10-16）。新手專區的指標頁在伺服器渲染時就抓好、跟著
// payload 到（大師徽章的對話框原本也讀這裡，2026-12-05 隨那一頁拿掉）。瀏覽器快取一小時。沒有公式的指標回 { html: null }
export default defineEventHandler(async (event) => {
  const metricKey = getRouterParam(event, 'key') ?? ''
  // 指標代碼只有英數與底線：其他字串不往下送，也不會變成快取鍵
  if (!/^\w+$/.test(metricKey)) throw createError({ statusCode: 404, statusMessage: 'unknown metric' })
  const html = await getFormulaHtml(metricKey).catch(() => {
    throw createError({ statusCode: 503, statusMessage: 'metric catalog unavailable' })
  })
  setResponseHeader(event, 'cache-control', 'public, max-age=3600')
  return { html }
})
