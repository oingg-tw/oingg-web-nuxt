import { groupThousands } from '../../shared/utils/number-format.ts'
import { dayInYear, monthDay } from './dividend-event.ts'

// 內部人申報轉讓（數據中台 B 批第 12 項，2026-11-22；詞彙表二之五之八；設計 https://claude.ai/artifact/BffXAybhLkibJSNAcRTDkz）：
// 董監、經理人與大股東轉讓持股前的事前申報，一位申報人一列，新到舊。2026-12-15 起數據中台改讀公開觀測站：2013 年起，上市、上櫃、興櫃都有
//（之前是兩所的開放資料，只有當年秋天起的，興櫃沒有）。
// 使用者 11-22 決定不帶姓名（受讓人多半是家人；也不做依人名查詢）
export interface InsiderShares {
  own: number | null
  trust: number | null
}

export interface InsiderTransfer {
  // 申報日，頁面依它分組
  generatedDate: string
  // 身分、轉讓方式照原文
  declarantRole: string
  transferMethod: string
  // 一般交易沒有特定受讓人時是 0
  transfereeCount: number
  plannedTransferShares: InsiderShares
  sharesBefore: InsiderShares
  sharesAfter: InsiderShares
  transferStartDate: string | null
  transferEndDate: string | null
  // 期滿沒轉讓的申報；沒有是 null
  untransferred: { reason: string | null; ownShares: number | null; trustShares: number | null } | null
}

export interface InsiderTransfers {
  symbol: string
  entries: InsiderTransfer[]
  // 一共幾筆、最早一筆的申報日：entries 只留最近的
  count?: number
  earliestDeclarationDate?: string | null
}

// 只帶最近 100 筆到瀏覽器：中信金 2013 年起有 2,814 筆，整份寫進頁面是 1 MB。最近那一天不切斷，答句要數那一天有幾位（中信金 2026-01-28 有 448 位）
const RECENT = 100
export function recentInsiderTransfers(page: InsiderTransfers): InsiderTransfers {
  const { entries } = page
  const latestDay = entries.filter(entry => entry.generatedDate === entries[0]!.generatedDate).length
  return {
    ...page,
    entries: entries.slice(0, Math.max(RECENT, latestDay)),
    count: page.count ?? entries.length,
    earliestDeclarationDate: page.earliestDeclarationDate ?? entries.at(-1)?.generatedDate ?? null
  }
}

// 沒列出來的寫一句；全列了就不寫
export function olderInsiderTransfersText({ entries, count = 0, earliestDeclarationDate }: InsiderTransfers): string | null {
  return count > entries.length ? `只列最近 ${entries.length} 筆；${earliestDeclarationDate!.slice(0, 4)} 年起共 ${groupThousands(count)} 筆。` : null
}

export const sharesOf = (shares: InsiderShares) => (shares.own ?? 0) + (shares.trust ?? 0)
const lots = (shares: number) => groupThousands(Math.round(shares / 1000))

// 1 張是 1,000 股；不到 1 張的零股寫「不到 1 張」（1540 的董事配偶轉讓後剩 36 股）
export const lotsText = (shares: number) => (shares > 0 && shares < 1000 ? '不到 1 張' : `${lots(shares)} 張`)

// 原文太長的方式換成短的（手機上一格放得下），其他照原文；贈與這種有受讓人的寫幾人，不寫是誰
const METHOD_TEXT: Record<string, string> = { '一般交易(每日得轉讓股數限制)': '一般交易（每日有上限）' }
export const transferMethodText = ({ transferMethod, transfereeCount = 0 }: { transferMethod: string; transfereeCount?: number }) => `${METHOD_TEXT[transferMethod] ?? transferMethod}${transfereeCount > 0 ? `（${transfereeCount} 人）` : ''}`

export function holdingChangeText(entry: InsiderTransfer): string {
  const before = sharesOf(entry.sharesBefore)
  const after = sharesOf(entry.sharesAfter)
  return after > 0 && after < 1000 ? `${lotsText(before)} → 不到 1 張` : `${lots(before)} → ${lots(after)} 張`
}

// 日期寫 M/D；兩端跨年才帶年份（同停止買賣那一句）
export function transferPeriodText(entry: InsiderTransfer): string {
  const { transferStartDate: start, transferEndDate: end } = entry
  if (!start || !end) return start ? `${monthDay(start)} 起` : '－'
  return `${dayInYear(start, end.slice(0, 4))}～${dayInYear(end, start.slice(0, 4))}`
}

// 期滿沒轉讓的那一列底下寫一句
export function untransferredText(entry: InsiderTransfer): string | null {
  const left = entry.untransferred
  if (!left) return null
  const shares = (left.ownShares ?? 0) + (left.trustShares ?? 0)
  return `期間內沒有轉讓${shares > 0 ? ` ${lotsText(shares)}` : ''}${left.reason ? `：${left.reason}` : ''}。`
}

// 依申報日分組（上游已經新到舊排好）
export function insiderTransferGroups(entries: InsiderTransfer[]): { day: string; items: InsiderTransfer[] }[] {
  const groups: { day: string; items: InsiderTransfer[] }[] = []
  for (const entry of entries) {
    if (groups.at(-1)?.day !== entry.generatedDate) groups.push({ day: entry.generatedDate, items: [] })
    groups.at(-1)!.items.push(entry)
  }
  return groups
}

// 答句寫最新那一天：幾位、合計幾張、占普通股多少、轉讓期間到哪天。最新的可能是好幾年前，不是今年的帶年份（year 是今年）
export function insiderTransferAnswer(entries: InsiderTransfer[], issuedShares: number | null, year: string): string | null {
  const [latest] = insiderTransferGroups(entries)
  if (!latest) return null
  const planned = latest.items.reduce((sum, entry) => sum + sharesOf(entry.plannedTransferShares), 0)
  // 大型股的一筆申報常常不到 0.01%（2890 的 150 張），四捨五入成 0.00% 讀起來像沒有
  const pct = issuedShares ? planned / issuedShares * 100 : null
  const share = pct === null ? '' : `，占普通股${pct < 0.005 ? '不到 0.01%' : ` ${pct.toFixed(2)}%`}`
  const end = latest.items.map(entry => entry.transferEndDate).filter((date): date is string => !!date).sort().at(-1)
  return `${dayInYear(latest.day, year)} 有 ${latest.items.length} 位內部人申報轉讓，合計 ${lotsText(planned)}${share}${end ? `；轉讓期間到 ${dayInYear(end, latest.day.slice(0, 4))}` : ''}。`
}
