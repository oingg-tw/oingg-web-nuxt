// 圖上的數字：都在 shared/data/company.json，scripts/company/make.mjs 做的
import data from '../../../shared/data/company.json' with { type: 'json' }

export const { dividends, inflation, rents } = data

export const COLORS = { ink: '#8b6820', soft: '#e3d5b4', rule: '#e6dfd2', muted: '#66686d', steps: ['#eadab3', '#d2b87c', '#b08d4c', '#7d5c17'] }
export const f1 = (v: number) => +v.toFixed(1)
export const monthOf = (period: string) => period.split('-').map(Number) as [number, number]

// 安盈選貸的例子：600 萬元、2.6%、20 年，每一年繳的錢裡利息和本金各多少
export const loan = (() => {
  const principal = 6e6
  const rate = 0.026 / 12
  const pay = (principal * rate) / (1 - (1 + rate) ** -240)
  const rows: number[] = []
  let left = principal
  for (let y = 0; y < 20; y++) {
    let interest = 0
    for (let m = 0; m < 12; m++) {
      const i = left * rate
      interest += i
      left -= pay - i
    }
    rows.push(interest / pay / 12)
  }
  return { rows, interest: Math.round((pay * 240 - principal) / 1e4) }
})()
