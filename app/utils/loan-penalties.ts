// 各銀行提前還款違約金（安盈選貸 /loan/prepayment-penalty，2026-12-28）：業務中台 GET /loans/prepayment-penalties。原文是金管會銀行局的開放資料，
// 房貸的比率由政府資料後台逐家讀過原文整理。沒有比率的銀行不能當成免收，每一種原因各有一句。scripts/check-loan-math.mjs 檢查
export interface PenaltyTier {
  // 撥款後第幾個月，頭尾都含；toMonth 是 null 是沒有期限（寫明免收的方案）
  fromMonth: number
  toMonth: number | null
  ratePct: number
  base: string | null
  trigger: string | null
}
export interface BankPenalty {
  bankName: string
  mortgageTerms: string | null
  autoLoanTerms: string | null
  personalLoanTerms: string | null
  mortgagePlans: { planName: string | null; tiers: PenaltyTier[] }[]
  mortgagePlansMissingReason: string | null
}
export interface PrepaymentPenalties {
  asOf: string | null
  entries: BankPenalty[]
}

const TRIGGER_TEXT: Record<string, string> = {
  any_prepayment: '還一部分就收',
  partial_repayment: '只還一部分時',
  full_repayment: '全部還清才收',
  lien_release: '還清並塗銷抵押才收'
}
const BASE_TEXT: Record<string, string> = {
  prepaid_principal: '照提前還的本金算',
  outstanding_principal: '照還清時剩下的本金算',
  average_outstanding_principal_3_months: '照還清前三個月平均剩下的本金算',
  original_loan_amount: '照當初借的金額算'
}
const MISSING_TEXT: Record<string, string> = {
  source_error: '來源沒有資料，不代表免收',
  not_offered: '沒有承作房貸',
  not_a_rate: '照月付金的期數收，不是比率',
  rate_missing: '原文沒寫比率',
  period_missing: '原文沒寫每個比率適用多久'
}

export interface PenaltyRow {
  bank: string
  plan: string | null
  // 什麼情況收、乘哪個金額；沒有比率的是原因
  note: string
  // 每一年收多少；沒有比率的是「－」
  years: string[]
}

const chargedTiers = (data: PrepaymentPenalties) => data.entries.flatMap(bank => bank.mortgagePlans.flatMap(plan => plan.tiers)).filter(tier => tier.ratePct > 0)

// 表要列幾年：最晚的一段收到第幾年
export function penaltyYears(data: PrepaymentPenalties): number {
  return Math.ceil(Math.max(0, ...chargedTiers(data).map(tier => tier.toMonth ?? tier.fromMonth)) / 12)
}

function planNote({ trigger, base }: PenaltyTier, tiers: PenaltyTier[]): string {
  if (tiers.every(tier => tier.ratePct === 0)) return '隨時可以還，不收違約金'
  // 永豐照還清前三個月算，其他家是塗銷前三個月
  const baseText = base === 'principal_repaid_in_3_months_before_release' ? `照${trigger === 'lien_release' ? '塗銷' : '還清'}前三個月還的本金算` : BASE_TEXT[base ?? '']
  // 不是一年一段的，把每一段寫清楚
  const periods = tiers.some(tier => (tier.fromMonth - 1) % 12 || (tier.toMonth ?? 0) % 12) ? tiers.map(tier => `第 ${tier.fromMonth}～${tier.toMonth} 個月 ${tier.ratePct}%`).join('、') : ''
  return [TRIGGER_TEXT[trigger ?? ''], baseText, periods].filter(Boolean).join('，')
}

// 一種方案、一種收取情況一列（元大全部還清與只還一部分的比率不同，是兩列）；照上游的順序，不排名
export function penaltyRows(data: PrepaymentPenalties): PenaltyRow[] {
  const count = penaltyYears(data)
  return data.entries.flatMap((bank): PenaltyRow[] => {
    if (!bank.mortgagePlans.length) return [{ bank: bank.bankName, plan: null, note: MISSING_TEXT[bank.mortgagePlansMissingReason ?? ''] ?? '沒有整理出比率，請看原文', years: Array.from({ length: count }, () => '－') }]
    return bank.mortgagePlans.flatMap(({ planName, tiers }) => [...new Set(tiers.map(tier => `${tier.trigger} ${tier.base}`))].map((key) => {
      const own = tiers.filter(tier => `${tier.trigger} ${tier.base}` === key)
      return {
        bank: bank.bankName,
        plan: planName,
        note: planNote(own[0]!, own),
        years: Array.from({ length: count }, (_, year) => {
          const rates = own.filter(tier => tier.ratePct > 0 && tier.fromMonth <= (year + 1) * 12 && (tier.toMonth ?? Infinity) > year * 12).map(tier => `${tier.ratePct}%`)
          return rates.join('／') || '不收'
        })
      }
    }))
  })
}

export function penaltyAnswer(data: PrepaymentPenalties | null | undefined): string {
  if (!data) return ''
  const banks = data.entries.filter(bank => bank.mortgagePlans.length).length
  const first = chargedTiers(data).filter(tier => tier.fromMonth === 1).map(tier => tier.ratePct)
  if (!banks || !first.length) return ''
  const countOf = (rate: number) => first.filter(value => value === rate).length
  const common = [...new Set(first)].sort((a, b) => countOf(b) - countOf(a))[0]
  return `${banks} 家銀行有寫比率：第一年收 ${Math.min(...first)}% 到 ${Math.max(...first)}%，最多的是 ${common}%，滿 ${penaltyYears(data)} 年就不收。${data.asOf ? `這是 ${data.asOf} 的條款，` : ''}以你的契約為準。`
}
