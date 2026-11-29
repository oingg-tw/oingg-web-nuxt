// GET /api/stock/:code/construction-card — 建材營造卡片的資料（cachedConstructionCard，server/utils/stock-data.ts）；不是建材營造業回 null
export default defineEventHandler(event => cachedConstructionCard(requireListedSymbol(event)))
