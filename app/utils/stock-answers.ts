// Pure sentence builders for the question-form sections of the /stock/:code pages (2026-09-19, the
// SEO build). Same contract as stock-digest.ts: deterministic on both renders（no Date, no locale
// formatting）, the compliance register（numbers and statistical positions, no adjectives）, and a
// clause with no number is dropped rather than printed as a placeholder — never「資料不足」.

// Joins the non-empty clauses with「、」and ends the sentence; null when nothing survived.
export function joinClauses(clauses: (string | null | undefined)[], end = '。'): string | null {
  const kept = clauses.filter((clause): clause is string => !!clause)
  return kept.length ? `${kept.join('、')}${end}` : null
}

// Joins whole sentences（each already ending with 。）into one paragraph.
export function joinSentences(sentences: (string | null | undefined)[]): string | null {
  const kept = sentences.filter((sentence): sentence is string => !!sentence)
  return kept.length ? kept.join('') : null
}

// 千分位 groupThousands 2026-10-12 搬到 shared/utils/number-format.ts（跟 formatSignificantDigits 放一起）

// 跟去年同期比的那一段：兩期都沒有虧損才寫百分比，減少寫「年減」。有一期是負數時百分比讀不出意思（2026-12-16：華紙「稅後淨利 −5.976億元
//（年增 −88.04%）」其實是虧損變大，正達由虧轉盈寫成「年增 494.65%」），改寫去年同期的數字。percent 是算好的「−4.34%」
export function yearAgoClause(current: number, prior: number | null | undefined, percent: string | null, valueText: (value: number) => string): string | null {
  if (prior == null) return null
  if (current < 0 || prior <= 0) return `去年同期 ${valueText(prior)}`
  return percent && (percent.startsWith('−') ? `年減 ${percent.slice(1)}` : `年增 ${percent}`)
}
