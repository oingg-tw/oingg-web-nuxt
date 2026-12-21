// 手機的返回鍵先收起打開的圖層、面板（app/utils/back-entry.ts，2026-12-06）：功能選單、搜尋、「目錄」面板
//   - 打開後按返回：收起、留在這一頁；再按一次才離開
//   - 用 ×、遮罩收起後按返回：直接離開這一頁（原本那一筆留著，第一次按了沒反應）
//   - 從裡面換頁後按返回：回到打開前那一頁；再按一次回到更前一頁（原本第二次按了沒反應：新的頁疊在同網址的那一筆上面）
//   - 平板（768 寬以上，2026-12-14 設計頁的甲）：清單是目錄上方的卡片、前後頁鈕還在；打開時按後一頁，返回一樣回到打開前那一頁
//     （按鈕時焦點已經離開清單，只看清單的話那一下就收起、先退掉那一筆）；Tab 到前後頁鈕時卡片還開著；卡片的 × 收起後焦點回到底部條
//   - 開關不閃（2026-12-22，使用者：「screener手機版的目錄開關請做動畫避免閃動」）：打開的第一格標題列與遮罩已經到位、前後頁鈕已經收起，
//     整條從底部升上來；收起時先沉回去，播完才關上
//
// Run: 本機 dev（:3000）開著，node scripts/check-back-entry.mjs（BASE= 換伺服器）
import { chromium } from 'playwright'
const base = process.env.BASE ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 375, height: 800 } })).newPage()
const path = () => new URL(page.url()).pathname
const settle = () => page.waitForTimeout(1200)
async function visit(...paths) {
  for (const p of paths) {
    await page.goto(`${base}${p}`, { waitUntil: 'networkidle', timeout: 180000 })
    await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
  }
  await page.waitForTimeout(600)
  // DEV 有 Cookie 說明橫幅（本機 dev 沒有），它蓋住底部的「目錄」列：拒絕一次就不再出現
  const consent = page.locator('.consent-banner button', { hasText: '拒絕' })
  if (await consent.isVisible()) { await consent.click(); await page.waitForTimeout(300) }
}
const back = async () => { await page.goBack({ timeout: 30000 }).catch(() => {}); await settle() }
const layerOpen = () => page.locator('.slide-layer--open').count()
const sheetOpen = () => page.evaluate(() => !!document.querySelector('.app-bottom-nav__details')?.open)
const openMenu = async label => { await page.locator('header button', { hasText: label }).first().click(); await page.waitForTimeout(500) }

console.log('功能選單')
await visit('/sitemap', '/calendar')
await openMenu('選單')
await back()
check(await layerOpen() === 0 && path() === '/calendar', `返回收起選單、留在 /calendar（${path()}）`)
await back()
check(path() === '/sitemap', `再按返回離開到 /sitemap（${path()}）`)

await visit('/sitemap', '/calendar')
await openMenu('選單')
await page.locator('.slide-layer--open .slide-layer__close').click(); await settle()
await back()
check(path() === '/sitemap', `按 × 收起後，返回直接到 /sitemap（${path()}）`)

await visit('/sitemap', '/calendar')
await openMenu('選單')
await page.locator('.slide-layer--open a[href="/rank"]').first().click()
await page.waitForURL(u => new URL(u).pathname === '/rank', { timeout: 30000 }); await settle()
check(await layerOpen() === 0, '從選單換頁後選單收起')
await back()
check(path() === '/calendar', `從選單換頁後，返回到 /calendar（${path()}）`)
await back()
check(path() === '/sitemap', `再按返回到 /sitemap（${path()}）`)

console.log('搜尋')
await visit('/sitemap', '/calendar')
await openMenu('搜尋')
const input = page.locator('.slide-layer--open input').first()
await input.fill('2330'); await page.waitForTimeout(800)
await input.press('Enter')
await page.waitForURL(u => new URL(u).pathname === '/stock/2330', { timeout: 30000 }); await settle()
await back()
check(path() === '/calendar', `搜尋按 Enter 換頁後，返回到 /calendar（${path()}）`)
await back()
check(path() === '/sitemap', `再按返回到 /sitemap（${path()}）`)

