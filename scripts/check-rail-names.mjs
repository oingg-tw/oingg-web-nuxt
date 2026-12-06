// 側欄的區段名稱只念一次、組標題帶著它自己的清單（2026-12-06，對照使用者給的側欄設計文件，使用者選「讀屏器不念兩次」）：
//   - 桌機側欄（AppNavRail）與手機「其他頁面」面板（AppBottomNav）裡，有名字的地標只有一個，是呼叫端的 <nav>。原本外框是
//     <aside>「X導覽（釘選）」、面板是 region「X清單」，裡面的 <nav> 又叫「X」，讀屏器把區段名稱念兩次
//   - 每個組標題（.rail-heading）都有 id，有清單或群組用 aria-labelledby 指向它，它自己不是清單裡的一列（不跟連結一起算項數）
// 每一種側欄挑一頁：排行（RankNav）、持股（SharedSectionNav，有組標題）、總經、個股與 ETF（StockPageNavList）、類股、新手專區的課（組標題是那一堂）。兩份清單都在 DOM 裡，量一個寬度就夠
//
// Run: 本機 dev（:3000）開著，node scripts/check-rail-names.mjs [網站網址]
import { chromium } from 'playwright'
const base = process.argv[2] ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
for (const path of ['/rank/roe', '/holdings', '/macro/gdp-growth', '/stock/2330', '/etf/0050', '/industry/24-semiconductor', '/learn/lessons/earnings/2']) {
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 }); await page.waitForTimeout(500)
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.app-nav-rail, .app-bottom-nav')].map((box) => {
    const named = [box, ...box.querySelectorAll('*')].filter(el => el.matches('aside, nav, section, [role=region], [role=complementary], [role=navigation]')
      && (el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby')))
    const headings = [...box.querySelectorAll('.rail-heading')]
    return {
      kind: box.classList.contains('app-nav-rail') ? '側欄' : '面板',
      named: named.map(el => `${el.tagName.toLowerCase()}「${el.getAttribute('aria-label') ?? ''}」`),
      headings: headings.length,
      loose: headings.filter(h => h.tagName === 'LI' || !h.id || !box.querySelector(`[aria-labelledby="${h.id}"]`)).map(h => h.textContent.trim())
    }
  }))
  check(boxes.length === 2, `${path} 側欄與面板都在（${boxes.length}）`)
  for (const box of boxes) {
    check(box.named.length === 1 && box.named[0].startsWith('nav'), `${path} ${box.kind}只有 <nav> 有名字（${box.named.join('、')}）`)
    if (box.headings) check(box.loose.length === 0, `${path} ${box.kind}的 ${box.headings} 個組標題都帶著自己的清單（沒帶的：${box.loose.join('、') || '無'}）`)
  }
}
await browser.close()
if (failures) { console.log(`\n${failures} 項失敗`); process.exit(1) }
console.log('\n全部通過')
