// 手機上圖表的提示框不撐寬頁面（2026-12-06，使用者：「手機版本當圖表tooltip過長，就有整個網站跑板問題，讓我可以把右邊的搜尋頁圖層滑出來」）：
// 提示框最寬是畫面減左右各 16px、長的那一行換行（app/utils/chart-palette.ts 的 tooltip）；關著的搜尋與選單圖層看不見（AppSlideLayer）。
// 量的是提示框最寬的三張組成圖（項目名稱長，例如「其他非流動資產（含使用權資產、無形資產、採權益法投資）」，修之前 412～540px），320 與 375 寬
//
// Run: 本機 dev（:3000）開著，node scripts/check-chart-tooltip.mjs（BASE= 換伺服器）
import { chromium } from 'playwright'
const base = process.env.BASE ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }

const browser = await chromium.launch()
for (const width of [320, 375]) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: true, isMobile: true })
  await context.addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
  const page = await context.newPage()
  for (const path of ['/stock/2330/non-current-asset-composition', '/stock/2330/debt-composition', '/stock/2330/non-operating-composition']) {
    await page.goto(base + path, { waitUntil: 'networkidle', timeout: 180000 })
    await page.waitForTimeout(1200)
    const chart = page.locator('[_echarts_instance_]').first()
    await chart.scrollIntoViewIfNeeded(); await page.waitForTimeout(800)
    const box = await chart.boundingBox()
    let worst = { left: 0, right: 0, over: 0, shown: 0 }
    for (const fx of [0.1, 0.5, 0.9]) {
      await page.touchscreen.tap(box.x + box.width * fx, box.y + box.height * 0.5)
      await page.waitForTimeout(250)
      const m = await page.evaluate(() => {
        const tips = [...document.querySelectorAll('body > div')].filter(d => d.style.zIndex === '9999999' && d.offsetWidth && getComputedStyle(d).display !== 'none')
        const rects = tips.map(d => d.getBoundingClientRect())
        return { shown: tips.length, left: Math.min(0, ...rects.map(r => Math.round(r.left))), right: Math.max(0, ...rects.map(r => Math.round(r.right))), over: document.documentElement.scrollWidth - innerWidth }
      })
      worst = { shown: Math.max(worst.shown, m.shown), left: Math.min(worst.left, m.left), right: Math.max(worst.right, m.right), over: Math.max(worst.over, m.over) }
    }
    check(worst.shown > 0 && worst.left >= 0 && worst.right <= width && worst.over <= 0, `${width} 寬 ${path} 提示框在畫面裡、頁面沒變寬（右緣 ${worst.right}，多出 ${worst.over}px）`)
  }
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.slide-layer:not(.slide-layer--open)')].every(layer => getComputedStyle(layer).visibility === 'hidden'))
  check(hidden, `${width} 寬 關著的搜尋與選單圖層看不見`)
  await context.close()
}
await browser.close()
if (failures) { console.log(`\n${failures} 項失敗`); process.exit(1) }
console.log('\n全部通過')
