// 個股摘要卡（2026-12-24 設計待選頁 #summary-phone，使用者「都照建議」：排法甲、標籤一）。
//   - 手機：分享與最愛是右上角兩個圖示，卡片 119px（沒有狀態時）；「分享」開 QR 碼彈窗，裡面有「傳送連結」
//   - 處置中這類標籤：畫出來 24px、可以按的 44px（滑鼠 24px），不把名稱那一列撐高；手機點了從底部滑上來，電腦是標籤旁邊的小框
//   - 320、375 寬不橫向捲動
// 標籤用當天真的在處置的股票（/market/alerts 讀的那一份），一檔都沒有就跳過那幾項
//
// Run: 本機 dev（:3000）開著，node scripts/check-summary-card.mjs（BASE= 換伺服器）
import { chromium } from 'playwright'
const base = process.env.BASE ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }

const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)
const lists = await Promise.all(['sii', 'otc'].map(async (market) => { const body = await (await fetch(`${base}/api/cached/market/disposed-stocks?market=${market}`)).json(); return Object.values(body).find(Array.isArray) ?? (Array.isArray(body) ? body : []) }))
const disposed = lists.flat().find(item => /^[1-9]\d{3}$/.test(item.symbol) && item.dispositionStartDate <= today && item.dispositionEndDate >= today)?.symbol
if (!disposed) console.log('  （今天沒有處置中的股票，標籤那幾項跳過）')

const browser = await chromium.launch()
const open = async (width, path) => {
  const phone = width < 768
  const context = await browser.newContext({ viewport: { width, height: 812 }, isMobile: phone, hasTouch: phone })
  await context.addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
  const page = await context.newPage()
  await page.goto(base + path, { waitUntil: 'networkidle', timeout: 180000 })
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
  await page.waitForTimeout(500)
  return page
}
const height = (page, selector) => page.locator(selector).first().evaluate(el => Math.round(el.getBoundingClientRect().height))

for (const width of [320, 375]) {
  const page = await open(width, '/stock/2330/pe-ratio')
  check(await height(page, '.summary-card') <= 120, `${width} 寬 卡片高 ${await height(page, '.summary-card')}px`)
  check(await page.evaluate(() => document.documentElement.scrollWidth) === width, `${width} 寬 不橫向捲動`)
  await page.getByRole('button', { name: '分享', exact: true }).click()
  await page.locator('.summary-qr__code').waitFor({ timeout: 15000 })
  check(await page.getByRole('button', { name: '傳送連結' }).isVisible(), `${width} 寬 「分享」開 QR 碼彈窗，裡面有「傳送連結」`)
  await page.keyboard.press('Escape')
  await page.locator('.summary-qr').waitFor({ state: 'hidden', timeout: 5000 })
  await page.getByRole('button', { name: '加入最愛', exact: true }).click()
  check(await page.locator('#firebaseui-auth-container').waitFor({ timeout: 30000 }).then(() => true, () => false), `${width} 寬 訪客按星號是登入`)
  await page.context().close()
}

if (disposed) {
  const phone = await open(375, `/stock/${disposed}/pe-ratio`)
  const flag = phone.getByRole('button', { name: '處置中' })
  check(await height(phone, '.summary-card__flag-label') === 24 && await height(phone, '.summary-card__flag') >= 44, `${disposed} 手機的標籤畫 24px、可以按 ${await height(phone, '.summary-card__flag')}px`)
  await flag.click()
  const panel = phone.locator('.el-dialog.condition-panel:visible')
  await panel.waitFor({ timeout: 5000 }); await phone.waitForTimeout(500)
  const box = await panel.boundingBox()
  check(Math.abs(box.y + box.height - 812) <= 1 && box.width === 375, `${disposed} 手機點標籤，面板貼在畫面底部、整個寬`)
  const text = (await panel.innerText()).replace(/\s+/g, ' ')
  check(/處置中/.test(text) && /期間 \d/.test(text) && /資料來源：臺灣證券交易所/.test(text), `面板寫著期間與資料來源（${text.slice(0, 60)}…）`)
  await phone.context().close()

  const desk = await open(1280, `/stock/${disposed}/pe-ratio`)
  check(await height(desk, '.summary-card__flag') === 24, `${disposed} 電腦的標籤 24px`)
  await desk.getByRole('button', { name: '處置中' }).click()
  await desk.waitForTimeout(500)
  check(await desk.locator('.el-popover:visible').count() === 1 && await desk.locator('.el-dialog.condition-panel:visible').count() === 0, `${disposed} 電腦點標籤是旁邊的小框，不是面板`)
  await desk.context().close()
}
await browser.close()
if (failures) { console.log(`\n${failures} 項失敗`); process.exit(1) }
console.log('\n全部通過')
