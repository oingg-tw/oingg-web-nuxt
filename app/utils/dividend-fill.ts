import type { DividendFillEvent } from '#shared/types/dividend-history'

// 填息表與答句的文字（2026-10-18 從個股填息頁抽出，ETF 填息頁共用）。只陳述事實：不套「30 天／60 天填息率」這種門檻
//（業界慣用的切點等於站方下判斷）
export function fillDayText(fill: DividendFillEvent): string {
  if (fill.unavailableReason === 'stock-dividend') return '同次配發股票股利，不適用'
  if (fill.unavailableReason === 'before-price-history') return '無逐日股價可比對'
  if (fill.unavailableReason === 'price-break') return '期間股價有分割、減資或除權造成的跳動，無法比對'
  if (fill.filledDate === null) return '尚未回到除息前收盤價'
  // 除息日當天就回到算 1 天，同數據中台的填權息天數（2026-12-21 起；之前算 0）
  return fill.tradingDays === 1 ? '除息當日' : `${fill.tradingDays} 個交易日`
}

// 「可比對的 N 次裡，M 次的股價回到了…，最快…、最慢…」；一次都不能比對時回 null，由呼叫端說原因
export function fillSummary(fills: DividendFillEvent[], noun = '現金配息'): string | null {
  const rows = fills.filter(fill => fill.unavailableReason === null)
  if (!rows.length) return null
  const days = rows.filter(fill => fill.filledDate !== null).map(fill => fill.tradingDays!)
  if (!days.length) return `可比對的 ${rows.length} 次${noun}，股價都還沒回到除息前的收盤價。`
  const [fast, slow] = [Math.min(...days), Math.max(...days)]
  const span = fast < slow ? `最快${fast > 1 ? ` ${fast} 個交易日` : '當天'}、最慢 ${slow} 個交易日` : slow > 1 ? `經過 ${slow} 個交易日` : '就在除息當天'
  const left = rows.length - days.length
  return `可比對的 ${rows.length} 次${noun}裡，${days.length} 次的股價回到了除息前的收盤價，${span}${left ? `；另外 ${left} 次還沒回到` : ''}。`
}

// 算不出來的原因與次數，例如「2 次年代較早、沒有逐日股價可比對」
export function fillUnavailableParts(fills: DividendFillEvent[]): string[] {
  const count = (reason: DividendFillEvent['unavailableReason']) => fills.filter(fill => fill.unavailableReason === reason).length
  return [
    count('stock-dividend') && `${count('stock-dividend')} 次同時配發股票股利`,
    count('before-price-history') && `${count('before-price-history')} 次年代較早、沒有逐日股價可比對`,
    count('price-break') && `${count('price-break')} 次在填回之前遇到分割、減資或除權造成的股價跳動`
  ].filter((part): part is string => !!part)
}
