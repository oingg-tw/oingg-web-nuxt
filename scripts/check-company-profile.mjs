// 個股基本資料的寫法（app/utils/company-profile.ts）：上市櫃滿幾年、負責人一人一行怎麼寫、officers 與舊字串欄怎麼選
// Run: node scripts/check-company-profile.mjs
import assert from 'node:assert/strict'
import { formatMoney, groupThousands } from '../shared/utils/number-format.ts'
import { nullReasonShortText, nullReasonTitle } from '../app/utils/metric-null-reason.ts'
// keyManagementAnswer、staffPay* 用自動匯入的這幾支（同 check-http-error.mjs 頂替 Nitro 的自動匯入）
Object.assign(globalThis, { formatMoney, groupThousands, nullReasonShortText, nullReasonTitle })
const { companyDatesText, leftDate, fullYears, officerText, officersOf, websiteHref, keyManagementAnswer, keyManagementYears, staffPayYears, staffPayAnswer, staffPayGenderText, staffPayCell, meetingText, DIVIDEND_FREQUENCY_TEXT } = await import('../app/utils/company-profile.ts')

// 滿幾年：還沒到週年要少一年；日期在今天之後或讀不懂是 null
assert.equal(fullYears('1994-09-05', '2026-11-08'), 32)
assert.equal(fullYears('1987-02-21', '2026-11-08'), 39)
assert.equal(fullYears('2001-12-19', '2026-11-08'), 24)
assert.equal(fullYears('2001-11-08', '2026-11-08'), 25)
assert.equal(fullYears('2026-11-09', '2026-11-08'), null)
assert.equal(fullYears(null, '2026-11-08'), null)
assert.equal(fullYears('1994/09/05', '2026-11-08'), null)

// 離開市場的公司：年數不算到今天，寫離開的那一年；只公告、還沒生效的照舊
const dates = { market: 'rotc', establishedDate: '2020-02-26', listingDate: '2024-06-19' }
assert.equal(companyDatesText(dates, '2026-12-23', null), '2020 年成立、2024 年登錄興櫃，已經登錄 2 年')
assert.equal(companyDatesText(dates, '2026-12-23', leftDate({ status: 'effective', date: '2026-12-15' })), '2020 年成立、2024 年登錄興櫃、2026 年終止興櫃買賣')
assert.equal(leftDate({ status: 'announced', date: '2027-01-15' }), null)

// 一個人：職稱跟角色不同才括號、代理標出來、法人董事寫代表人附法人全名、法人沒寫代表人只寫法人
const person = (role, name, extra = {}) => ({ role, name, title: null, isActing: false, corporationName: null, ...extra })
assert.equal(officerText(person('general_manager', '魏哲家', { title: '總裁' })), '魏哲家（總裁）')
assert.equal(officerText(person('chairman', '魏哲家', { title: '董事長' })), '魏哲家')
assert.equal(officerText(person('general_manager', '王小明', { isActing: true, title: '總裁' })), '王小明（代理，總裁）')
assert.equal(officerText(person('chairman', '蔡明興', { corporationName: '富邦金融控股股份有限公司' })), '蔡明興（富邦金融控股股份有限公司代表人）')
assert.equal(officerText(person('chairman', null, { corporationName: '某某投資股份有限公司' })), '某某投資股份有限公司')

// 同角色多人用頓號接；那個角色沒有人、或 officers 是 [] 是 null（2026-11-16 起不讀舊的字串欄）
const split = { officers: [person('general_manager', '游步東'), person('general_manager', '謝兵')] }
assert.equal(officersOf(split, 'general_manager'), '游步東、謝兵')
assert.equal(officersOf(split, 'chairman'), null)
assert.equal(officersOf({ officers: [] }, 'chairman'), null)

// 公司網站：只有 http(s):// 開頭的完整網址才是連結；數據中台現在給的 tsmc.com 不補 https://（交給數據中台），javascript: 擋掉
assert.equal(websiteHref('https://www.tsmc.com'), 'https://www.tsmc.com')
assert.equal(websiteHref('http://www.morn-sun.com.tw/'), 'http://www.morn-sun.com.tw/')
assert.equal(websiteHref('tsmc.com'), undefined)
assert.equal(websiteHref('javascript:alert(1)'), undefined)
assert.equal(websiteHref('https://a.com b.com'), undefined)
assert.equal(websiteHref(null), undefined)


