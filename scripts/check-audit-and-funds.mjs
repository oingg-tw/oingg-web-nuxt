// 查核與資金頁（app/utils/audit-and-funds.ts，2026-12-22）：換會計師的判斷、年×季的格子、答句、兩條占比的加總、五年合計。
// 用 DEV 2026-12-22 的 8444、5871、2723 實測值。Run: node scripts/check-audit-and-funds.mjs
import assert from 'node:assert/strict'
import { CASH_SHARE, DEBT_SHARE, accountantChangeText, accountantChanges, auditAndFundsAnswer, flowAnswer, flowCodes, flowYears, officerChangeAnswer, officerChangeRows, officerNoteText, officerRoleText, opinionYears, shortOpinion, withFundShares } from '../app/utils/audit-and-funds.ts'

const wide = String.fromCharCode(0x3000)
const entry = (fiscalYear, fiscalQuarter, opinion, accountants, reportKind = 'review') => ({ fiscalYear, fiscalQuarter, reportKind, opinion, accountants, reviewAuditDate: null })
// 5871：同兩個人，姓名中間有全形空白、順序也相反，不算換；8444：2025 Q1 換了一位
const same = [entry(2026, 3, 'unqualified', [`吳${wide}趙${wide}仁`, `陳${wide}宜${wide}君`]), entry(2026, 2, 'unqualified', ['陳宜君', '吳趙仁'], 'audit')]
assert.deepEqual(accountantChanges(same), [])
const greenRiver = [
  entry(2026, 3, 'going_concern_uncertainty', ['張純怡', '江家齊']), entry(2026, 2, 'going_concern_uncertainty', ['張純怡', '江家齊'], 'audit'),
  entry(2025, 4, 'going_concern_uncertainty', ['張純怡', '江家齊'], 'audit'), entry(2025, 1, 'unqualified', ['張純怡', '江家齊']),
  // 沒有姓名的一期跳過，跟前一個有姓名的比
  entry(2024, 4, 'unqualified', [], 'audit'), entry(2024, 3, 'unqualified', ['江家齊', '趙敏如'])
]
const changes = accountantChanges(greenRiver)
assert.equal(changes.length, 1)
assert.equal(accountantChangeText(changes[0]), 'Q1 起由張純怡、江家齊簽證（原本是江家齊、趙敏如）。')
const years = opinionYears(greenRiver)
assert.deepEqual(years.map(year => [year.year, year.quarters.map(item => item && shortOpinion(item)), year.changes.length]), [
  [2026, [null, '繼續經營疑慮', '繼續經營疑慮', null], 0], [2025, ['無保留', null, null, '繼續經營疑慮'], 1], [2024, [null, null, '無保留', '無保留'], 0]
])
const firm = { name: '冠恆聯合會計師事務所', auditors: ['江家齊', '張純怡'] }
assert.equal(auditAndFundsAnswer(greenRiver, firm), '2026 Q3 由冠恆聯合會計師事務所核閱，意見是「繼續經營有重大不確定性」；2024 年以來換過 1 次簽證會計師。')
// 基本資料的事務所是現在那一家：姓名對不上最近一期，就寫姓名不寫事務所
assert.equal(auditAndFundsAnswer(same, { name: '別家事務所', auditors: ['甲', '乙'] }), '2026 Q3 由會計師吳趙仁、陳宜君核閱，意見是「無保留」；2026 年以來沒有換過簽證會計師。')
assert.equal(auditAndFundsAnswer([entry(2026, 3, null, [])], firm), null)
// 核閱報告叫無法作成結論，查核報告才是無法表示意見
assert.equal(shortOpinion(entry(2026, 3, 'disclaimer_of_opinion', [])), '無法作成結論')
assert.equal(shortOpinion(entry(2025, 4, 'disclaimer_of_opinion', [], 'audit')), '無法表示意見')

