// 選股策略頁（/screener/strategies，STRATEGIES_PATH 在 shared/utils/hub-slugs.ts）：範本的條件一條一個、排列順序與出處說明。
// scripts/check-screener-strategies.mjs 直接 import 這個檔案，所以不寫 import；templateConditions 用自動匯入的型錄工具，檢查腳本不呼叫它，
// rangeText 用的 minusSign、findScreenerOption 由檢查腳本掛在 globalThis

interface TemplateFilter {
  field: string
  min: number | null
  max: number | null
  exclude: boolean
  values?: (string | number)[] | null
}

export interface TemplateCondition {
  label: string
  period: string
  range: string
  metricPage: string | null
}

// 不斷行的連接字元（U+2060，看不見）把每個字黏起來：conditionText 的「（期間）」、rangeText 兩個字以上的單位
const glued = (text: string) => [...text].join('\u2060')

// 符號、數字、單位之間是不斷行空白：一行條件折行時「≥」「−15%」「倍」不會落單（2026-11-26 方案 D 的成長突破折成「≥」換行「−15%」）
export function rangeText(filter: TemplateFilter, unit: string, options?: Parameters<typeof findScreenerOption>[0]): string {
  // 兩個字以上的單位字與字之間也不斷（營收加速的「5 百分／點」，2026-11-29）
  // 金額總數寫「100億元」，同篩選頁的膠囊與格子（amountInputScale）
  const amount = amountInputScale(filter.field, unit)
  const suffix = amount ? '' : unit === '%' ? '%' : unit ? `\u00A0${glued(unit)}` : ''
  const bound = (value: number) => (amount ? glued(`${formatScreenerValue(value, unit, filter.field)}元`) : value)
  // 類別條件寫選項的名稱，「包含／排除」同篩選頁的條件膠囊；對不到選項的照原值
  if (filter.values?.length) return `${filter.exclude ? '排除' : '包含'} ${filter.values.map(value => findScreenerOption(options, value)?.label ?? String(value)).join('、')}`
  // 兩端都有寫「0～1.5 倍」，同條件膠囊的「～」；負的界線用「−」（成長突破的「距 52 週高點 ≥ −15%」，2026-11-24）
  const { min, max } = filter
  const text = minusSign(min !== null && max !== null ? `${bound(min)}～${bound(max)}${suffix}` : min !== null ? `≥\u00A0${bound(min)}${suffix}` : max !== null ? `≤\u00A0${bound(max)}${suffix}` : '有值即可')
  return filter.exclude ? `排除：${text}` : text
}

// 只有每日一個值的（即時本益比、殖利率）不寫期間，同篩選頁的條件膠囊（NON_INFORMATIVE_SOLE_PERIODS）
const UNSTATED_PERIODS = new Set(['EOD', 'snapshot'])

// 指標名稱與期間照型錄寫；型錄裡找不到的欄位（下架或改名）退回欄位代號
export function templateConditions(filters: TemplateFilter[], categories: Parameters<typeof locateFieldInSchema>[0]): TemplateCondition[] {
  return filters.map((filter) => {
    const located = locateFieldInSchema(categories, filter.field)
    const metricCode = filter.field.split('.')[0] ?? filter.field
    const period = located ? located.field.period : (filter.field.split('.')[1] ?? '')
    return {
      label: located ? metricDisplayName(located.metric) : metricCode,
      period: UNSTATED_PERIODS.has(period) ? '' : (located ? formatPeriodLabel(period) ?? period : period),
      range: rangeText(filter, located?.metric.unit ?? '', located?.metric.options),
      // 教這個名詞的那一課（2026-12-06 起；原本連舊版新手專區的指標教學頁）
      metricPage: learnStepForTerm(located ? metricDisplayName(located.metric) : metricCode)
    }
  })
}

// 名稱底下那一行的一個條件（2026-11-26 方案 D）：「ROE（近四季）≥ 17%」，沒有期間的「本益比 0 到 20 倍」。
// 「（期間）」用不斷行的連接字元（U+2060，看不見）黏在名稱最後一個字上：手機上一行從「（」開始時，全形括號的左半是空的，那一行看起來
// 多縮了半格（2026-11-29，使用者：「選股策略手機版看起來歪歪的」；CSS 的 text-spacing-trim 能修，但 Safari 不支援）
export const conditionText = (condition: Pick<TemplateCondition, 'label' | 'period' | 'range'>): string =>
  condition.period ? `${condition.label}\u2060${glued(`（${condition.period}）`)}${condition.range}` : `${condition.label} ${condition.range}`

// 每一組都有的同一條條件（業務中台 0039 起每組最後都是「市場別 包含 上市、上櫃」）：頁首寫一次、列裡不寫，同排行榜每一列共用的日期只寫一次。
// 只有一組時不算共同，那是它自己的條件
export const sharedConditions = (rows: string[][]): string[] => (rows.length > 1 ? (rows[0] ?? []).filter(text => rows.every(row => row.includes(text))) : [])

// 每一類的一句白話（2026-11-26 方案 D；類別是業務中台的，照數據中台第十一輪的投資風格）。不寫買賣，也避開 compliance-words 的字；
// 對不到的類別（改名、新增）不寫，段落照樣有標題
export const STRATEGY_CATEGORY_LINES: Record<string, string> = {
  價值型: '本益比或股價淨值比低的公司。',
  成長型: '營收、獲利正在成長的公司。',
  股利型: '每年配發現金股利、殖利率高的公司。',
  品質型: '財務體質分數與獲利能力高的公司。',
  趨勢型: '股價接近一年高點的公司。',
  防禦型: '股價波動比大盤小的公司。'
}

// 出處說明：業務中台範本說明「——」後面那段（前面是條件，條件表已經一條一條列了）；沒有「——」就整段
export function strategyIntro(description: string | null | undefined): string {
  const text = (description ?? '').trim()
  const cut = text.indexOf('——')
  return cut >= 0 ? text.slice(cut + 2).trim() : text
}

// 條件那一句：「——」前面那段。新增篩選彈窗的範本清單只寫這句，出處在選股策略頁（2026-11-27，使用者：「把選擇範本與範本
// 詳細說明拆開」；訪客的挑選區一次列 12 組，連這句也不寫，只有名稱）；沒有「——」就整段（特別股、ETF 的範本本來就是一句）
export const strategyLead = (description: string | null | undefined): string => (description ?? '').split('——')[0]!.trim()

// 依類別排：篩選頁預設那一組的類別排最前面，其餘照業務中台給的順序；同類別裡預設那組在前
export function strategyGroups<T extends { category: string | null; isDefault: boolean }>(templates: T[]): { category: string; items: T[] }[] {
  const groups = new Map<string, T[]>()
  for (const template of [...templates.filter(item => item.isDefault), ...templates.filter(item => !item.isDefault)]) {
    const category = template.category || '其他'
    groups.set(category, [...(groups.get(category) ?? []), template])
  }
  return [...groups].map(([category, items]) => ({ category, items }))
}
