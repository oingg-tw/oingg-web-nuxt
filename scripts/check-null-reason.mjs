// 圖上的空白期別（app/utils/metric-null-reason.ts 的 semiannualWindowNote、app/utils/metric-history-points.ts 的 trimEmptyEnds）：
// 近四季跨到只申報半年報那一年時提示框寫的原因，與頭尾修掉、中間留著
// Run: node scripts/check-null-reason.mjs
import assert from 'node:assert/strict'
import { NULL_REASON_LABELS, mergedPeriodNotesText, nonPositiveBaseAnswer, nullReasonBrief, nullReasonShortText, nullReasonTitle, nullValueAnswer, periodNoteList, periodNotesText, periodNoteText, semiannualWindowNote, screenerNullText, tableRemarks, yearAgoNoteText } from '../app/utils/metric-null-reason.ts'
import { historyTableText, metricCellText, monthlyTableRows, trimEmptyEnds, undisclosedQuarter } from '../app/utils/metric-history-points.ts'
import { withPeriodFacts } from '../shared/utils/metrics-history.ts'

// 每月一列的歷史表：最近 5 年、新的在上；跨年、中間少一個月、不滿 5 年、沒有資料
{
  const months = Array.from({ length: 132 }, (_, i) => `${2016 + Math.floor((i + 11) / 12)}-${String((i + 11) % 12 + 1).padStart(2, '0')}`)
  const rows = monthlyTableRows(months, month => month)
  assert.deepEqual([months.at(-1), rows.length, rows[0], rows.at(-1)], ['2027-11', 60, '2027-11', '2022-12'])
  assert.equal(monthlyTableRows(months.filter(month => month !== '2025-03'), month => month).length, 59)
  assert.deepEqual([monthlyTableRows(months.slice(-3), month => month).length, monthlyTableRows([], month => month)], [3, []])
}

// 只在半年報揭露的資本適足率：Q1、Q3 沒有值整期拿掉，有值照留；其他指標的空季照舊是缺口
const car = (quarter, value) => ({ fiscalQuarter: quarter, values: { bankCarRatio: { value, nullReason: value === null ? 'missing_input' : null } } })
assert.equal(undisclosedQuarter('bankCarRatio', car(1, null)), true)
assert.equal(undisclosedQuarter('bankCarRatio', car(3, null)), true)
assert.equal(undisclosedQuarter('bankCarRatio', car(2, null)), false)
assert.equal(undisclosedQuarter('bankCarRatio', car(3, 14.2)), false)
assert.equal(undisclosedQuarter('roe', { fiscalQuarter: 1, values: { roe: { value: null, nullReason: 'missing_input' } } }), false)

const codes = ['roe', 'netProfitMargin']
const entry = (fiscalYear, fiscalQuarter, value, nullReason = null) => ({ fiscalYear, fiscalQuarter, values: Object.fromEntries(codes.map(code => [code, { value, nullReason }])) })
// 3158：2023 年只申報半年報（單季序列的 Q2、Q4 標 semiannual_only），2024 年起季報
const quarterly = [entry(2023, 2, null, 'semiannual_only'), entry(2023, 4, null, 'semiannual_only'), entry(2024, 1, 3.58), entry(2024, 2, 12), entry(2024, 3, 7.36)]
const gap = (year, quarter, reason = 'semiannual_window') => entry(year, quarter, null, reason)
assert.equal(semiannualWindowNote(gap(2024, 1), quarterly, codes), '2023 年只申報半年報，這一季的近四季算不出來（單季看得到）')
assert.equal(semiannualWindowNote(gap(2024, 3), quarterly, codes), '2023 年只申報半年報，這一季的近四季算不出來（單季看得到）')
// 單季也沒有就不說看得到
assert.equal(semiannualWindowNote(gap(2024, 1), quarterly.slice(0, 2), codes), '2023 年只申報半年報，這一季的近四季算不出來')
// 有值、別的原因、第二四季（半年報算得出來）、只空一項：都不寫
assert.equal(semiannualWindowNote(entry(2024, 2, 31.87), quarterly, codes), undefined)
assert.equal(semiannualWindowNote(gap(2024, 1, 'zero_or_negative_denominator'), quarterly, codes), undefined)
assert.equal(semiannualWindowNote(gap(2024, 2), quarterly, codes), undefined)
assert.equal(semiannualWindowNote({ ...gap(2024, 1), values: { ...gap(2024, 1).values, roe: { value: 25, nullReason: null } } }, quarterly, codes), undefined)
// 前一年是季報、單季序列認不出年份：照原因碼的那一句
assert.equal(semiannualWindowNote(gap(2025, 1), quarterly, codes), NULL_REASON_LABELS.semiannual_window)
// insufficient_history 不再推成這個原因（11/21 全歷史重算後數據中台每一期都給 semiannual_window，2026-11-25 拿掉後備）
assert.equal(semiannualWindowNote(gap(2024, 1, 'insufficient_history'), quarterly, codes), undefined)