// 主要管理階層薪酬（2026-11-22）：2330 的 2025 年（DEV 實測，千元）；虧損年度沒有占比；金控沒有附註（全部 missing_input）就沒有這一段
const kmEntry = (fiscalYear, compensation, shareBased, ratio, reason = null) => ({ fiscalYear, fiscalQuarter: 4, values: {
  keyManagementCompensation: compensation === null ? { value: null, nullReason: 'missing_input' } : { value: compensation, nullReason: null },
  keyManagementShareBasedPayment: { value: shareBased, nullReason: null },
  keyManagementCompensationToNetIncome: { value: ratio, nullReason: reason }
} })
const kmYears = keyManagementYears([kmEntry(2024, 5808770, 1357432, 0.5), kmEntry(2025, 9224363, 3888675, 0.54)])
assert.deepEqual(kmYears.map(year => year.fiscalYear), [2025, 2024])
assert.equal(keyManagementAnswer(kmYears), '2025 年主要管理階層薪酬 92.24億元，占稅後淨利 0.54%；其中股份基礎給付 38.89億元。')
assert.equal(keyManagementAnswer(keyManagementYears([kmEntry(2025, 2669030, 0, null, 'zero_or_negative_denominator')])), '2025 年主要管理階層薪酬 26.69億元。')
assert.equal(keyManagementAnswer(keyManagementYears([kmEntry(2025, null, null, null, 'missing_input')])), null)
// 員工一年領多少（2026-12-13）：2330、2634 的 DEV 實測（元）。中位數 2018 年度起才有（not_in_filing_format 寫不適用）；跟前一年比只比相鄰的年度；
// 頭尾沒申報的年度不列、中間缺的留著寫未申報（句子不是財報那一句）；沒申報的公司一筆都沒有就沒有這一段
const payEntry = (fiscalYear, count, mean, median, reason = null) => ({ fiscalYear, fiscalQuarter: 4, values: {
  nonManagerialEmployeeCount: count === null ? { value: null, nullReason: reason } : { value: count, nullReason: null },
  nonManagerialEmployeeSalaryMean: mean === null ? { value: null, nullReason: reason } : { value: mean, nullReason: null },
  nonManagerialEmployeeSalaryMedian: median === null ? { value: null, nullReason: reason ?? 'not_in_filing_format' } : { value: median, nullReason: null }
} })
const pay = staffPayYears([payEntry(2018, 42605, 2009000, null), payEntry(2024, 68647, 3391000, 2645000), payEntry(2025, 74988, 4072000, 3162000)])
assert.deepEqual(pay.map(year => year.fiscalYear), [2025, 2024, 2018])
assert.equal(staffPayAnswer(pay), '2025 年非主管全時員工 74,988 人，平均薪資 407.2萬元、中位數 316.2萬元；平均比前一年多 20.08%。')
assert.equal(staffPayAnswer(staffPayYears([payEntry(2024, 5239, 1102000, 948000), payEntry(2025, 5122, 981000, 845000)])), '2025 年非主管全時員工 5,122 人，平均薪資 98.1萬元、中位數 84.5萬元；平均比前一年少 10.98%。')
assert.deepEqual(staffPayCell(pay[2].median, true), { text: '不適用', title: '申報格式沒有這一項，所以沒有數字' })
assert.deepEqual(staffPayCell(pay[0].count, false), { text: '74,988', title: undefined })
const gappy = staffPayYears([payEntry(2018, null, null, null, 'unlisted_period'), payEntry(2019, 100, 500000, 450000), payEntry(2020, null, null, null, 'no_filing'), payEntry(2021, 120, 520000, 470000)])
assert.deepEqual(gappy.map(year => year.fiscalYear), [2021, 2020, 2019])
assert.deepEqual(staffPayCell(gappy[1].mean, true), { text: '未申報', title: '這一年沒有申報這份薪資資訊' })
assert.equal(staffPayAnswer(gappy), '2021 年非主管全時員工 120 人，平均薪資 52萬元、中位數 47萬元。')
assert.equal(staffPayAnswer(staffPayYears([])), null)
// 男女各一句（2026-12-15）：數據中台 DEV 的 2025 年度實測（元）。2412 女性比男性高也照寫；沒申報（不必報、113 年度以前）的公司沒有這一句；只有一邊有值就只寫那一邊
const genderEntry = (fiscalYear, male, female) => ({ fiscalYear, fiscalQuarter: 4, values: {
  nonManagerialEmployeeCount: { value: 1000, nullReason: null }, nonManagerialEmployeeSalaryMean: { value: 1000000, nullReason: null },
  nonManagerialMaleEmployeeSalaryMean: { value: male?.[0] ?? null, nullReason: male ? null : 'not_published_by_exchange' },
  nonManagerialMaleEmployeeSalaryMedian: { value: male?.[1] ?? null, nullReason: male ? null : 'not_published_by_exchange' },
  nonManagerialFemaleEmployeeSalaryMean: { value: female?.[0] ?? null, nullReason: female ? null : 'not_published_by_exchange' },
  nonManagerialFemaleEmployeeSalaryMedian: { value: female?.[1] ?? null, nullReason: female ? null : 'not_published_by_exchange' }
} })
assert.equal(staffPayGenderText(staffPayYears([genderEntry(2024, null, null), genderEntry(2025, [4678000, 3666000], [2879000, 2125000])])), '2025 年男性平均 467.8萬元、中位數 366.6萬元；女性平均 287.9萬元、中位數 212.5萬元。')
assert.equal(staffPayGenderText(staffPayYears([genderEntry(2025, [1684000, 1604000], [1730000, 1720000])])), '2025 年男性平均 168.4萬元、中位數 160.4萬元；女性平均 173萬元、中位數 172萬元。')
assert.equal(staffPayGenderText(staffPayYears([genderEntry(2025, null, null)])), null)
assert.equal(staffPayGenderText(staffPayYears([genderEntry(2025, [900000, null], null)])), '2025 年男性平均 90萬元。')
assert.equal(staffPayGenderText(pay), null)
assert.equal(staffPayGenderText([]), null)
// 配息頻率與股東會（2026-11-24）：代碼換中文，不認得的種類只寫日期，沒有是「－」
assert.equal(DIVIDEND_FREQUENCY_TEXT.quarterly, '季配')
assert.equal(DIVIDEND_FREQUENCY_TEXT.semiannual, '半年配')
assert.equal(meetingText({ meetingDate: '2026-06-04', meetingType: 'regular' }), '2026-06-04（常會）')
assert.equal(meetingText({ meetingDate: '2026-12-10', meetingType: 'extraordinary' }), '2026-12-10（臨時會）')
assert.equal(meetingText({ meetingDate: '2026-12-10', meetingType: 'other' }), '2026-12-10')
assert.equal(meetingText(null), '－')
console.log('PASS: company profile')
