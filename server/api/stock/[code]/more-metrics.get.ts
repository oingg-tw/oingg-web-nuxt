import type { MoreMetricGroup } from '#shared/utils/metric-pages'

// GET /api/stock/:code/more-metrics — 指標總覽每一類最後的「其他指標」（cachedMoreMetrics，server/utils/stock-data.ts）
export default defineEventHandler((event): Promise<MoreMetricGroup[]> => cachedMoreMetrics(requireListedSymbol(event)))