// 數據中台的原因碼 semiannual_window：有一支標了就算
assert.equal(semiannualWindowNote(gap(2024, 1, 'semiannual_window'), quarterly, codes), '2023 年只申報半年報，這一季的近四季算不出來（單季看得到）')
assert.equal(semiannualWindowNote({ ...gap(2024, 3), values: { ...gap(2024, 3).values, roe: { value: null, nullReason: 'semiannual_window' } } }, quarterly, codes), '2023 年只申報半年報，這一季的近四季算不出來（單季看得到）')
// 有一支是新原因碼、另一支是別的原因（例如只看資產負債表的那支）：整期都沒值，照樣寫；全是別的原因就不寫
assert.equal(semiannualWindowNote({ ...gap(2024, 1, 'semiannual_window'), values: { ...gap(2024, 1, 'semiannual_window').values, netProfitMargin: { value: null, nullReason: 'missing_input' } } }, quarterly, codes), '2023 年只申報半年報，這一季的近四季算不出來（單季看得到）')
assert.equal(semiannualWindowNote(gap(2024, 1, 'missing_input'), quarterly, codes), undefined)
// 單季序列只有一支標了（另一支是資產負債表類、照樣有值）也認得出年份
const oneMarked = [{ fiscalYear: 2023, fiscalQuarter: 2, values: { roe: { value: null, nullReason: 'semiannual_only' }, netProfitMargin: { value: 1.4, nullReason: null } } }, { fiscalYear: 2023, fiscalQuarter: 4, values: { roe: { value: null, nullReason: 'semiannual_only' }, netProfitMargin: { value: 1.5, nullReason: null } } }]
assert.equal(semiannualWindowNote(gap(2024, 1), oneMarked, codes), '2023 年只申報半年報，這一季的近四季算不出來')
// 單季序列看不到前一年（例如序列太短）：原因碼照樣寫，只是沒有年份
assert.equal(semiannualWindowNote(gap(2024, 1, 'semiannual_window'), [], codes), NULL_REASON_LABELS.semiannual_window)
// 年中掛牌：2023 只有上半年是半年報（第三季起季報）→ 第一季寫上半年；第三季的近四季只用到下半年，不是這個原因
const midYear = [entry(2023, 2, null, 'semiannual_only'), entry(2023, 3, 5), entry(2023, 4, 6), entry(2024, 1, 4), entry(2024, 3, 7)]
assert.equal(semiannualWindowNote(gap(2024, 1, 'semiannual_window'), midYear, codes), '2023 年上半年只申報半年報，這一季的近四季算不出來（單季看得到）')
assert.equal(semiannualWindowNote(gap(2024, 3, 'insufficient_history'), midYear, codes), undefined)
// 這一期算不出來，不是不適用（semiannual_only 才是不適用）
assert.equal(nullReasonShortText('semiannual_window'), '無法計算')
assert.equal(nullReasonShortText('semiannual_only'), '不適用')

