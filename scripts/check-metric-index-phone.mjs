// 指標總覽的手機版（2026-12-23，使用者：「指標總覽在手機版的介面看起來髒髒的」，丙）：一次看一類、每一列一樣高、左緣一條；
// 類別在網址裡，從指標頁按返回還在同一類；＋ 按「編輯速覽」才出現；六類的連結都在伺服器的 HTML；電腦版全部列出。
// Run: 本機 dev（:3000）開著，node scripts/check-metric-index-phone.mjs（BASE= 換伺服器；CODE= 換股票）
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://localhost:3000'
const path = `/stock/${process.env.CODE ?? '2330'}/metrics`
let failures = 0
const check = (cond, label, detail = '') => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? `（${detail}）` : ''}`); if (!cond) failures++ }
const ROWS = '.stock-metric-index-page__links tbody tr'

const html = await (await fetch(base + path)).text()
const browser = await chromium.launch()
const desk = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
await desk.goto(base + path, { waitUntil: 'networkidle', timeout: 180000 })
const all = await desk.locator(`${ROWS} a:visible`).evaluateAll(links => links.map(link => link.getAttribute('href')))
check(all.length > 50 && all.every(href => html.includes(`href="${href}"`)), '電腦版全部列出，連結都在伺服器的 HTML', `${all.length} 項`)
check(!all.some(href => href.endsWith('/six-dimensions')), '個股輪廓平常不列')
await desk.locator('.stock-metric-index-page__search input').fill('輪廓')
check(await desk.locator(`${ROWS} a:visible`).evaluateAll(links => links.some(link => link.getAttribute('href').endsWith('/six-dimensions'))), '搜「輪廓」才出現')
await desk.locator('.stock-metric-index-page__search input').fill('')
check(await desk.getByRole('button', { name: '編輯速覽' }).count() === 0 && await desk.locator('.stock-metric-index-page__pin:visible').count() > 0, '電腦版的釘選鈕一直都在')

for (const width of [375, 360]) {
  const context = await browser.newContext({ viewport: { width, height: 812 }, hasTouch: true, isMobile: true })
  // 已經回答過 Cookie 同意：測試站的橫幅蓋住按鈕時，Playwright 會自己捲畫面
  await context.addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
  const page = await context.newPage()
  await page.goto(base + path, { waitUntil: 'networkidle', timeout: 180000 })
  const chips = page.locator('.hub-chip-list .hub-chip')
  const seen = []; const heights = new Set(); const lefts = new Set()
  const measure = async () => {
    for (const row of await page.locator(`${ROWS}:visible`).evaluateAll(rows => rows.map(row => ({ height: Math.round(row.getBoundingClientRect().height), left: Math.round(row.querySelector('a').getBoundingClientRect().left) })))) { heights.add(row.height); lefts.add(row.left) }
  }
  const top = await chips.first().evaluate(chip => chip.getBoundingClientRect().top)
  for (let index = 0; index < await chips.count(); index++) {
    await chips.nth(index).click()
    await page.waitForTimeout(150)
    seen.push(await page.locator(`${ROWS}:visible`).count())
    await measure()
  }
  check(seen.reduce((sum, count) => sum + count, 0) === all.length, `${width} 六類加起來就是全部`, seen.join('＋'))
  check(Math.abs(await chips.first().evaluate(chip => chip.getBoundingClientRect().top) - top) < 1, `${width} 換類別畫面不跳`)
  check(await page.locator('.stock-metric-index-page__pin:visible').count() === 0, `${width} 平常沒有 ＋`)
  await chips.nth(3).click()
  await page.getByRole('button', { name: '編輯速覽' }).click()
  await measure()
  check(Math.max(...heights) - Math.min(...heights) <= 1 && lefts.size === 1, `${width} 每一列一樣高、左緣一條，編輯中也一樣`, `高 ${[...heights].join('、')}，左 ${[...lefts].join('、')}`)
  const pin = page.locator('.stock-metric-index-page__pin:visible[aria-pressed=false]').first()
  const label = await pin.getAttribute('aria-label')
  await pin.click()
  check(page.url().includes('/metrics') && await page.getByRole('button', { name: label.replace('釘選：', '已釘選：'), exact: true }).count() === 1, `${width} 編輯中按 ＋ 是釘選，不會跳頁`)
  await page.getByRole('button', { name: '完成' }).click()
  // 按在說明上也開得到，返回還在同一類
  const chosen = await chips.nth(3).innerText()
  const hint = page.locator(`${ROWS}:visible .stock-metric-index-page__hook`).nth(1)
  await hint.evaluate(cell => cell.scrollIntoView({ block: 'center' }))
  const box = await hint.boundingBox()
  await page.mouse.click(box.x + box.width - 4, box.y + box.height / 2)
  await page.waitForURL(url => !url.pathname.endsWith('/metrics'), { timeout: 30000 }).catch(() => {})
  check(!page.url().includes('/metrics'), `${width} 整列都點得到`)
  await page.goBack()
  await page.locator('.hub-chip-list .hub-chip[aria-pressed=true]').waitFor({ timeout: 60000 })
  check(await page.locator('.hub-chip[aria-pressed=true]').innerText() === chosen, `${width} 返回還在同一類`, chosen)
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} 不會左右捲`)
}
await browser.close()
console.log(failures ? `\nFAIL ${failures}` : '\nALL PASS')
process.exit(failures ? 1 : 0)
