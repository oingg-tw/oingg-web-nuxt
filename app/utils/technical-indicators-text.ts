// 技術指標頁的答句（2026-12-25）：只寫哪一天、數字是多少。不說超買、超賣、交叉，也不說接下來會怎樣
const digits = (value: number) => minusSign(groupThousands(value.toFixed(2)))
const lastOf = (list: (number | null)[]) => list.at(-1) ?? null

// 日 KD、週 KD 都寫：圖上切換只換圖，從篩選的週 KD 點過來也看得到那個數字
export function kdAnswer(shortName: string, page: TechnicalPage): string {
  const text = (source: WeeklyTechnicalColumns, name: string) => {
    const [k, d] = [lastOf(source.kdK), lastOf(source.kdD)]
    return k === null || d === null ? null : `${name}是 K 值 ${digits(k)}、D 值 ${digits(d)}`
  }
  const [day, week] = [text(page.days, '日 KD '), text(page.weekly, '週 KD ')]
  if (!day) return `${shortName}的股價資料不滿 9 個交易日，算不出 KD。`
  return `${shortName} ${page.tradeDate} 的${day}，${week ?? '週線不滿 9 週，算不出週 KD'}。`
}

export function rsiAnswer(shortName: string, page: TechnicalPage): string {
  const value = lastOf(page.days.rsi14)
  return value === null ? `${shortName}的股價資料不滿 15 個交易日，算不出 RSI。` : `${shortName} ${page.tradeDate} 的 14 日 RSI 是 ${digits(value)}。`
}

export function macdAnswer(shortName: string, page: TechnicalPage): string {
  const [dif, average, histogram] = [lastOf(page.days.macdDif), lastOf(page.days.macdDifEma9), lastOf(page.days.macdHistogram)]
  if (dif === null) return `${shortName}的股價資料不滿 26 個交易日，算不出 MACD。`
  const rest = average === null || histogram === null ? '；股價資料不滿 34 個交易日，算不出 9 日平均' : `，它的 9 日平均是 ${digits(average)} 元，柱狀體是 ${digits(histogram)} 元`
  return `${shortName} ${page.tradeDate} 的 DIF 是 ${digits(dif)} 元${rest}。`
}