const has = value => value !== null
assert.deepEqual(trimEmptyEnds([null, 1, null, 2, null], has), [1, null, 2])
assert.deepEqual(trimEmptyEnds([null, null], has), [])
// 篩選結果的格子：幾年期的指標歷史不夠長寫「未滿 N 年」，年數從期別開頭或指標代碼結尾讀；其他原因、讀不出年數的不改（照舊「－」）
assert.equal(screenerNullText('roeWeighted5y.FY', 'insufficient_history'), '未滿 5 年')
assert.equal(screenerNullText('beta.5Y_1M', 'insufficient_history'), '未滿 5 年')
assert.equal(screenerNullText('peRatioRiverBand.3Y_1D', 'insufficient_history'), '未滿 3 年')
assert.equal(screenerNullText('holdingDividendGrowthRate.3Y_EOD', 'insufficient_history'), '未滿 3 年')
// 景氣循環度的四支：期別是 EOD，年數照它們要的 8 年
assert.equal(screenerNullText('cyclicalityPercentile.EOD', 'insufficient_history'), '未滿 8 年')
assert.equal(screenerNullText('revenueMarketCorrelation.EOD', 'insufficient_history'), '未滿 8 年')
assert.equal(screenerNullText('cyclicalityPercentile.EOD', 'not_applicable_industry'), null)
assert.equal(screenerNullText('livePriceChangeRate.EOD', 'no_trade'), '無成交')
assert.equal(screenerNullText('exDividendFillDays.EOD', 'ex_dividend_not_filled'), '尚未填權息')
assert.equal(NULL_REASON_LABELS.no_trade, '當天沒有成交')
assert.equal(screenerNullText('epsCagr.5Y_FY', 'zero_or_negative_denominator'), null)
assert.equal(screenerNullText('roe.TTM', 'insufficient_history'), null)
// 興櫃的上市櫃年數（數據中台的 not_listed）：格子寫未上市櫃、短措辭算不適用（結構性），長說明有寫
assert.equal(screenerNullText('listedYears.EOD', 'not_listed'), '未上市櫃')
assert.equal(nullReasonShortText('not_listed'), '不適用')
assert.ok(NULL_REASON_LABELS.not_listed)
// 會計準則還沒生效（數據中台 2026-12-06）：合約負債、合約資產 2018 年前，使用權資產 2019 年前。結構性，格子寫不適用
assert.equal(NULL_REASON_LABELS.standard_not_effective, '當時的會計準則還沒有這個科目')
assert.equal(nullReasonShortText('standard_not_effective'), '不適用')
// 申報格式沒有這項（數據中台 2026-12-13）：應收帳款逾期占比 2013、2018 兩整年。同一類，格子寫不適用；答句塞得進 80 字；篩選格子照舊「－」
assert.equal(nullReasonShortText('not_in_filing_format'), '不適用')
assert.equal(nullValueAnswer('範例', '2018 Q4（單季）', '應收帳款逾期占比', 'not_in_filing_format'), '範例 2018 Q4（單季）的應收帳款逾期占比不適用：申報格式沒有這一項，所以沒有數字。')
assert.equal(screenerNullText('receivablesOverdueRatio.Q', 'not_in_filing_format'), null)

// 每一期的說明（2026-11-21）：數據中台的代碼與參數 → 句子；金額千元；同一句只寫一次；不認得的代碼不寫
assert.equal(periodNoteText({ code: 'large_net_other_income_expenses', amount: 59607, ratioToRevenue: 37.91, operatingMarginAboveGrossMargin: true }), '營業利益含其他收益及費損 5,961萬元（占營收 37.91%），營業利益率因此高過毛利率。')
assert.equal(periodNoteText({ code: 'large_net_other_income_expenses', amount: -77640, ratioToRevenue: null, operatingMarginAboveGrossMargin: false }), '營業利益含其他收益及費損 −7,764萬元。')
assert.equal(periodNoteText({ code: 'operating_expense_not_itemized', reason: 'components_do_not_add_up', unitemizedAmount: -1234 }), '這一期推銷、管理、研發與減損加起來不等於營業費用合計，差 123.4萬元。')
assert.equal(periodNoteText({ code: 'operating_expense_not_itemized', reason: 'total_only', unitemizedAmount: 999 }), '這一期的營業費用只申報合計，拆不出推銷、管理與研發。')
assert.equal(periodNoteText({ code: 'something_new' }), null)
const shared = { code: 'operating_expense_not_itemized', reason: 'financial_industry_format', unitemizedAmount: 624988 }
assert.equal(periodNotesText([{ notes: [shared] }, { notes: [shared] }, null, { notes: [] }]), '銀行、金控、保險與證券的營業費用用另一套科目申報，拆不出推銷、管理與研發。')

