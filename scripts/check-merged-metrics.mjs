// 只差年數的普通股指標合成一支（2026-12-09，使用者選「代碼合成一支」、預設 5 年；數據中台 dbff04cd），年數到設定範圍選。
// 舊的 21 支 12-10 已從型錄拿掉（數據中台 f03771fd），舊 id 只剩連結與存檔裡的，由 RENAMED_FIELD_IDS 換成新的。驗：
//   - 成長動能只有「營收複合成長率」一列，沒有「營收 3 年複合成長率」這種
//   - 營收複合成長率的期別是 3年、5年、10年，預設 5年
//   - 舊連結（?f=revenueCagr5y.FY:10~）換成新 id：條件寫「營收複合成長率」「5年」，查詢送 revenueCagr.5Y_FY
// Run: 本機 dev（:3000）開著，node scripts/check-merged-metrics.mjs（BASE= 換伺服器）
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label, detail = '') => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? `（${detail}）` : ''}`); if (!cond) failures++ }

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const queries = []
page.on('request', (request) => {
  if (request.method() === 'POST' && /\/api\/core\/screener(\/presets\/[^/]+\/run)?$/.test(new URL(request.url()).pathname)) queries.push(request.postData() ?? '')
})

const open = async (path) => {
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.waitForTimeout(3000)
}

await open('/screener/common?f=livePbRatio.EOD:~1&f=piotroskiFScore.Q:7~&f=market.EOD:sii,otc')
await page.locator('.screener-shell__setup .screener-filters__add-slot:visible').first().click()
await page.waitForTimeout(600)
await page.getByRole('textbox', { name: '搜尋指標名稱' }).fill('營收')
await page.waitForTimeout(500)
const hits = (await page.locator('.indicator-dialog__item, .indicator-dialog__metric').allInnerTexts()).map(text => text.trim().split('\n')[0])
check(hits.includes('營收複合成長率'), '搜「營收」找得到「營收複合成長率」', hits.join('、'))
check(!hits.some(text => /營收 ?\d+ ?年複合成長率/.test(text)), '沒有「營收 3 年複合成長率」這種一個年數一列的', hits.join('、'))
await page.locator('.indicator-dialog__item, .indicator-dialog__metric').filter({ hasText: /^營收複合成長率/ }).first().click()
await page.waitForTimeout(800)
const periods = await page.locator('.range-editor__periods .el-radio-button').allInnerTexts()
check(periods.join('、') === '3年、5年、10年', '營收複合成長率的期別', periods.join('、'))
check((await page.locator('.range-editor__periods .el-radio-button.is-active').allInnerTexts()).join() === '5年', '預設 5年')
await page.keyboard.press('Escape')

queries.length = 0
await open('/screener/common?f=revenueCagr5y.FY:10~')
const pills = (await page.locator('.screener-shell__setup .condition-pill:visible').allInnerTexts()).map(text => text.replace(/\s+/g, ' '))
check(pills.some(text => text.includes('營收複合成長率') && text.includes('5年')), '舊連結的條件寫「營收複合成長率」「5年」', pills.join(' ｜ '))
check(queries.some(body => body.includes('revenueCagr.5Y_FY')) && !queries.some(body => body.includes('revenueCagr5y')), '查詢送新 id revenueCagr.5Y_FY', queries.map(body => body.slice(0, 120)).join(' ／ '))
check(!decodeURIComponent(page.url()).includes('revenueCagr5y'), '網址換成新 id', decodeURIComponent(page.url()).replace(base, ''))

// 保障倍數的近 3 年、近 5 年併進保障倍數那一頁（2026-12-09，使用者：「併進保障倍數那一頁」）：舊網址 301 過去，圖的期別多了 3年、5年、10年，
// 選 3年畫的是一年一點、軸上只寫年
const redirect = await fetch(`${base}/stock/2330/dividend-coverage-ratio-3y`, { redirect: 'manual' })
check(redirect.status === 301 && (redirect.headers.get('location') ?? '').endsWith('/stock/2330/dividend-coverage-ratio'), '近 3 年的舊網址 301 到保障倍數那一頁', `${redirect.status} ${redirect.headers.get('location')}`)
await page.goto(`${base}/stock/2330/dividend-coverage-ratio`, { waitUntil: 'networkidle', timeout: 180000 })
const switcher = page.getByRole('radiogroup', { name: '期別' }).first()
await switcher.waitFor({ timeout: 30000 })
const options = (await switcher.locator('.el-radio-button').allInnerTexts()).map(text => text.trim())
check(options.join('、') === '近四季、年度、3年、5年、10年', '保障倍數的期別：近四季、年度、3年、5年、10年', options.join('、'))
await switcher.locator('.el-radio-button', { hasText: /^3年$/ }).click()
await page.waitForTimeout(2500)
// 表格只畫頁面預設的年度；圖換成 3年之後，提示框與軸都照年寫（isAnnualTimeframe）。軸的字畫在 canvas 裡讀不到，讀最右邊那根的提示框
const chart = switcher.locator('xpath=ancestor::div[contains(concat(" ",@class," ")," el-card ")][1]').locator('[_echarts_instance_]').first()
const box = await chart.boundingBox()
await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.6)
await page.waitForTimeout(600)
const tip = await page.evaluate(() => [...document.querySelectorAll('body > div')].filter(d => d.style.zIndex === '9999999' && d.offsetWidth && getComputedStyle(d).display !== 'none').map(d => d.innerText).join(' '))
check(/\b20\d\d\b/.test(tip) && !/Q\d/.test(tip), '3年的圖一年一點，提示框寫年不寫季', tip.replace(/\s+/g, ' ').slice(0, 80))

await browser.close()
console.log(failures ? `\nFAIL ${failures}` : '\nALL PASS')
process.exit(failures ? 1 : 0)
