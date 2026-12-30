// 評估房貸利率兩支端點的假回應，給 check-loan-rates.mjs 與 check-loan-pages.mjs；數字是編的，不要拿去畫在頁面上。
// SAMPLE_RATES 是聯徵中心官網那一支（GET /loans/home-purchase-loan-rates），OPEN_RATES 是它下架時退回的開放資料（GET /loans/new-mortgage-rates）
const average = (averageRatePct, sampleCount) => ({ sampleCount, averageRatePct, averageRatePctNullReason: averageRatePct === null ? 'insufficient_samples' : null })
const group = (code, name, averageRatePct, countyCode = null, sampleCount = averageRatePct === null ? null : 900) => ({ code, name, countyCode, ...average(averageRatePct, sampleCount) })
const factor = (name, averageRatePct, groups) => ({ factor: name, ...average(averageRatePct, 40000), groups })
export const SAMPLE_RATES = {
  startYearMonth: '2026-07',
  endYearMonth: '2026-09',
  announcementDate: '2026-12-07',
  overall: average(2.44, 40000),
  factors: [
    factor('county', 2.4, [group('A', '臺北市', 2.36, 'A'), group('F', '新北市', 2.4, 'F'), group('O', '新竹市', 2.38, 'O'), group('Z', '連江縣', null, 'Z')]),
    factor('township', 2.4, [group('65000010', '板橋區', 2.42, 'F', 12), group('65000290', '烏來區', null, 'F'), group('63000010', '松山區', 2.35, 'A')]),
    factor('building_age', 2.42, [group('building_age_0_3', '0～3 年', 2.3), group('building_age_36_over', '超過 36 年', 2.6)]),
    factor('age', 2.44, [group('age_30_35', '30～35 歲', 2.35), group('age_40_45', '40～45 歲', 2.5)]),
    factor('annual_income', 2.42, [group('annual_income_0k_200k', '0～20 萬元', 2.5), group('annual_income_4000k_over', '超過 400 萬元', 2.2)])
  ]
}
const { announcementDate: _, ...shared } = SAMPLE_RATES
export const OPEN_RATES = { ...shared, factors: [factor('county', 2.43, [group('A', '臺北市', 2.43), group('F', '新北市', 2.41)]), factor('age', 2.45, [group('age_40_50', '40～50 歲', 2.51)])] }