// 財報更正、重編與沒申報的期別（數據中台 A 批，2026-11-22）：句子、短措辭，以及 withPeriodFacts 併進格子
assert.equal(periodNoteText({ code: 'financial_report_corrected', announcementDate: '2026-11-16' }), '這一期的財報在 2026-11-16 更正過，數字是更正後的。')
assert.equal(periodNoteText({ code: 'financial_report_restated', announcementDate: '2026-04-02' }), '這一期的財報在 2026-04-02 重編，數字是重編後的。')
assert.equal(periodNoteText({ code: 'monthly_revenue_corrected' }), '這個月的營收更正過，數字是更正後的。')
assert.equal(nullReasonShortText('no_filing'), '未申報')
assert.equal(nullReasonShortText('unsupported_format'), '無法計算')
// 上市的三大法人（not_in_open_data）：我們拿不到，不是算不出來，也不是不適用
assert.equal(nullReasonShortText('not_in_open_data'), '尚無資料')
assert.ok(NULL_REASON_LABELS.not_in_open_data)
// REIT 查不到分配紀錄的那兩段（no_distribution_records）：同樣是沒有紀錄，不是算不出來
assert.equal(nullReasonShortText('no_distribution_records'), '尚無資料')
assert.ok(NULL_REASON_LABELS.no_distribution_records.includes('公開資訊觀測站沒有收錄'))
const cell = value => ({ value, nullReason: null, knowledgeDate: '2026-11-16', knowledgeDateIsFallback: false })
const corrected = { code: 'financial_report_corrected', announcementDate: '2026-11-16' }
const facts = withPeriodFacts(
  [{ fiscalYear: 2025, fiscalQuarter: 1, values: { eps: cell(1), roe: cell(2) } }, { fiscalYear: 2025, fiscalQuarter: 3, values: { eps: cell(3), roe: null }, notes: [corrected] }],
  ['eps', 'roe'],
  [{ fiscalYear: 2024, fiscalQuarter: 4, nullReason: 'no_filing' }, { fiscalYear: 2025, fiscalQuarter: 2, nullReason: 'no_filing' }, { fiscalYear: 2025, fiscalQuarter: 4, nullReason: 'unsupported_format' }]
)
// 回應裡已經有的期別不動（數據中台不會列，以防萬一）；只申報半年報那幾年的第一、三季（semiannual_only）不補：3158 的 2023 年只有 Q2、Q4
assert.equal(withPeriodFacts([{ fiscalYear: 2025, fiscalQuarter: 1, values: { eps: cell(-0.51) } }], ['eps'], [{ fiscalYear: 2025, fiscalQuarter: 1, nullReason: 'unsupported_format' }])[0].values.eps.value, -0.51)
assert.deepEqual(withPeriodFacts([{ fiscalYear: 2023, fiscalQuarter: 2, values: { eps: cell(1) } }, { fiscalYear: 2023, fiscalQuarter: 4, values: { eps: cell(2) } }], ['eps'], [{ fiscalYear: 2023, fiscalQuarter: 3, nullReason: 'semiannual_only' }]).length, 2)
// 財報公告日寫第一次公布的日子，更正過的那一期照舊有更正說明；沒有這個日子的照舊用 knowledgeDate（2026-12-25）
const published = withPeriodFacts([{ fiscalYear: 2016, fiscalQuarter: 4, firstPublishedDate: '2017-03-03', notes: [corrected], values: { eps: cell(1), roe: null } }, { fiscalYear: 2017, fiscalQuarter: 1, firstPublishedDate: null, values: { eps: cell(2) } }], ['eps', 'roe'])
assert.deepEqual([published[0].values.eps.knowledgeDate, published[0].values.eps.notes, published[0].values.roe, published[1].values.eps.knowledgeDate, 'firstPublishedDate' in published[0]], ['2017-03-03', [corrected], null, '2026-11-16', false])
// 比第一期早的不補；中間與最新的補成帶原因的空格；更正接到那一期有值的格子，沒有紀錄的格子照舊是 null
assert.deepEqual(facts.map(entry => `${entry.fiscalYear}Q${entry.fiscalQuarter}`), ['2025Q1', '2025Q2', '2025Q3', '2025Q4'])
assert.equal(nullReasonShortText(facts[1].values.eps.nullReason), '未申報')
assert.equal(periodNotesText([facts[1].values.eps, facts[1].values.roe]), '沒有申報 XBRL 財報，所以沒有數字。')
assert.equal(periodNotesText([facts[2].values.eps, facts[2].values.roe]), '這一期的財報在 2026-11-16 更正過，數字是更正後的。')
assert.equal(facts[2].values.roe, null)
assert.equal(periodNotesText([facts[3].values.eps]), '財報格式還讀不到，所以算不出來。')
assert.equal(periodNotesText([facts[0].values.eps]), '')
// 近四季混到重編前後兩種口徑（數據中台 2026-12-16）：哪幾季還是重編前的、公司從哪一期起重編。只寫在有值的格子；參數不全、併成一列的不寫
const mixed = { code: 'trailing_quarters_before_restatement', quarters: [{ fiscalYear: 2025, fiscalQuarter: 4 }], restatedFrom: { fiscalYear: 2026, fiscalQuarter: 1 } }
const MIXED = '近四季裡的 2025 Q4 還是重編前的數字；公司從 2026 Q1 起重編，沒有公布重編後的 2025 Q4。'
assert.equal(periodNotesText([{ value: 5.97, notes: [mixed] }, { value: 8.36, notes: [mixed] }]), MIXED)
assert.equal(periodNotesText([{ value: null, nullReason: 'missing_input', notes: [mixed] }]), '')
assert.equal(periodNoteText({ ...mixed, quarters: [{ fiscalYear: 2025, fiscalQuarter: 3 }, ...mixed.quarters] }), '近四季裡的 2025 Q3、2025 Q4 還是重編前的數字；公司從 2026 Q1 起重編，沒有公布重編後的 2025 Q3、2025 Q4。')
assert.equal(periodNoteText({ ...mixed, quarters: [] }), null)
assert.equal(periodNoteText({ ...mixed, restatedFrom: undefined }), null)
assert.equal(periodNoteText(mixed, '這幾期'), null)
// 換了會計準則、比較的那一季沒有重編（數據中台 2026-12-27）：照申報的寫、底下說明。沒有數字、參數不全、不認得的準則不寫；原因看不出來就不寫原因
const newStandard = { code: 'accounting_standard_changed', standard: 'ifrs_17' }
assert.equal(periodNotesText([{ value: 10.95, notes: [newStandard] }]), '2026 年起保險合約改用新的會計準則（IFRS\u00A017）。這個數字用到改制前後的財報，兩邊算法不同，跟以前的差距不全是經營造成的。')
assert.equal(periodNotesText([{ value: null, nullReason: 'missing_input', notes: [newStandard] }]), '')
assert.equal(periodNoteText({ code: 'accounting_standard_changed', standard: 'ifrs_99' }), null)
// 歷年表：同一句連著好幾期只寫在最新那一列，寫明哪幾期；中間斷開的各寫各的；更正說的是那一期自己，照舊一列一句；三期少一期也照寫（2881 本益比，2026-12-28）
{
  const row = (label, ...notes) => ({ label, texts: periodNoteList([{ value: 1, notes }]) })
  const CHANGED = periodNoteList([{ value: 1, notes: [newStandard] }])[0], FIXED = periodNoteList([{ value: 1, notes: [corrected] }])[0]
  assert.deepEqual(tableRemarks([row('2026 Q3', newStandard), row('2026 Q2', newStandard, corrected), row('2026 Q1', corrected, newStandard), row('2025 Q4')]),
    ['2026 年起保險合約改用新的會計準則（IFRS\u00A017）。2026 Q1～2026 Q3 的數字用到改制前後的財報，兩邊算法不同，跟以前的差距不全是經營造成的。', FIXED, FIXED, ''])
  assert.deepEqual(tableRemarks([row('2026 Q3', newStandard), row('2026 Q2'), row('2026 Q1', newStandard)]), [CHANGED, '', CHANGED])
  assert.deepEqual(tableRemarks([row('2026 Q2', mixed), row('2026 Q1', mixed)]), ['2026 Q1～2026 Q2 的近四季裡，2025 Q4 還是重編前的數字；公司從 2026 Q1 起重編，沒有公布重編後的 2025 Q4。', ''])
}
const priorAsFiled = { code: 'prior_year_quarter_not_restated', reason: 'reclassification', quarters: [{ fiscalYear: 2024, fiscalQuarter: 4 }] }
assert.equal(periodNoteText(priorAsFiled), '拿來比的 2024 Q4 是原本申報的數字；公司後來重編過（科目改分類），沒有公布重編後的 2024 Q4。')
assert.equal(periodNoteText({ ...priorAsFiled, reason: null }), '拿來比的 2024 Q4 是原本申報的數字；公司後來重編過，沒有公布重編後的 2024 Q4。')
assert.equal(periodNoteText({ ...priorAsFiled, reason: 'amended_accounting_standard' }), '拿來比的 2024 Q4 是原本申報的數字；公司後來重編過（採用修訂後的會計準則），沒有公布重編後的 2024 Q4。')
assert.equal(periodNoteText({ ...priorAsFiled, quarters: undefined }), null)
// 近四季（2465 麗臺 2026 Q1～Q3，數據中台 2026-12-30）：quarters 是從重編後的全年扣掉的那幾季，不寫成「拿來比的」；三列併成一則
{
  const trailing = (...quarters) => ({ code: 'prior_year_quarter_not_restated', reason: 'discontinued_operation', quarters: quarters.map(fiscalQuarter => ({ fiscalYear: 2024, fiscalQuarter })) })
  const WINDOW = '拿來比的前一年近四季，有一部分還是原本申報的數字：公司後來重編了 2024 年全年（部分業務改列停業單位），沒有公布各季重編後的數字。'
  assert.equal(periodNoteText(trailing(1)), WINDOW)
  assert.equal(periodNoteText({ ...trailing(1, 2), reason: null }), WINDOW.replace('（部分業務改列停業單位）', ''))
  const row = (label, ...notes) => ({ label, texts: periodNoteList([{ value: 1, notes }]) })
  assert.deepEqual(tableRemarks([row('2026 Q3', trailing(1, 2, 3)), row('2026 Q2', trailing(1, 2)), row('2026 Q1', trailing(1)), row('2025 Q4', priorAsFiled)]),
    [`2026 Q1～2026 Q3 ${WINDOW}`, '', '', periodNoteText(priorAsFiled)])
}
assert.deepEqual([yearAgoNoteText([newStandard]), yearAgoNoteText([priorAsFiled]), yearAgoNoteText([corrected]), yearAgoNoteText(undefined)], ['（去年用舊會計準則）', '（去年是重編前的數字）', '', ''])
// 月營收的列只有 notes
assert.equal(periodNotesText([{ notes: [{ code: 'monthly_revenue_corrected', announcementDate: '2026-11-20' }] }]), '這個月的營收在 2026-11-20 更正過，數字是更正後的。')

