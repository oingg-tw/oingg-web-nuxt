// 個股摘要卡的 logo 垂直置中（2026-12-09，使用者：「stock 個股 logo 請垂直置中」）。桌機的 logo 跨滿卡片高，圖的有效高度不夠時有
// max-height（1590 42px、2317 70px），原本 stretch 會貼在上緣：驗上下的空白一樣多（撐滿的兩邊都是 0）。手機的 logo 在標題旁邊，驗跟標題同一條中線。
// Run: 本機 dev（:3000）開著，node scripts/check-summary-logo.mjs（BASE= 換伺服器；CODES=2317,2330 換股票）
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://localhost:3000'
const codes = (process.env.CODES ?? '2317,1590,2330').split(',')
let failures = 0
const check = (cond, label, detail = '') => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? `（${detail}）` : ''}`); if (!cond) failures++ }

const browser = await chromium.launch()
for (const width of [1440, 375]) {
  const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage()
  for (const code of codes) {
    await page.goto(`${base}/stock/${code}`, { waitUntil: 'networkidle', timeout: 180000 })
    await page.locator('.summary-card__logo').waitFor({ timeout: 15000 }).catch(() => {})
    const box = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector)?.getBoundingClientRect()
      const logo = rect('.summary-card__logo'); const body = rect('.summary-card__body'); const title = rect('.summary-card__title')
      return logo && body && title ? { top: logo.top - body.top, bottom: body.bottom - logo.bottom, height: logo.height, center: logo.top + logo.height / 2, titleCenter: title.top + title.height / 2 } : null
    })
    if (!box) { check(false, `${width} ${code} 有 logo`); continue }
    if (width >= 768) check(Math.abs(box.top - box.bottom) <= 1, `${width} ${code} logo 在卡片高上置中`, `上 ${box.top.toFixed(1)}、下 ${box.bottom.toFixed(1)}、高 ${box.height.toFixed(0)}`)
    else check(Math.abs(box.center - box.titleCenter) <= 1, `${width} ${code} logo 跟標題同一條中線`, `差 ${(box.center - box.titleCenter).toFixed(1)}`)
  }
}
await browser.close()
console.log(failures ? `\nFAIL ${failures}` : '\nALL PASS')
process.exit(failures ? 1 : 0)
