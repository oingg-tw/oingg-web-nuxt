import type { MacroSeriesPoint } from '#shared/types/hub'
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