// 哪一格寫哪一則（2026-11-28，2615 萬海：2024Q4 以前的季報只申報營業費用合計）。拆不開的說明只寫在沒有值的那一格：合計有值、不寫
//（每股營業費用的歷年表原本 16 列都帶這一句），成分沒有值、寫；組成圖畫成未拆解的那一根（unsplit）有值也寫
const totalOnly = { code: 'operating_expense_not_itemized', reason: 'total_only', unitemizedAmount: 1651731 }
const notAddUp = amount => ({ code: 'operating_expense_not_itemized', reason: 'components_do_not_add_up', unitemizedAmount: amount })
const missing = (...notes) => ({ value: null, nullReason: 'missing_input', notes })
assert.equal(periodNotesText([{ value: 0.59, notes: [totalOnly, corrected] }]), '這一期的財報在 2026-11-16 更正過，數字是更正後的。')
assert.equal(periodNotesText([missing(totalOnly)]), '這一期的營業費用只申報合計，拆不出推銷、管理與研發。')
assert.equal(periodNotesText([{ value: 0.59, notes: [totalOnly] }, missing(totalOnly)], true), '這一期的營業費用只申報合計，拆不出推銷、管理與研發。')
assert.equal(periodNotesText([{ value: 0.4, notes: [{ code: 'operating_expense_not_itemized', reason: 'other_expense_items', unitemizedAmount: 5000 }] }], true), '這一期的營業費用有推銷、管理、研發以外的其他費用科目（500萬元），拆不完。')
// 更正只寫在有值的格子：沒有數字就沒有「更正後的數字」
assert.equal(periodNotesText([missing(totalOnly, corrected)]), '這一期的營業費用只申報合計，拆不出推銷、管理與研發。')
assert.equal(periodNotesText([missing(corrected)]), '')
// 好幾期併成一列：一句、主詞是幾期、不寫各期的金額與更正日；不是每一期都有的寫其中幾期；只有一期照那一期自己的句子（帶金額）
assert.equal(mergedPeriodNotesText([missing(totalOnly, corrected), missing(totalOnly), missing(totalOnly)]), '這 3 期的營業費用只申報合計，拆不出推銷、管理與研發。')
// 2615 每股管理費用的 2021 Q4～2024 Q4：10 期只申報合計、3 個第四季是加不起來（各帶各的金額），原本接成七句「這一期…」
assert.equal(
  mergedPeriodNotesText([...Array.from({ length: 4 }, () => missing(totalOnly)), missing(notAddUp(2105646)), ...Array.from({ length: 3 }, () => missing(totalOnly)), missing(notAddUp(1192343), corrected), ...Array.from({ length: 3 }, () => missing(totalOnly)), missing(notAddUp(1793103))]),
  '其中 10 期的營業費用只申報合計，拆不出推銷、管理與研發。其中 3 期推銷、管理、研發與減損加起來不等於營業費用合計。'
)
assert.equal(mergedPeriodNotesText([missing(notAddUp(2105646))]), '這一期推銷、管理、研發與減損加起來不等於營業費用合計，差 21.06億元。')
// 單季第四季的原因（數據中台的 earlier_quarters_total_only）：年報有拆、前三季只申報合計。一期與併成一列各一句，金額不寫
const fourthQuarter = { code: 'operating_expense_not_itemized', reason: 'earlier_quarters_total_only', unitemizedAmount: 2105646 }
assert.equal(periodNotesText([missing(fourthQuarter)]), '這一期是第四季單季（全年減前三季累計）：第三季的報表只申報營業費用合計，推不出推銷、管理與研發。')
assert.equal(
  mergedPeriodNotesText([missing(fourthQuarter), ...Array.from({ length: 3 }, () => missing(totalOnly)), missing(fourthQuarter)]),
  '其中 2 期是第四季單季（全年減前三季累計）：第三季的報表只申報營業費用合計，推不出推銷、管理與研發。其中 3 期的營業費用只申報合計，拆不出推銷、管理與研發。'
)
// 沒有主詞的句子（金融業、沒有申報）照舊只寫一次；沒有說明的期別不算在內
assert.equal(mergedPeriodNotesText([missing(shared), missing(shared)]), '銀行、金控、保險與證券的營業費用用另一套科目申報，拆不出推銷、管理與研發。')
assert.equal(mergedPeriodNotesText([{ value: null, nullReason: 'no_filing' }, { value: null, nullReason: 'no_filing' }]), '沒有申報 XBRL 財報，所以沒有數字。')
assert.equal(mergedPeriodNotesText([missing(totalOnly), undefined, missing()], true), '其中 1 期的營業費用只申報合計，拆不出推銷、管理與研發。')

