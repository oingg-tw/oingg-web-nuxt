// ETF 篩選把只差期間的報酬率合成一列（2026-12-09，數據中台的 measureKey／measureDisplayName／window；使用者：「不能等到 選擇數值範圍
// 再來選擇 觀察年份嗎?」）。型錄攔下來換成固定的假資料（10 支報酬率帶這三個屬性，照上游的欄位順序，今年以來排在 5 年後面），驗：
//   - 挑指標：績效表現只有「累積報酬率」「年化報酬率」兩列，沒有「近1年報酬率」這種一個期間一列的；不帶屬性的欄位照舊一列
//   - 設定範圍：累積報酬率的期別照期間排、預設 1年；年化報酬率 3年、5年、10年，預設 5年
//   - 換成 3年、填下限、完成：送出的條件欄位照舊是上游欄位名 return3y（已存的條件、欄位組合不用換）
//   - 下一次股利三欄（2026-12-15）：選條件時不列、新增欄位時列，格子寫日期、中文的種類與最多 4 位小數的金額；成立日兩邊都不列
// Run: 本機 dev（:3000）開著，node scripts/check-etf-measures.mjs（BASE= 換伺服器）
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label, detail = '') => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? `（${detail}）` : ''}`); if (!cond) failures++ }

const measure = (measureKey, measureDisplayName) => (field, label, window) => ({ field, label, kind: 'numeric', unit: '%', measureKey, measureDisplayName, window })
const cumulative = measure('cumulativeReturn', '累積報酬率')
const annualized = measure('annualizedReturn', '年化報酬率')
const CATALOG = {
  categories: [
    { categoryKey: 'size', categoryDisplayName: '規模與資金', fields: [{ field: 'aum', label: '規模', kind: 'numeric', unit: '億元' }] },
    {
      categoryKey: 'basic',
      categoryDisplayName: '基本資料',
      fields: [
        { field: 'establishedYears', label: '成立年數', kind: 'numeric', unit: '年' }, { field: 'establishedDate', label: '成立日', kind: 'date' },
        { field: 'nextDividendEventDate', label: '下一次股利事件日', kind: 'date' },
        { field: 'nextDividendEventKind', label: '下一次股利事件', kind: 'categorical', values: ['exDividend', 'cashPayment'] },
        { field: 'nextDividendCashPerShare', label: '下一次股利每股現金', kind: 'numeric', unit: '元' }
      ]
    },
    {
      categoryKey: 'performance',
      categoryDisplayName: '績效表現',
      fields: [
        cumulative('return3m', '近3月報酬率', '3M'), cumulative('return6m', '近6月報酬率', '6M'), cumulative('return1y', '近1年報酬率', '1Y'),
        cumulative('return3y', '近3年報酬率', '3Y'), cumulative('return5y', '近5年報酬率', '5Y'), cumulative('returnYtd', '今年以來報酬率', 'YTD'),
        cumulative('return10y', '近10年報酬率', '10Y'),
        annualized('annualizedReturn3y', '近3年年化報酬率', '3Y'), annualized('annualizedReturn5y', '近5年年化報酬率', '5Y'), annualized('annualizedReturn10y', '近10年年化報酬率', '10Y'),
        { field: 'trailing12MonthDistributionYieldPct', label: '近12個月配息率', kind: 'numeric', unit: '%' }
      ]
    }
  ]
}

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const queries = []
await page.route('**/api/cached/etf-screener/filters*', route => route.fulfill({ json: CATALOG }))
await page.route('**/api/core/etf-screener', async (route) => {
  if (route.request().method() !== 'POST') return route.continue()
  queries.push(JSON.parse(route.request().postData() ?? '{}'))
  const row = { symbol: '00936', fundName: null, companyName: '範例', issuerName: '', category: null, values: { aum: 100, nextDividendEventDate: '2026-12-15', nextDividendEventKind: 'exDividend', nextDividendCashPerShare: 0.1200001 } }
  return route.fulfill({ json: { count: 1, page: 1, pageSize: 20, totalPages: 1, results: [row] } })
})

await page.goto(`${base}/screener/etf`, { waitUntil: 'networkidle', timeout: 180000 })
await page.waitForTimeout(1500)

async function openCategory(name) {
  await page.locator('.screener-shell__setup .screener-filters__add-slot:visible').first().click()
  await page.waitForTimeout(600)
  await page.locator('.indicator-dialog__category', { hasText: name }).click()
  await page.waitForTimeout(300)
}
const metricLabels = () => page.locator('.indicator-dialog__metric .indicator-dialog__metric-label').allInnerTexts()
const periodOptions = () => page.locator('.range-editor__periods .el-radio-button').allInnerTexts()
const pressedPeriod = async () => (await page.locator('.range-editor__periods .el-radio-button.is-active').allInnerTexts()).join()

await openCategory('績效表現')
const labels = (await metricLabels()).map(text => text.trim())
check(labels.filter(text => text === '累積報酬率').length === 1 && labels.filter(text => text === '年化報酬率').length === 1, '績效表現有「累積報酬率」「年化報酬率」各一列', labels.join('、'))
check(!labels.some(text => /^(近\d+[月年]|今年以來)(年化)?報酬率$/.test(text)), '沒有一個期間一列的報酬率', labels.join('、'))
check(labels.includes('近12個月配息率'), '不帶屬性的欄位照舊一列')

await page.locator('.indicator-dialog__metric', { hasText: '累積報酬率' }).click()
await page.waitForTimeout(800)
check((await periodOptions()).join('、') === '3個月、6個月、今年以來、1年、3年、5年、10年', '累積報酬率的期別照期間排（今年以來在 6個月和 1年之間）', (await periodOptions()).join('、'))
check(await pressedPeriod() === '1年', '累積報酬率預設 1年', await pressedPeriod())
await page.locator('.range-editor__periods .el-radio-button', { hasText: /^3年$/ }).click()
await page.waitForTimeout(300)
await page.locator('.range-editor .el-input-number input').first().fill('5')
await page.getByRole('button', { name: '完成' }).click()
await page.waitForTimeout(1500)
const filters = queries.at(-1)?.filters ?? []
check(filters.some(filter => filter.field === 'return3y' && filter.min === 5), '選 3年送出的是上游欄位名 return3y', JSON.stringify(filters))
check(await page.locator('.screener-shell__setup .condition-pill', { hasText: '累積報酬率' }).count() === 1, '條件膠囊寫「累積報酬率」')

await openCategory('績效表現')
await page.locator('.indicator-dialog__metric', { hasText: '年化報酬率' }).click()
await page.waitForTimeout(800)
check((await periodOptions()).join('、') === '3年、5年、10年', '年化報酬率的期別', (await periodOptions()).join('、'))
check(await pressedPeriod() === '5年', '年化報酬率預設 5年', await pressedPeriod())
await page.keyboard.press('Escape')
await page.waitForTimeout(600)

await openCategory('基本資料')
check((await metricLabels()).join('、') === '成立年數', '選條件時不列日期與下一次股利', (await metricLabels()).join('、'))
await page.keyboard.press('Escape')
await page.goto(`${base}/screener/etf?c=nextDividendEventDate,nextDividendEventKind,nextDividendCashPerShare`, { waitUntil: 'networkidle', timeout: 180000 })
await page.waitForTimeout(1500)
const cells = (await page.locator('.el-table__body tbody tr').first().locator('td').allInnerTexts()).map(text => text.trim())
check(cells.slice(2).join('、') === '2026-12-15、除息、0.12', '格子寫日期、中文的種類、最多 4 位小數', cells.join('、'))
await page.getByRole('button', { name: '欄位設定' }).click()
await page.waitForTimeout(600)
await page.getByRole('button', { name: '＋ 新增欄位' }).click()
await page.waitForTimeout(600)
await page.locator('.indicator-dialog__category', { hasText: '基本資料' }).click()
await page.waitForTimeout(300)
check((await metricLabels()).join('、') === '成立年數、下一次股利事件日、下一次股利事件、下一次股利每股現金', '新增欄位時列下一次股利三欄，不列成立日', (await metricLabels()).join('、'))

await browser.close()
console.log(failures ? `\nFAIL ${failures}` : '\nALL PASS')
process.exit(failures ? 1 : 0)
