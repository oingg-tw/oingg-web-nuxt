import type { DividendYieldPoint } from '#shared/types/stock-dividend-yield-history'
import type { MonthlyRevenueEntry } from '#shared/types/stock-monthly-revenue-page'
import type { AbsentPeriod, MetricsHistoryEntry } from '#shared/types/metrics-history'

// 部落格文章裡的圖（2026-12-07，使用者在網頁前端選「開始（建議）」，重開 11-24 暫緩的部落格圖表）：部落格後台在 markdown 放 chart 區塊
//（symbol、endpoint、query、view、caption），業務中台存草稿時打自己的端點抓數字凍結，render_markdown 換成
// <figure class="blog-chart" data-chart="…跳脫過的 JSON…"><figcaption>…</figcaption></figure>，data-chart 多帶 data（端點回應原樣）與 asOf。
// 第一版三支（網頁前端 12-07 給的清單，業務中台照著驗）：dividend-yield-history、monthly-revenue-history（view yoy 畫年增率）、
// metrics-history（1～3 個代號）。杜邦（view dupont）部落格後台第一版不產生，網站也先不畫。讀不懂的（欄位少了、端點不在清單、沒有 data）
// 整張換成「圖表暫時無法顯示」加圖說，不畫一半、不畫可能錯的數字（11-19 跟管理站、業務中台談好的）

export interface BlogChartSpec {
  symbol: string
  endpoint: string
  query: Record<string, unknown>
  view?: string
  caption: string
  data?: unknown
  asOf?: string
}

export type BlogSegment = { kind: 'html'; html: string } | { kind: 'chart'; spec: BlogChartSpec | null; caption: string }

export type BlogChartModel =
  | { kind: 'yield'; symbol: string; entries: DividendYieldPoint[] }
  | { kind: 'revenue'; symbol: string; measure: 'amount' | 'yoy'; entries: MonthlyRevenueEntry[] }
  | { kind: 'metrics'; symbol: string; codes: string[]; timeframe: string; entries: MetricsHistoryEntry[] }

const FIGURE = /<figure class="blog-chart" data-chart="([^"]*)">([\s\S]*?)<\/figure>/g
const NAMED: Record<string, string> = { quot: '"', apos: '\'', lt: '<', gt: '>', amp: '&' }
// 屬性值與圖說是業務中台跳脫過的 HTML：一次換一個實體，「&amp;quot;」只會變成「&quot;」
const unescapeHtml = (text: string) => text.replace(/&(#x[0-9a-f]+|#\d+|quot|apos|lt|gt|amp);/gi, (whole, name: string) => {
  if (name[0] === '#') return String.fromCodePoint(name[1] === 'x' || name[1] === 'X' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1)))
  return NAMED[name.toLowerCase()] ?? whole
})
const textOf = (html: string) => unescapeHtml(html.replace(/<[^>]*>/g, '')).trim()
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

function parseSpec(attribute: string): BlogChartSpec | null {
  try {
    const value: unknown = JSON.parse(unescapeHtml(attribute))
    if (!isRecord(value) || typeof value.symbol !== 'string' || typeof value.endpoint !== 'string' || !isRecord(value.query) || typeof value.caption !== 'string') return null
    return value as unknown as BlogChartSpec
  }
  catch {
    return null
  }
}

// 文章切成 HTML 與圖：HTML 照舊用 v-html，圖換成網站的圖表元件
export function blogBodySegments(html: string): BlogSegment[] {
  const segments: BlogSegment[] = []
  let last = 0
  for (const match of html.matchAll(FIGURE)) {
    if (match.index > last) segments.push({ kind: 'html', html: html.slice(last, match.index) })
    const spec = parseSpec(match[1]!)
    const caption = textOf(/<figcaption>([\s\S]*?)<\/figcaption>/.exec(match[2]!)?.[1] ?? '') || spec?.caption || ''
    segments.push({ kind: 'chart', spec, caption })
    last = match.index + match[0].length
  }
  if (last < html.length) segments.push({ kind: 'html', html: html.slice(last) })
  return segments.filter(segment => segment.kind === 'chart' || segment.html.trim())
}

const entriesOf = (data: unknown): Record<string, unknown>[] | null =>
  isRecord(data) && Array.isArray(data.entries) && data.entries.every(isRecord) ? data.entries : null

// 凍結的資料畫成哪一種圖；讀不懂就是 null（整張換成「圖表暫時無法顯示」）
export function blogChartModel(spec: BlogChartSpec | null): BlogChartModel | null {
  if (!spec || !/^\d{4,6}[A-Z]?$/.test(spec.symbol)) return null
  const entries = entriesOf(spec.data)
  if (!entries) return null
  if (spec.endpoint === 'dividend-yield-history' && !spec.view) {
    // 個股配息頁同一張圖：前面整段沒有值的月拿掉（2020-09 以前股利公告不齊）
    if (!entries.every(entry => typeof entry.tradeDate === 'string')) return null
    const first = entries.findIndex(entry => typeof entry.value === 'number')
    const points = first < 0 ? [] : entries.slice(first)
    return points.length > 1 ? { kind: 'yield', symbol: spec.symbol, entries: points as unknown as DividendYieldPoint[] } : null
  }
  if (spec.endpoint === 'monthly-revenue-history' && (!spec.view || spec.view === 'yoy')) {
    if (!entries.every(entry => typeof entry.yearMonth === 'string')) return null
    return entries.length ? { kind: 'revenue', symbol: spec.symbol, measure: spec.view === 'yoy' ? 'yoy' : 'amount', entries: entries as unknown as MonthlyRevenueEntry[] } : null
  }
  if (spec.endpoint === 'metrics-history' && !spec.view) {
    const codes = typeof spec.query.metricCodes === 'string' ? spec.query.metricCodes.split(',').map(code => code.trim()).filter(Boolean) : []
    if (codes.length < 1 || codes.length > 3 || typeof spec.query.timeframe !== 'string') return null
    if (!entries.every(entry => typeof entry.fiscalYear === 'number' && isRecord(entry.values))) return null
    // 由舊到新；更正、重編的說明與沒申報的期別跟個股頁一樣（withPeriodFacts，2026-12-16）；頭尾一條線都沒有值的期別不畫，中間的留空白
    //（全站的規則，trimEmptyEnds）
    const sorted = [...entries as unknown as MetricsHistoryEntry[]].sort((a, b) => a.fiscalYear - b.fiscalYear || (a.fiscalQuarter ?? 0) - (b.fiscalQuarter ?? 0))
    const absent = isRecord(spec.data) && Array.isArray(spec.data.absentPeriods) ? spec.data.absentPeriods.filter(isRecord) as unknown as AbsentPeriod[] : []
    const plotted = trimEmptyEnds(withPeriodFacts(sorted, codes, absent), entry => codes.some(code => typeof entry.values[code]?.value === 'number'))
    return plotted.length > 1 ? { kind: 'metrics', symbol: spec.symbol, codes, timeframe: spec.query.timeframe, entries: plotted } : null
  }
  return null
}

// 圖說後面的「看最新」：那一張圖在個股頁的哪裡
export function blogChartLatestPath(model: BlogChartModel): string {
  if (model.kind === 'yield') return dividendPath(model.symbol)
  if (model.kind === 'revenue') return `${securityPath(model.symbol)}/${model.measure === 'yoy' ? 'monthly-revenue-growth' : 'monthly-revenue'}`
  return stockMetricPath(model.symbol, model.codes[0]!) ?? `${securityPath(model.symbol)}/metrics`
}