// 指標頁的答句：最新一期沒有數字時說原因，格子的字（無法計算／不適用／未申報）跟表格同一個；不認得的原因、沒有原因、超過 80 字的交回呼叫端
assert.equal(nullValueAnswer('範例', '2025 年（年度）', '盈餘發放率', 'insufficient_history'), '範例 2025 年（年度）的盈餘發放率無法計算：可比較的歷史資料深度不足。')
assert.equal(nullValueAnswer('範例', '2026 Q1（單季）', '每股盈餘', 'semiannual_only'), '範例 2026 Q1（單季）的每股盈餘不適用：興櫃公司只申報半年報，沒有第一、三季的單季財報。')
// 河流圖三頁的基準是零或負的：說是哪個基準；別的原因、別的頁交給 nullValueAnswer
assert.equal(nonPositiveBaseAnswer('連宇', '2026 Q3', '本益比', 'pe', 'zero_or_negative_denominator'), '連宇截至 2026 Q3 的近四季沒有獲利，所以沒有本益比。')
assert.equal(nonPositiveBaseAnswer('範例', '2026 Q3', '股價淨值比', 'pb', 'zero_or_negative_denominator'), '範例 2026 Q3 的淨值是零或負的，所以沒有股價淨值比。')
assert.equal(nonPositiveBaseAnswer('範例', '2026 Q3', '本益比', 'pe', 'missing_input'), null)
assert.equal(nonPositiveBaseAnswer('中傑-KY', '2026 Q3', '本益比', 'pe', 'eps_rounds_to_zero'), '中傑-KY截至 2026 Q3 的近四季每股盈餘不到 0.01 元，所以沒有本益比。')
assert.equal(nullReasonShortText('eps_rounds_to_zero'), '無法計算')
// 複合成長率：負的可能是最近那一年，不說是分母；別的指標照舊
assert.equal(nullValueAnswer('台泥', '2025 年（3年）', '每股盈餘複合成長率', 'zero_or_negative_denominator', 'epsCagr'), '台泥 2025 年（3年）的每股盈餘複合成長率無法計算：最近一年或起算那一年是零或負的。')
assert.equal(nullReasonTitle({ value: null, nullReason: 'zero_or_negative_denominator' }, 'revenueCagr'), '最近一年或起算那一年是零或負的')
assert.equal(nullReasonTitle({ value: null, nullReason: 'zero_or_negative_denominator' }, 'roe'), NULL_REASON_LABELS.zero_or_negative_denominator)
assert.equal(nonPositiveBaseAnswer('範例', '2026 Q3', 'ROE', undefined, 'zero_or_negative_denominator'), null)
assert.equal(nullValueAnswer('範例', '2025 年（年度）', '盈餘發放率', 'no_filing'), '範例 2025 年（年度）的盈餘發放率未申報：沒有申報 XBRL 財報，所以沒有數字。')
assert.equal(nullValueAnswer('範例', '2025 年（年度）', '每股營業利益', 'eps_too_small_to_derive_shares'), null)
// 數據中台後來開的三個原因（2026-12-01、12-09、12-12）：有句子、答句塞得進 80 字，格子照舊無法計算
assert.equal(nullValueAnswer('皇昌', '2026 Q3（近四季）', '自由現金流量', 'reporting_basis_changed'), '皇昌 2026 Q3（近四季）的自由現金流量無法計算：前後財報的編法不一致（例如從個體改成合併，或同一個項目換了分類），數字接不起來。')
assert.equal(nullValueAnswer('長榮航', '2025 Q4（單季）', '每股研究發展費用', 'expenses_not_split_by_function'), '長榮航 2025 Q4（單季）的每股研究發展費用無法計算：財報的營業費用沒有拆成推銷、管理與研發，所以算不出來。')
assert.equal(nullValueAnswer('範例', '2015 Q1（單季）', '每股股利收入', 'not_disclosed'), '範例 2015 Q1（單季）的每股股利收入無法計算：財報沒有揭露這一項。')
assert.equal(nullReasonShortText('not_disclosed'), '無法計算')
assert.equal(nullValueAnswer('範例', '2025 年（年度）', '盈餘發放率', 'a_code_the_site_does_not_know'), null)
assert.equal(nullValueAnswer('範例', '2025 年（年度）', '盈餘發放率', null), null)
// 每一句原因放進最長的指標名稱都還讀得通：只有那一句長的會交回去
for (const [code, reason] of Object.entries(NULL_REASON_LABELS)) {
  const answer = nullValueAnswer('範例', '2026 Q3（近四季）', '營業現金流對淨利比', code)
  assert.ok(answer === null ? reason.length > 40 : answer.endsWith(`：${reason}。`), `${code}: ${answer}`)
}

