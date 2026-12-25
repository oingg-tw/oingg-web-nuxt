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

// 成交量比收盤價晚到，最新一天可能還沒有：取最後一個有值的那天
export function mfiAnswer(shortName: string, page: TechnicalPage): string {
  const at = page.days.mfi14.findLastIndex(value => value !== null)
  return at < 0 ? `${shortName}的股價資料不滿 15 個交易日，算不出 MFI。` : `${shortName} ${page.days.dates[at]} 的 14 日 MFI 是 ${digits(page.days.mfi14[at]!)}。`
}

const LOTS_IN_WAN = 100_000
// 上游的 OBV 單位是股：換成張、從第一個有值的那天起算，十萬張以上用萬張寫
export function obvSinceStart(obv: (number | null)[]): { data: (number | null)[]; unit: '張' | '萬張' } {
  const start = obv.find(value => value !== null) ?? 0
  const lots = obv.map(value => (value === null ? null : (value - start) / 1000))
  const wan = lots.some(value => value !== null && Math.abs(value) >= LOTS_IN_WAN)
  return { data: wan ? lots.map(value => (value === null ? null : value / 10_000)) : lots, unit: wan ? '萬張' : '張' }
}

// 近三個月（圖打開時的那一段）增減多少張。只寫增減，不寫代表什麼
function obvChange({ days: { dates, obv } }: TechnicalPage) {
  const since = holdingsMonthsBefore(dates.at(-1)!, 3)
  const { data, unit } = obvSinceStart(obv.filter((_, index) => dates[index]! > since))
  return { change: data.findLast(value => value !== null) ?? 0, unit }
}
export function obvAnswer(shortName: string, page: TechnicalPage): string {
  const { change, unit } = obvChange(page)
  if (!change) return `${shortName}近三個月的 OBV 沒有增減。`
  return `${shortName}近三個月的 OBV ${change > 0 ? '增加' : '減少'} ${groupThousands(Number(Math.abs(change).toFixed(2)))} ${unit}，上漲日的成交量比下跌日${change > 0 ? '多' : '少'}。`
}

// 指標速覽卡片標題後面的數字（最新一天；算不出來的留空，圖卡裡看得到）
export function technicalHead(indicator: TechnicalIndicator, page: TechnicalPage | null | undefined): string {
  if (!page) return ''
  const { kdK, kdD, rsi14, macdDif, mfi14 } = page.days
  const text = (value: number | null | undefined, before = '', after = '') => (value == null ? '' : `${before}${digits(value)}${after}`)
  if (indicator === 'kd') return [text(lastOf(kdK), 'K 值 '), text(lastOf(kdD), 'D 值 ')].filter(Boolean).join('、')
  if (indicator === 'rsi') return text(lastOf(rsi14))
  if (indicator === 'macd') return text(lastOf(macdDif), 'DIF ', ' 元')
  if (indicator === 'mfi') return text(mfi14.findLast(value => value !== null))
  const { change, unit } = obvChange(page)
  return change ? `近三個月 ${change > 0 ? '+' : ''}${minusSign(groupThousands(Number(change.toFixed(2))))} ${unit}` : ''
}
