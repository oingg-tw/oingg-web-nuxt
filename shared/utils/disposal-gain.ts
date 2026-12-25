import type { MetricsHistoryEntry, PeriodNote } from '../types/metrics-history.ts'
import { minusSign } from './number-format.ts'

// 每股盈餘頁的「有沒有賺到沒算進每股盈餘的錢？」（2026-12-25，使用者選甲；設計 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL #fin-metrics）：
// 公司賣掉分類成「透過其他綜合損益」的股票，損益直接進保留盈餘，每股盈餘看不到。富邦金 2026 年近四季是 8.78 元，2025 年以前幾乎是 0。
// 數字是數據中台的 fvociEquityDisposalGainPerShare（單季）。伺服器判斷哪家公司有這一段（metric.get.ts），沒有的不送資料
export interface DisposalGainRow { fiscalYear: number; fiscalQuarter: number; label: string; eps: number; gain: number; notes?: PeriodNote[] }

export function disposalGainRows(entries: readonly MetricsHistoryEntry[], metricCode: string): DisposalGainRow[] {
  return entries.flatMap((entry) => {
    const { fiscalYear, fiscalQuarter, values } = entry
    const [eps, gain] = [values.eps?.value, values[metricCode]?.value]
    return fiscalQuarter === null || eps == null || gain == null ? [] : [{ fiscalYear, fiscalQuarter, label: `${fiscalYear} Q${fiscalQuarter}`, eps, gain, ...(values.eps?.notes ? { notes: values.eps.notes } : {}) }]
  })
}

// 最近四季要連著才加得起來；缺一季的不算
function lastFour(rows: readonly DisposalGainRow[]) {
  const four = rows.slice(-4), order = (row: DisposalGainRow) => row.fiscalYear * 4 + row.fiscalQuarter
  return four.length === 4 && order(four[3]!) - order(four[0]!) === 3 ? { gain: four.reduce((sum, row) => sum + row.gain, 0), eps: four.reduce((sum, row) => sum + row.eps, 0) } : null
}

// 只給這筆利益不小的公司看（上市櫃 154 家）：近四季至少 0.1 元，而且是近四季每股盈餘的一成以上
export function hasDisposalGain(rows: readonly DisposalGainRow[]): boolean {
  const year = lastFour(rows)
  return !!year && Math.abs(year.gain) >= 0.1 && Math.abs(year.gain) >= Math.abs(year.eps) * 0.1
}

const yuan = (value: number) => `${minusSign(value.toFixed(2))} 元`
const result = (value: number, before: string) => `${before}${value < 0 ? '虧' : '賺'} ${yuan(Math.abs(value))}，直接${value < 0 ? '從保留盈餘扣掉' : '進保留盈餘'}`
export function disposalGainAnswer(rows: readonly DisposalGainRow[]): string {
  const [latest, year] = [rows.at(-1), lastFour(rows)]
  if (!latest || !year) return ''
  // 最新一季沒有賣（或不到 0.01 元）：只說近四季
  if (Math.abs(latest.gain) < 0.005) return `近四季賣掉長期持有的股票，${result(year.gain, '每股合計')}，不算在每股盈餘裡；最新的 ${latest.label} 沒有。`
  return `${latest.label} 賣掉長期持有的股票，${result(latest.gain, '每股另外')}，不算在每股盈餘 ${yuan(latest.eps)}裡；近四季合計 ${yuan(year.gain)}。`
}