// 不在掛牌期間（unlisted_period，數據中台 2026-12-03）：格子寫無法計算；原因跟沒有申報一樣寫在那一列底下，好幾期併成一列只寫一次；
// 答句也是同一句。篩選的格子：持有版的幾年期欄位照舊「未滿 N 年」（原本是 insufficient_history），其他欄位照舊是空的
const UNLISTED = '當時公司還沒掛牌或已經下市，沒有股價或股利資料可以算'
const unlisted = { value: null, nullReason: 'unlisted_period' }
assert.equal(NULL_REASON_LABELS.unlisted_period, UNLISTED)
assert.equal(nullReasonShortText('unlisted_period'), '無法計算')
assert.equal(periodNotesText([unlisted]), `${UNLISTED}。`)
assert.equal(mergedPeriodNotesText([unlisted, unlisted, unlisted]), `${UNLISTED}。`)
assert.equal(nullValueAnswer('範例', '2025 年（年度）', '盈餘發放率', 'unlisted_period'), `範例 2025 年（年度）的盈餘發放率無法計算：${UNLISTED}。`)
assert.equal(screenerNullText('holdingDividendGrowthRate.3Y_EOD', 'unlisted_period'), '未滿 3 年')
assert.equal(screenerNullText('dividendPayoutRatio.FY', 'unlisted_period'), null)

