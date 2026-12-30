// 評估房貸利率那支端點的假回應，給 check-loan-rates.mjs 與 check-loan-pages.mjs；數字是編的，不要拿去畫在頁面上
const group = (code, averageRatePct, rest = {}) => ({ code, sampleCount: averageRatePct === null ? 6 : 900, averageRatePct, averageLoanToValuePct: averageRatePct === null ? null : 70, ...rest })
export const SAMPLE_RATES = {
  period: '2026 Q3',
  overall: { sampleCount: 40000, averageRatePct: 2.4, averageLoanToValuePct: 71 },
  factors: [
    { factor: 'county', groups: [group('A', 2.36, { name: '臺北市' }), group('F', 2.4, { name: '新北市' })] },
    { factor: 'township', groups: [group('65000010', null, { name: '板橋區', countyCode: 'F' }), group('63000010', 2.35, { name: '松山區', countyCode: 'A' })] },
    { factor: 'building_type', groups: [group('elevator_building', 2.35, { name: '電梯大廈' }), group('studio', 2.55, { name: '套房' })] },
    { factor: 'building_age', groups: [group('0', 2.3, { from: 0, to: 3, averageLoanToValuePct: 75 }), group('3', 2.45, { from: 3, to: 36 }), group('36', 2.6, { from: 36, to: null, averageLoanToValuePct: 65 })] },
    { factor: 'age', groups: [group('20', 2.28, { from: 20, to: 30 }), group('30', 2.31, { from: 30, to: 40 }), group('40', 2.47, { from: 40, to: null })] },
    { factor: 'annual_income', groups: [group('0', 2.5, { from: 0, to: 200 }), group('200', 2.2, { from: 200, to: null })] }
  ]
}
