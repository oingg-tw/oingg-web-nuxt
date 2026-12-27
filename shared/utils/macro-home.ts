import type { MacroHomePoint, MacroSeriesPoint } from '#shared/types/hub'

// 安盈總經首頁（/macro）的表：每一項最新一期、去年同期、近十年走勢，點名稱到那一頁。順序同側欄（app/utils/macro-nav.ts）
export interface MacroHomeRow {
  slug: string
  // 那一頁資料裡的欄位
  key: string
  name: string
  digits: number
  unit?: '%'
}
export const MACRO_HOME_GROUPS: { title: string; rows: MacroHomeRow[] }[] = [
  { title: '景氣', rows: [
    { slug: 'business-cycle-clock', key: 'leading', name: '領先指標', digits: 2 },
    { slug: 'gdp-growth', key: 'realYoyChangePct', name: '經濟成長率', digits: 2, unit: '%' },
    { slug: 'purchasing-managers-index', key: 'manufacturingPmi', name: '製造業採購經理人指數', digits: 1 },
    { slug: 'export-orders', key: 'amountMillionUsd', name: '外銷訂單（億美元）', digits: 0 }
  ] },
  { title: '物價與就業', rows: [
    { slug: 'inflation', key: 'yoyChangePct', name: '物價年增率', digits: 2, unit: '%' },
    { slug: 'unemployment', key: 'ratePct', name: '失業率', digits: 2, unit: '%' }
  ] },
  { title: '利率與資金', rows: [
    { slug: 'policy-rate', key: 'discountRate', name: '重貼現率', digits: 3, unit: '%' },
    { slug: 'bond-yield', key: 'yieldPct', name: '10 年期公債', digits: 2, unit: '%' },
    { slug: 'money-supply', key: 'm2YoyPct', name: 'M2 年增率', digits: 2, unit: '%' }
  ] },
  { title: '匯率與房市', rows: [
    { slug: 'exchange-rate', key: 'interbankClosingRate', name: '1 美元換台幣', digits: 2 },
    { slug: 'housing', key: 'buildingCount12m', name: '房屋買賣移轉（近 12 個月，棟）', digits: 0 }
  ] }
]
// 最上面那一條放的四個
export const MACRO_HOME_LEADS = ['gdp-growth', 'inflation', 'unemployment', 'policy-rate']

const YEARS = 10
// 最新一期有值的，跟去年同一期。走勢從最新一期往回十年，中間沒有值的留空
export function macroHomePoint(series: readonly MacroSeriesPoint[], key: string): MacroHomePoint | null {
  const last = series.findLastIndex(point => point.values[key] != null)
  if (last < 0) return null
  const { period } = series[last]!
  const yearsBefore = (years: number) => `${Number(period.slice(0, 4)) - years}${period.slice(4)}`
  const shown = series.slice(0, last + 1).filter(point => point.period >= yearsBefore(YEARS))
  return {
    period,
    value: series[last]!.values[key]!,
    yearAgo: series.find(point => point.period === yearsBefore(1))?.values[key] ?? null,
    line: shown.map(point => point.values[key] ?? null)
  }
}
