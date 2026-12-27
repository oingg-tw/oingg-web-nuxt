import type { MacroPageData } from '#shared/types/hub'

// 全國房市卡片（StockHousingCard）：兩支月資料照月份併起來，從兩支都有近 12 個月合計的那個月開始。棟換成萬棟，樓地板面積伺服器已經換成萬平方公尺。
// scripts/check-housing-card.mjs 檢查
export interface HousingMonth { period: string; sales: number | null; salesYoy: number | null; area: number | null; areaYoy: number | null }

export function housingMonths(page: Pick<MacroPageData, 'series' | 'second'>): HousingMonth[] {
  const permits = new Map((page.second ?? []).map(point => [point.period, point.values]))
  const months = page.series.map(({ period, values }) => {
    const sales = values.buildingCount12m ?? null
    const permit = permits.get(period)
    return { period, sales: sales === null ? null : sales / 10_000, salesYoy: values.buildingCount12mYoyChangePct ?? null, area: permit?.floorAreaSqm12m ?? null, areaYoy: permit?.floorArea12mYoyChangePct ?? null }
  })
  const first = months.findIndex(month => month.sales !== null && month.area !== null)
  return first < 0 ? [] : months.slice(first)
}

export const yearChangeText = (percent: number | null | undefined): string => (percent == null ? '' : `（年${percent < 0 ? '減' : '增'} ${Math.abs(percent).toFixed(1)}%）`)

// 卡片標題後面的數字：最近一個有值的月份
export function housingHead(page: Pick<MacroPageData, 'series' | 'second'> | null): string {
  const last = page && housingMonths(page).findLast(month => month.sales !== null)
  return last ? `${last.sales!.toFixed(1)}萬棟${yearChangeText(last.salesYoy)}` : ''
}