console.log('目錄面板')
await visit('/stock/2330', '/stock/2330/eps')
// 點下去之後每一格記下 <details> 開了沒、標題列、前後頁鈕、遮罩與整條的上緣
await page.evaluate(() => document.querySelector('.app-bottom-nav__bar').addEventListener('click', () => {
  window.sheetFrames = []
  const tick = () => {
    window.sheetFrames.push({
      open: document.querySelector('.app-bottom-nav__details').open,
      head: !!document.querySelector('.app-bottom-nav__bar .app-bottom-nav__bar-head'),
      steps: getComputedStyle(document.querySelector('.app-bottom-nav__steps')).display !== 'none',
      overlay: !!document.querySelector('.app-bottom-nav__overlay'),
      top: Math.round(document.querySelector('.app-bottom-nav').getBoundingClientRect().top)
    })
    if (window.sheetFrames.length < 30) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}, { once: true, capture: true }))
await page.locator('.app-bottom-nav__bar').click(); await page.waitForTimeout(400)
check(await sheetOpen(), '面板打開')
const opening = (await page.evaluate(() => window.sheetFrames)).filter(frame => frame.open)
check(opening.length > 0 && opening.every(frame => frame.head && !frame.steps && frame.overlay), `打開的每一格標題列、遮罩都在、前後頁鈕收起（${opening.filter(frame => !frame.head || frame.steps || !frame.overlay).length} 格不對）`)
check(opening.length > 2 && opening[0].top > opening.at(-1).top + 100, `整條從底部升上來（第一格上緣 ${opening[0]?.top}、最後 ${opening.at(-1)?.top}）`)
await back()
check(!(await sheetOpen()) && path() === '/stock/2330/eps', `返回收起面板、留在 /stock/2330/eps（${path()}）`)
await back()
check(path() === '/stock/2330', `再按返回離開到 /stock/2330（${path()}）`)

await visit('/stock/2330', '/stock/2330/eps')
await page.locator('.app-bottom-nav__bar').click(); await page.waitForTimeout(400)
await page.mouse.click(20, 120); await settle()
check(!(await sheetOpen()), '點遮罩收起面板')
await back()
check(path() === '/stock/2330', `點遮罩收起後，返回直接到 /stock/2330（${path()}）`)

await visit('/stock/2330', '/stock/2330/eps')
await page.locator('.app-bottom-nav__bar').click(); await page.waitForTimeout(400)
const target = await page.evaluate(() => [...document.querySelectorAll('.app-bottom-nav__sheet a[href]')]
  .map(a => a.getAttribute('href')).find(h => h.startsWith('/stock/2330/') && h !== '/stock/2330/eps'))
await page.locator(`.app-bottom-nav__sheet a[href="${target}"]`).first().click()
await page.waitForURL(u => new URL(u).pathname === target, { timeout: 30000 })
// 面板在新頁畫出來時才收（換頁的 watcher 看的是頁面讀完後的路由）：DEV 讀資料比本機慢，等它收起而不是固定等
await page.waitForFunction(() => !document.querySelector('.app-bottom-nav__details')?.open, null, { timeout: 15000 }).catch(() => {}); await settle()
check(!(await sheetOpen()), `從面板換頁到 ${target} 後面板收起`)
await back()
check(path() === '/stock/2330/eps', `從面板換頁後，返回到 /stock/2330/eps（${path()}）`)
await back()
check(path() === '/stock/2330', `再按返回到 /stock/2330（${path()}）`)

console.log('平板的目錄卡片')
await page.setViewportSize({ width: 820, height: 1180 })
await visit('/stock/2330', '/stock/2330/eps')
await page.locator('.app-bottom-nav__bar').click({ position: { x: 30, y: 25 } }); await page.waitForTimeout(400)
const box = await page.evaluate(() => {
  const rect = selector => document.querySelector(selector)?.getBoundingClientRect()
  const [panel, menu, nav, steps] = ['.app-bottom-nav__panel', '.app-bottom-nav__menu', '.app-bottom-nav', '.app-bottom-nav__steps'].map(rect)
  return { left: panel.left - menu.left, gap: nav.top - panel.bottom, width: panel.width, steps: steps.width > 0 }
})
check(Math.abs(box.left) <= 1 && box.gap > 0 && box.gap <= 9 && box.width < 400 && box.steps, `清單是目錄正上方的卡片、前後頁鈕還在（${JSON.stringify(box)}）`)
const next = await page.locator('.app-bottom-nav__steps a').last().getAttribute('href')
await page.locator('.app-bottom-nav__steps a').last().click()
await page.waitForURL(u => new URL(u).pathname === next, { timeout: 30000 })
await page.waitForFunction(() => !document.querySelector('.app-bottom-nav__details')?.open, null, { timeout: 15000 }).catch(() => {}); await settle()
check(!(await sheetOpen()), `打開時按後一頁到 ${next}，清單收起`)
await back()
check(path() === '/stock/2330/eps', `按後一頁之後，返回到 /stock/2330/eps（${path()}）`)
await back()
check(path() === '/stock/2330', `再按返回到 /stock/2330（${path()}）`)

await visit('/stock/2330', '/stock/2330/eps')
await page.locator('.app-bottom-nav__bar').click({ position: { x: 30, y: 25 } }); await page.waitForTimeout(400)
await page.locator('.app-bottom-nav__panel-head button').click(); await page.waitForTimeout(400)
check(!(await sheetOpen()) && await page.evaluate(() => document.activeElement?.matches('.app-bottom-nav__bar')), '卡片的 × 收起、焦點回到底部條')
await back()
check(path() === '/stock/2330', `× 收起後，返回直接到 /stock/2330（${path()}）`)

await visit('/stock/2330', '/stock/2330/eps')
await page.locator('.app-bottom-nav__bar').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400)
for (let i = 0; i < 80 && await page.evaluate(() => !!document.activeElement?.closest('.app-bottom-nav__details')); i++) await page.keyboard.press('Tab')
check(await sheetOpen() && await page.evaluate(() => !!document.activeElement?.closest('.app-bottom-nav__steps')), 'Tab 出清單到前後頁鈕時，卡片還開著')

await browser.close()
if (failures) { console.log(`\n${failures} 項失敗`); process.exit(1) }
console.log('\n全部通過')
