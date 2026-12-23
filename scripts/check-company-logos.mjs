// 結果表名稱旁的公司 logo（2026-12-23，使用者：「篩選結果可以在個股名稱旁邊上公司logo嗎」）：普通股、特別股有，ETF 沒有；沒有 logo 的公司留白、
// 名稱照樣對齊；對照表晚到不動版面；讀不到時表格照樣畫、不跳提示。Run: 本機 dev（:3000）開著，node scripts/check-company-logos.mjs（BASE= 換伺服器）
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label, detail = '') => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? `（${detail}）` : ''}`); if (!cond) failures++ }

const tiles = await (await fetch(`${base}/api/company-logos`)).json()
check(Object.keys(tiles.files).length > 1500 && tiles.files['2330'] && !tiles.files['0050'], '對照表有全部公司、沒有 ETF', `${Object.keys(tiles.files).length} 家`)
check(tiles.dark.every(code => tiles.files[code]), '墊深底的都在對照表裡', `${tiles.dark.length} 家`)

const browser = await chromium.launch()
const LIST = '/screener/common?f=marketCapRank.EOD:~50'
// delay：對照表晚幾毫秒到；'fail'＝讀不到
async function open(path, width, delay = 0) {
  const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage()
  await page.route('**/api/company-logos', async (route) => {
    if (delay === 'fail') return route.fulfill({ status: 502, body: '{}' })
    await new Promise(resolve => setTimeout(resolve, delay))
    await route.continue()
  })
  await page.goto(base + path, { waitUntil: 'load', timeout: 180000 })
  await page.locator(width < 700 ? '.smt-card' : '.el-table__row').first().waitFor({ timeout: 60000 })
  return page
}
const names = page => page.evaluate(() => [...document.querySelectorAll('.el-table__row')].map((row) => {
  const link = row.querySelector('.screener-result-table__name-link'); const box = link.getBoundingClientRect(); const img = row.querySelector('.smt-logo img')
  return { x: Math.round(box.x), y: Math.round(box.y + scrollY), height: Math.round(row.getBoundingClientRect().height), logo: !!img, broken: !!img && img.complete && !img.naturalWidth }
}))
const same = values => new Set(values).size === 1

const desk = await open(LIST, 1440, 2500)
const before = await names(desk)
await desk.locator('.smt-logo img').first().waitFor({ timeout: 15000 })
await desk.waitForTimeout(1500)
const after = await names(desk)
check(after.filter(row => row.logo).length > after.length / 2, '普通股的名稱旁有 logo', `${after.filter(row => row.logo).length}／${after.length}`)
check(!after.some(row => row.broken), '沒有破圖')
check(same(after.map(row => row.x)), '有沒有 logo，名稱都對齊')
check(same(after.slice(0, -1).map(row => row.height)), '每一列一樣高（最後一列沒有底線，不算）', `${after[0].height}px`)
check(before.length === after.length && before.every((row, index) => row.x === after[index].x && row.y === after[index].y), '對照表晚到，名稱不動')

for (const width of [375, 320]) {
  const cards = await open(LIST, width)
  await cards.locator('.smt-logo--card img').first().waitFor({ timeout: 15000 })
  const heads = await cards.evaluate(() => [...document.querySelectorAll('.smt-card__head')].map(head => ({ height: Math.round(head.getBoundingClientRect().height), logo: !!head.querySelector('.smt-logo') })))
  check(heads.some(head => head.logo) && same(heads.map(head => head.height)), `${width} 卡片的標題列有沒有 logo 都一樣高`, `${heads[0].height}px`)
  check(await cards.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} 不會左右捲`)
}

const failed = await open(LIST, 1440, 'fail')
await failed.waitForTimeout(1500)
check((await names(failed)).length > 0 && await failed.locator('.smt-logo img').count() === 0, '讀不到時表格照樣畫、名稱旁留白')
check(await failed.locator('.el-message, .el-notification').count() === 0, '讀不到不跳提示')

const preferred = await open('/screener/preferred', 1440)
await preferred.locator('.smt-logo img').first().waitFor({ timeout: 15000 }).catch(() => {})
check(await preferred.locator('.smt-logo img').count() > 0, '特別股畫發行公司的 logo')
const etf = await open('/screener/etf', 1440).catch(() => null)
check(!!etf && await etf.locator('.smt-logo').count() === 0, 'ETF 不畫 logo，也不留位置')

await browser.close()
console.log(failures ? `\nFAIL ${failures}` : '\nALL PASS')
process.exit(failures ? 1 : 0)
