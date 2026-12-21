import type { FactItem } from '~/components/shared/SharedFactList.vue'

// 指標速覽的「現金股利」卡片（2026-12-21，使用者：「個股的預設卡片 未來要把 個股輪廓中的股利拆出。另外設計卡片專門分析現金股利」，選甲一：
// 同基本資料卡的數字清單、期別寫灰字；設計頁 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL#dividend-card-a）。七列照存股的人會問的：
// 領多少、一年領多少配幾次、配了多久、配掉幾成獲利、現金夠不夠付、有沒有越配越多、多久填息。全部是型錄的欄位，跟速覽其他數字同一支
// /screener/values。「下一次股利」沒放：一年大半寫還沒公告，下次除權息在配股配息頁；放了是 8 列，比桌機的圖表卡高。
// 用到的 minusSign、screenerNullText、nullReasonShortText、dayInYear、holdingsTaipeiDate 是自動匯入（scripts/check-cash-dividend-card.mjs 掛在 globalThis）
export const CASH_DIVIDEND_FIELDS = [
  'liveCashDividendYield.EOD',
  'liveDividendPerShare.EOD',
  'dividendDistributionCount.TTM',
  'consecutiveDividendYears.FY',
  'dividendPayoutRatio.FY',
  'dividendCoverageRatio.5Y_FY',
  'dividendGrowthRate.5Y_FY',
  'exDividendFillDays.EOD',
  // 填權息天數從哪一天算起（2026-12-21，數據中台：同一個函式挑的日子，有現金看除息日、有股票股利看除權日）
  'latestExDividendDate.EOD'
] as const

export interface CashDividendCell { value: string | number | null; nullReason?: string | null; fiscalYear?: number | null }

// 連續配息年數數到現金流量表的起點為止（數據中台：2013 年起，2025 年度最多 13 年，約 680 家頂到）：頂到的寫「以上」，不寫成剛好 13 年。
// shortcut: 起點年寫在這裡；數據中台在欄位上標出「數到資料起點」時改讀它
const CASH_FLOW_FIRST_YEAR = 2013

export function cashDividendFacts(values: Record<string, CashDividendCell | undefined>, code: string): FactItem[] {
  const page = (slug: string) => `/stock/${code}/${slug}`
  const number = (field: string) => (typeof values[field]?.value === 'number' ? values[field]!.value as number : null)
  // 沒有數字：篩選表格的說法（未滿 5 年、尚未填權息），其他有原因的寫無法計算／不適用，沒有原因是「－」
  const missing = (field: string) => {
    const reason = values[field]?.nullReason
    return screenerNullText(field, reason) ?? (reason ? nullReasonShortText(reason) : '－')
  }
  const text = (field: string, format: (value: number) => string) => {
    const value = number(field)
    return value === null ? missing(field) : format(value)
  }
  const percent = (value: number) => minusSign(`${value}%`)
  const count = number('dividendDistributionCount.TTM')
  const years = number('consecutiveDividendYears.FY')
  const yearsFiscal = values['consecutiveDividendYears.FY']?.fiscalYear
  const payoutYear = values['dividendPayoutRatio.FY']?.fiscalYear
  const fillReason = values['exDividendFillDays.EOD']?.nullReason
  const exDate = values['latestExDividendDate.EOD']?.value
  // 灰字寫從哪一天算起：「7/9 除權息」，不是今年的才帶年份。日期沒讀到時照舊寫「最近一次」
  const fillNote = typeof exDate === 'string' ? `${dayInYear(exDate, holdingsTaipeiDate().slice(0, 4))} 除權息` : '最近一次'
  return [
    { label: '現金殖利率', value: text('liveCashDividendYield.EOD', percent), to: page('dividend') },
    { label: '近一年現金股利', value: text('liveDividendPerShare.EOD', value => `${Number(value.toFixed(4))} 元`), note: count ? `配 ${count} 次` : undefined, to: page('dividend') },
    { label: '連續配息', value: years === null ? missing('consecutiveDividendYears.FY') : `${years} 年${yearsFiscal && years > 0 && years >= yearsFiscal - CASH_FLOW_FIRST_YEAR + 1 ? '以上' : ''}`, to: page('dividend') },
    { label: '盈餘發放率', value: text('dividendPayoutRatio.FY', percent), note: payoutYear ? `${payoutYear} 年度` : undefined, to: page('dividend-payout-ratio') },
    // 名稱 10 個字比名稱欄（7em）寬：在「股利」後面折，不要折成「現金流量股利保／障倍數」
    { label: '現金流量股利\n保障倍數', value: text('dividendCoverageRatio.5Y_FY', value => minusSign(`${value} 倍`)), note: number('dividendCoverageRatio.5Y_FY') === null ? undefined : '近 5 年', to: page('dividend-coverage-ratio') },
    { label: '股利成長率', value: text('dividendGrowthRate.5Y_FY', percent), note: number('dividendGrowthRate.5Y_FY') === null ? undefined : '近 5 年', to: page('dividend') },
    // 型錄的定義含除權（最近一次除權息後回到除權息前的收盤價，當天收盤就回到算 1 天），所以叫填權息天數
    { label: '填權息天數', value: text('exDividendFillDays.EOD', value => `${value} 個交易日`), note: number('exDividendFillDays.EOD') !== null || fillReason === 'ex_dividend_not_filled' ? fillNote : undefined, to: page('dividend-fill') }
  ]
}
