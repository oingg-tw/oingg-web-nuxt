// 手機上的表格看得到完整的內容（2026-12-15）。放不下的表可以左右捲，第一欄黏在左邊：三大報表的科目名稱不折行，黏住 360px 裡的 300px，剩下 60px
// 怎麼捲都看不到完整的一個金額，而且金額從中間折成兩行，從有這張表以來都是這樣。全站每一種頁面模板，375／320 兩種寬度：
//   - 捲得動的表，黏住的欄以外剩下的寬度放得下其他每一欄（放不下的那一欄在讀得完之前，另一頭已經捲出去了）
//   - 標頭的第一格黏住、底下的第一格卻跟著捲走：欄名對不到自己那一欄
//   - 一個數字不從中間折成兩行
//   - 捲到最右邊再往回 Tab，聚焦的連結不會整個躲在黏住的那一欄後面（WCAG 2.4.11，2026-12-22：REIT 總覽 8 個連結有 3 個）
// 解法：長的名稱、說明與欄名掛 main.css 的 .seo-table__text；列的第一格用 <th scope="row">。收起來的明細先打開再量。
//
// 用法（只量版面，pnpm dev 也可以）：
//   node scripts/check-table-columns.mjs
//   TABLE_COLUMNS_ROUTES=/stock/2330/margins,/macro node scripts/check-table-columns.mjs   只跑幾頁
import { chromium } from 'playwright'
import { ALL_ROUTES } from './site-routes.mjs'

const baseUrl = process.env.BASE ?? 'http://localhost:3000'
const filter = (process.env.TABLE_COLUMNS_ROUTES ?? '').split(',').map(entry => entry.trim()).filter(Boolean)
// 公司自己填的文字（對象類別、關係、帳齡分段）在台積電都很短，另外看兩家長的（2026-12-16）
const LONG_TEXT_ROUTES = ['/stock/6505/guarantees', '/stock/2303/receivables-aging']
const routes = filter.length ? filter : [...ALL_ROUTES, ...LONG_TEXT_ROUTES]

const measure = () => {
  const found = []
  const widthOf = cell => cell.getBoundingClientRect().width
  const sticks = cell => getComputedStyle(cell).position === 'sticky' && getComputedStyle(cell).left !== 'auto'
  const name = cell => `${cell.textContent.trim().replace(/\s+/g, ' ').slice(0, 14)}（${Math.round(widthOf(cell))}px）`
  for (const table of document.querySelectorAll('main table.seo-table')) {
    const scroll = table.closest('.shared-table__scroll')
    if (!scroll?.clientWidth || scroll.scrollWidth <= scroll.clientWidth + 1) continue
    const label = scroll.getAttribute('aria-label')
    const rows = [...table.rows].filter(row => row.cells.length > 1 && row.getBoundingClientRect().height)
    const head = [...(rows[0]?.cells ?? [])]
    const room = scroll.clientWidth - head.filter(sticks).reduce((sum, cell) => sum + widthOf(cell), 0)
    const tight = head.filter(cell => !sticks(cell) && widthOf(cell) > room + 1)
    if (tight.length) found.push(`「${label}」寬 ${scroll.clientWidth}px，黏住的欄以外剩 ${Math.round(room)}px，放不下 ${tight.map(name).join('、')}`)
    const loose = rows.find(row => row.cells.length === head.length && !sticks(row.cells[0]))
    if (head.length && sticks(head[0]) && loose) found.push(`「${label}」標頭的第一格黏住，底下的「${name(loose.cells[0])}」跟著捲走`)
    scroll.scrollLeft = scroll.scrollWidth
    const hidden = [...table.querySelectorAll('a, button')].reverse().filter((control) => {
      const first = control.closest('tr').cells[0]
      if (first.contains(control) || !sticks(first)) return false
      control.focus()
      return control.getBoundingClientRect().right <= first.getBoundingClientRect().right + 1
    })
    if (hidden.length) found.push(`「${label}」往回 Tab 時 ${hidden.length} 個連結整個躲在黏住的那一欄後面`)
  }
  const split = new Set()
  const walker = document.createTreeWalker(document.querySelector('main') ?? document.body, NodeFilter.SHOW_TEXT)
  for (let node; (node = walker.nextNode());) {
    const text = node.textContent.trim()
    if (text.length < 4 || !/^[−-]?[\d,]+(\.\d+)?[%倍元]?$/.test(text)) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    if (new Set([...range.getClientRects()].filter(rect => rect.width).map(rect => Math.round(rect.top))).size > 1) split.add(text)
  }
  if (split.size) found.push(`數字從中間折行 ${split.size} 個：${[...split].slice(0, 4).join('、')}`)
  return found
}

const problems = []
const browser = await chromium.launch()
for (const width of [375, 320]) {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  const page = await context.newPage()
  for (const route of routes) {
    const response = await page.goto(`${baseUrl}${route}`, { waitUntil: 'load', timeout: 60000 }).catch(() => null)
    if (!response?.ok()) {
      problems.push(`${width} ${route}：打不開（${response?.status() ?? '逾時'}）`)
      continue
    }
    // 部署環境有常駐的連線，等不到 networkidle；表格多半在伺服器輸出裡，等不到也量得到
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
    await page.evaluate(() => document.querySelectorAll('main details').forEach(details => { details.open = true }))
    await page.waitForTimeout(300)
    for (const problem of await page.evaluate(measure)) problems.push(`${width} ${route}：${problem}`)
  }
  await context.close()
}
await browser.close()

if (problems.length) {
  console.log(`手機上有 ${problems.length} 處表格讀不完整：\n  ${problems.join('\n  ')}`)
  process.exit(1)
}
console.log(`PASS: table columns (${routes.length} routes × 2 widths)`)