const point = (value, nullReason = null) => ({ value, nullReason, knowledgeDate: '2026-11-13', knowledgeDateIsFallback: false })
const balance = { cashToAssetsRatio: point(13.81), currentFinancialAssetsToAssets: point(6.98), shortTermBorrowingsToAssets: point(0), currentPortionOfLongTermDebtToAssets: point(0), longTermBorrowingsToAssets: point(1.59), bondsPayableToAssets: point(0) }
const [sum] = withFundShares([{ fiscalYear: 2026, fiscalQuarter: 3, values: balance }])
assert.equal(sum.values[CASH_SHARE].value.toFixed(2), '20.79')
assert.equal(sum.values[DEBT_SHARE].value.toFixed(2), '1.59')
// 有一項沒有值就不加總，帶那一項的原因
const [missing] = withFundShares([{ fiscalYear: 2026, fiscalQuarter: 3, values: { ...balance, longTermBorrowingsToAssets: point(null, 'missing_input') } }])
assert.deepEqual([missing.values[DEBT_SHARE].value, missing.values[DEBT_SHARE].nullReason], [null, 'missing_input'])

const flow = (fiscalYear, fiscalQuarter, eps, ocfPerShare, dividendPerShare) => ({ fiscalYear, fiscalQuarter, values: { eps: point(eps), ocfPerShare: point(ocfPerShare), fcfPerShare: point(0), dividendPerShare: point(dividendPerShare) } })
const yuan = value => value.toFixed(2)
const rows = flowYears([flow(2024, 4, 3.28, 13.67, 3.5), flow(2025, 1, 9, 9, 9), flow(2025, 4, -2.47, 9.97, 3), flow(2026, 3, 9, 9, 9)])
assert.deepEqual(rows.map(row => row.fiscalYear), [2025, 2024])
assert.equal(flowAnswer(rows, yuan), '2024～2025 年合計，每股賺 0.81 元、收進營業現金 23.64 元、發出現金股利 6.50 元。')
assert.equal(flowAnswer(flowYears([flow(2024, 4, -8.88, 0.82, 0), flow(2025, 4, -10.06, -2.5, 0)]), yuan), '2024～2025 年合計，每股虧 18.94 元、流出營業現金 1.68 元、發出現金股利 0.00 元。')
assert.equal(flowAnswer(rows, yuan, flowCodes(true)), '2024～2025 年合計，每股賺 0.81 元、發出現金股利 6.50 元。')
// 有一年沒有數字的那一項不寫合計
assert.equal(flowAnswer(flowYears([flow(2024, 4, null, 1, 0), flow(2025, 4, 1, 1, 0)]), yuan), '2024～2025 年合計，收進營業現金 2.00 元、發出現金股利 0.00 元。')

// 主管異動：同一天同一職務併成一筆，寫得出原因的為準；不認得的職務不列
const officer = (announcementDate, role, changeReason = null, hasSuccessor = null) => ({ announcementDate, role, changeReason, hasSuccessor })
const officerRows = officerChangeRows([officer('2024-06-04', 'chairman'), officer('2024-06-04', 'chairman', 'retirement', true), officer('2024-06-04', 'spokesperson'), officer('2023-12-19', 'chairman'), officer('2022-07-01', 'general_manager', 'personal', false)])
assert.deepEqual(officerRows, [officer('2024-06-04', 'chairman', 'retirement', true), officer('2022-07-01', 'general_manager', 'personal', false)])
assert.equal(officerChangeAnswer(officerRows, '2008-01-02', '台積電'), '最近一次是 2024-06-04 公告的董事長異動（退休）。2008 年以來公告過 2 次。')
assert.equal(officerChangeAnswer(officerRows.slice(1), '2008-01-02', '台泥'), '最近一次是 2022-07-01 公告的總經理異動（個人因素），公告時還沒有接任的人。2008 年以來公告過 1 次。')
assert.equal(officerChangeAnswer([officer('2024-11-11', 'financial_officer', 'reassignment', true), officer('2024-11-11', 'accounting_officer', 'personal', false)], '2008-01-02', '台泥'), '最近一次是 2024-11-11 公告的財務主管、會計主管異動，公告時會計主管還沒有接任的人。2008 年以來公告過 2 次。')
assert.equal(officerChangeAnswer([], '2008-01-02', '台泥'), '2008 年以來查不到台泥更換董事長、總經理或財務、會計、內部稽核主管的公告。')
assert.deepEqual(officerRows.map(row => [officerRoleText(row), officerNoteText(row)]), [['董事長', '退休'], ['總經理', '個人因素；公告時還沒有接任的人']])
console.log('PASS: audit and funds')
