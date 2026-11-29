// GET /api/stock/:code/financial-card — 金融卡片的資料（cachedFinancialCard，server/utils/stock-data.ts）；不是金融保險業回 null
export default defineEventHandler(event => cachedFinancialCard(requireListedSymbol(event)))
