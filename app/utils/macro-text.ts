import type { MacroPageData, MacroSeriesPoint } from '#shared/types/hub'
import type { MacroSectionSpec } from '#shared/utils/macro-pages'

// 總經參考序列的數字與答句（MacroReferencePage、MacroSeriesSection），scripts/check-macro-series.mjs 檢查
export function macroNumberText(value: number | null | undefined, digits = 2): string {
  return value == null ? '－' : groupThousands(value.toFixed(digits))
}

export function macroValueText(value: number | null | undefined, { unit, digits }: Pick<MacroSectionSpec, 'unit' | 'digits'>): string {
  if (value == null) return '尚無資料'
  return `${macroNumberText(value, digits)}${unit === '%' || !unit ? unit : ` ${unit}`}`
}

// 「2026-11 的外銷訂單：1,310 億美元，年增 79.42%。」兩支序列各寫名字：「…：出口 927 億美元，年增 44.80%；進口 768 億美元，年增 59.87%。」
export function macroSectionAnswer(section: MacroSectionSpec, point: MacroSeriesPoint | null | undefined): string {
  if (!point) return `目前沒有${section.topic}的資料。`
  const specs = section.series.filter(spec => !spec.tableOnly)
  const parts = specs.map((spec) => {
    const change = spec.change ? point.values[spec.change.key] : null
    return `${specs.length > 1 ? `${spec.name} ` : ''}${macroValueText(point.values[spec.key], section)}${change == null ? '' : `，${change < 0 ? spec.change!.less : spec.change!.more} ${Math.abs(change).toFixed(2)}%`}`
  })
  const lead = section.trailing12 ? `到 ${point.period} 為止的 12 個月，${section.trailing12} ` : `${point.period} 的${section.topic}：`
  return `${lead}${parts.join(specs.some(spec => spec.change) ? '；' : '、')}。`
}

// 物價頁「十年來，物價漲了多少？」：總指數，跟所有細項裡漲最多與跌最多的。上游還沒有這個數字時是空字串，那一段就不畫
export function cpiTenYearAnswer(items: NonNullable<MacroPageData['cpiItems']>): string {
  const total = items.find(item => item.depth < 0)
  if (total?.tenYearChangePct == null) return ''
  const pct = (value: number) => `${groupThousands(value.toFixed(2))}%`
  const ranked = items.filter(item => item.depth >= 0).flatMap(({ name, tenYearChangePct: change }) => (change == null ? [] : [{ name, change }])).sort((a, b) => b.change - a.change)
  const top = ranked[0]
  const bottom = ranked.at(-1)
  const lead = `${total.yearMonth} 的物價比十年前${total.tenYearChangePct < 0 ? '低' : '高'} ${pct(Math.abs(total.tenYearChangePct))}。`
  if (!top || !bottom || top === bottom) return lead
  return `${lead}細項裡漲最多的是${top.name}（${pct(top.change)}），${bottom.change < 0 ? '跌最多' : '漲最少'}的是${bottom.name}（${pct(bottom.change)}）。`
}
