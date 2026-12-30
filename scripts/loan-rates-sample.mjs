// 評估房貸利率那支端點（GET /loans/new-mortgage-rates）的假回應，給 check-loan-rates.mjs 與 check-loan-pages.mjs；數字是編的，不要拿去畫在頁面上。
// 鄉鎮、屋齡、年收入端點還沒有，先放著看頁面會不會自己多出那幾格
const group = (code, name, averageRatePct, rest = {}) => ({ code, name, borrowerCount: averageRatePct === null ? 6 : 900, averageRatePct, averageRatePctNullReason: averageRatePct === null ? 'insufficient_samples' : null, ...rest })
const factor = (name, averageRatePct, groups) => ({ factor: name, borrowerCount: 60000, averageRatePct, averageRatePctNullReason: null, groups })
export const SAMPLE_RATES = {
  startYearMonth: '2026-07',
  endYearMonth: '2026-09',
  overall: { borrowerCount: 60000, averageRatePct: 2.44, averageRatePctNullReason: null },
  factors: [
    factor('county', 2.4, [group('A', '臺北市', 2.36), group('F', '新北市', 2.4)]),
    factor('township', 2.4, [group('65000010', '板橋區', null, { countyCode: 'F' }), group('63000010', '松山區', 2.35, { countyCode: 'A' })]),
    factor('building_age', 2.42, [group('0', '3 年以下', 2.3), group('36', '36 年以上', 2.6)]),
    factor('age', 2.44, [group('age_30_40', '30～40 歲', 2.35), group('age_40_50', '40～50 歲', 2.5)]),
    factor('annual_income', 2.42, [group('0', '200 萬元以下', 2.5), group('200', '200 萬元以上', 2.2)])
  ]
}
