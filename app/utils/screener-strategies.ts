// 選股策略頁一個條件的範圍（2026-12-28）：跟設定範圍的「常用」同一種說法。沒有數字的不寫。
// 字與字之間是看不見的不斷行字元（U+2060）：手機上「0～1.5倍」會從「～」前面折行
export function strategyRange({ min, max }: { min: number | null, max: number | null }, unit: string): string {
  if (min === null && max === null) return ''
  const amount = min !== null && max !== null ? `${min}～${max}${unit}` : `${min ?? max}${unit}`
  const side = min !== null && max !== null ? '' : `${/[分年倍]$/.test(unit) ? '' : '\u00A0'}${min !== null ? '以上' : '以下'}`
  return [...minusSign(amount + side)].join('\u2060')
}

// 選股策略頁（/screener/strategies）的出處說明：業務中台範本說明「——」後面那段（前面是看哪幾支指標，那一列已經寫了）；沒有「——」就整段。
// scripts/check-screener-strategies.mjs 直接 import 這個檔案，所以不寫 import
export function strategyIntro(description: string | null | undefined): string {
  const text = (description ?? '').trim()
  const cut = text.indexOf('——')
  return cut >= 0 ? text.slice(cut + 2).trim() : text
}
