// 手機上圖表的提示框不撐寬頁面（2026-12-06，使用者：「手機版本當圖表tooltip過長，就有整個網站跑板問題，讓我可以把右邊的搜尋頁圖層滑出來」）：
// 提示框最寬是畫面減左右各 16px、長的那一行換行（app/utils/chart-palette.ts 的 tooltip）；關著的搜尋與選單圖層看不見（AppSlideLayer）。
// 量的是提示框最寬的三張組成圖（項目名稱長，例如「其他非流動資產（含使用權資產、無形資產、採權益法投資）」，修之前 412～540px），320 與 375 寬
// 同一頁有好幾張圖時一次只開一個提示框，點別的地方就收起來（2026-12-24，使用者：「指標速覽手機版的各種圖表，可以同時打開tooltip」）
// 捲過頁面再點圖，提示框在圖的範圍裡，不會往下掉捲動的距離（2026-12-24，zrender 的錯，patches/zrender.patch）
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
  // 圖畫好之後再捲：第一次點之前、兩次點之間各捲一段，提示框上下緣都要在那張圖裡（confine）
  await page.goto(base + '/stock/2330/moving-averages', { waitUntil: 'networkidle', timeout: 180000 })
  const plot = page.locator('[_echarts_instance_]').first()
  await plot.scrollIntoViewIfNeeded(); await page.waitForTimeout(1200)
  const drift = []
  for (const top of [420, 260, 120]) {
    await page.evaluate(y => scrollTo(0, document.querySelector('[_echarts_instance_]').getBoundingClientRect().top + scrollY - y), top); await page.waitForTimeout(500)
    const box = await plot.boundingBox()
    await page.touchscreen.tap(box.x + box.width * 0.4, box.y + box.height * 0.3); await page.waitForTimeout(500)
    const tip = await page.evaluate(() => { const d = [...document.querySelectorAll('body > div')].find(d => d.style.zIndex === '9999999' && getComputedStyle(d).visibility === 'visible'); const r = d?.getBoundingClientRect(); return r ? [r.top, r.bottom] : null })
    drift.push(tip && tip[0] >= box.y - 2 && tip[1] <= box.y + box.height + 2 ? 'ok' : tip ? `差 ${Math.round(Math.max(box.y - tip[0], tip[1] - box.y - box.height))}px` : '沒有提示框')
  }
  check(drift.every(item => item === 'ok'), `${width} 寬 捲過頁面再點圖，提示框在圖裡（${drift.join('、')}）`)
  // 用按著滑，不用輕點：輕點之後瀏覽器會補一組滑鼠事件，上一張的提示框會自己收掉；手指滑過圖表沒有，提示框就留著
  const openTips = () => page.evaluate(() => [...document.querySelectorAll('body > div')].filter(d => d.style.zIndex === '9999999' && getComputedStyle(d).visibility === 'visible').length)
  const cdp = await context.newCDPSession(page)
  await page.goto(base + '/stock/2330', { waitUntil: 'networkidle', timeout: 180000 })
  const counts = []
  for (const name of ['本益比', 'ROE', '每股盈餘']) {
    const chart = page.locator('.stock-quick-view-page__cell').filter({ hasText: name }).filter({ has: page.locator('[role="img"]') }).first().locator('[role="img"]').first()
    await chart.scrollIntoViewIfNeeded(); await page.waitForTimeout(1500)
    const box = await chart.boundingBox()
    const y = box.y + box.height * 0.4
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width * 0.4, y }] })
    for (const step of [0.45, 0.5, 0.55, 0.6]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + box.width * step, y }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(600)
    counts.push(await openTips())
  }
  check(counts.join() === '1,1,1', `${width} 寬 指標速覽手指依序滑過三張圖，一次只開一個提示框（開著 ${counts.join('、')} 個）`)
  await page.touchscreen.tap(3, 400)
  await page.waitForTimeout(600)
  const left = await openTips()
  check(left === 0, `${width} 寬 點圖表外面，提示框收起來（還開著 ${left} 個）`)
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.slide-layer:not(.slide-layer--open)')].every(layer => getComputedStyle(layer).visibility === 'hidden'))
  check(hidden, `${width} 寬 關著的搜尋與選單圖層看不見`)
  await context.close()
}
await browser.close()
if (failures) { console.log(`\n${failures} 項失敗`); process.exit(1) }
console.log('\n全部通過')