// 歷史表的答句：「至」前面是中文字不空格、是英數字才空（2026-12-20）
const span = (from, to) => historyTableText({ shortName: '範例', code: '0000', topic: '現金股利', count: 14, countUnit: '個年度', from, to }).answer
assert.equal(span('2012 年', '2025 年'), '共 14 個年度，涵蓋 2012 年至 2025 年。')
assert.equal(span('2021 Q4', '2026 Q3'), '共 14 個年度，涵蓋 2021 Q4 至 2026 Q3。')

// 數到資料起點的寫「以上」；單位在欄名上的格子空一格（2026-12-25）
Object.assign(globalThis, { formatSignificantDigits: (await import('../shared/utils/number-format.ts')).formatSignificantDigits })
assert.deepEqual([metricCellText({ value: 13, nullReason: null, isLowerBound: true }, '年'), metricCellText({ value: 13, nullReason: null, isLowerBound: true }, ''), metricCellText({ value: 12, nullReason: null }, '年')], ['13年以上', '13 以上', '12年'])
assert.deepEqual(['reporting_basis_changed', 'not_applicable_industry', 'zero_or_negative_denominator', null].map(nullReasonBrief), ['無法計算（前後財報的編法不一致）', '不適用（依產業或財報格式）', '無法計算（分母為零或負值）', nullReasonShortText(null)])
console.log('check-null-reason: ok')
