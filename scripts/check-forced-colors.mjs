// Windows 高對比（forced-colors: active）下，「選中」「目前」「今天」「走到哪」還分得出來（2026-12-15，使用者給的元件指南「強制色彩環境契約」）：
// 系統把作者的底色換成 Canvas，只靠底色表示狀態的元件會跟旁邊一模一樣。每一種挑一頁，比選中的跟沒選中的底色（或開關的圓鈕跟軌道）：
//   分段鈕（/rank 的卡片）、晶片（/rank/roe 手機的換指標）、開關（篩選的「顯示期別」）、表頭選單的分段鈕（篩選結果表）、
//   月曆的今天（/calendar）、課程的步驟線（新手專區第 1 堂）；
//   輸入框、下拉的框與聚焦（同日：都是內陰影，系統會拿掉，改畫外框線）；
//   圖表的深淺跟系統那組配色走、不看網站的設定（useAppTheme.ts）；底色本身就是內容的東西留著顏色（.app-keep-colors：課程插畫的底板、
//   公司 logo 的白底、站名標誌、堆疊圖的圖例色塊、外觀設定的色點）
// 樣式在 element-plus.css（Element 的元件）、main.css（晶片、月曆、原生的 .app-select／.app-input、.app-keep-colors）、SharedColumnMenu.vue（表頭選單）、LearnLessonShell.vue（步驟線）
//
// Run: 本機 dev（:3000）開著，node scripts/check-forced-colors.mjs [網站網址]
import { chromium } from 'playwright'
const base = process.argv[2] ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }

const browser = await chromium.launch()
// scheme：系統那組配色的深淺；stored：網站自己存的外觀模式
async function open(path, width, { scheme = 'light', stored } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme, forcedColors: 'active' })
  if (stored) await page.context().addCookies([{ name: 'theme-mode', value: `%22${stored}%22`, url: base }])
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
  await page.waitForTimeout(500)
  return page
}
const bg = (locator, pseudo) => locator.evaluate((el, pseudo) => getComputedStyle(el, pseudo).backgroundColor, pseudo)
const canvas = page => page.evaluate(() => getComputedStyle(document.body).backgroundColor)

{
  const page = await open('/rank', 1440)
  const group = page.locator('.el-radio-group:visible').first()
  const on = await bg(group.locator('.el-radio-button.is-active .el-radio-button__inner'))
  const off = await bg(group.locator('.el-radio-button:not(.is-active) .el-radio-button__inner').first())
  check(on !== off, `分段鈕：選中 ${on}、沒選中 ${off}`)
  await page.close()
}
{
  const page = await open('/rank/roe', 390)
  const on = await bg(page.locator('.hub-chip[aria-current="page"]:visible').first())
  const off = await bg(page.locator('.hub-chip:not([aria-current]):visible').first())
  check(on !== off, `晶片：目前 ${on}、其他 ${off}`)
  await page.close()
}
{
  const page = await open('/screener/common?template=low-pb-financial-strength', 1440)
  const toggle = page.locator('.el-switch:visible').first()
  const read = async () => ({ checked: await toggle.evaluate(el => el.classList.contains('is-checked')), core: await bg(toggle.locator('.el-switch__core')), knob: await bg(toggle.locator('.el-switch__action')) })
  const first = await read()
  await toggle.click(); await page.waitForTimeout(400)
  const second = await read()
  check(first.checked !== second.checked, '開關：點了會換狀態')
  for (const state of [first, second]) check(state.knob !== state.core, `開關${state.checked ? '開' : '關'}：圓鈕 ${state.knob} 跟軌道 ${state.core} 不同`)
  check(first.core !== second.core, `開關：開與關的軌道不同（${first.core}、${second.core}）`)
  // 表頭選單（手畫的分段鈕，2026-12-15）：按下的那格跟旁邊的不同
  await page.locator('.screener-result-table__head:not(.screener-result-table__head--start):visible').first().click()
  const menu = page.locator('.column-menu:visible')
  await menu.waitFor({ timeout: 5000 })
  const pressed = await bg(menu.locator('[aria-pressed="true"]').first())
  const unpressed = await bg(menu.locator('[aria-pressed="false"]').first())
  check(pressed !== unpressed, `表頭選單的分段鈕：按下 ${pressed}、沒按 ${unpressed}`)
  await page.close()
}
{
  const page = await open('/calendar', 1440)
  const today = page.locator('.app-calendar-day--today .app-calendar-day__num').first()
  check(await today.count() === 1, '月曆：有今天那一格')
  // 其他天的數字沒有底色（透明），比的是今天跟頁面底色：沒修的時候今天的圓被換成 Canvas，跟底色一樣
  const ground = await canvas(page)
  check(await bg(today) !== ground, `月曆的今天：${await bg(today)}、頁面底色 ${ground}`)
  await page.close()
}
{
  const page = await open('/learn/lessons/earnings/2', 1440)
  const reached = await bg(page.locator('.learn-lesson__segment.is-reached').first(), '::before')
  const ahead = await bg(page.locator('.learn-lesson__segment:not(.is-reached)').first(), '::before')
  const ground = await canvas(page)
  check(reached !== ahead && reached !== ground && ahead !== ground, `課程步驟線：走到的 ${reached}、還沒走到 ${ahead}、底色 ${ground}`)
  await page.close()
}
{
  // 輸入框與下拉：沒修的時候 outline 是 none、內陰影被拿掉，框與聚焦都看不到
  const page = await open('/stock/2330/holders', 1440)
  const frame = locator => locator.evaluate(el => { const s = getComputedStyle(el); return { style: s.outlineStyle, width: s.outlineWidth } })
  const select = await frame(page.locator('.el-select__wrapper:visible').first())
  check(select.style === 'solid', `下拉有框：${select.style} ${select.width}`)
  const wrapper = page.locator('.el-input__wrapper:visible').first()
  const idle = await frame(wrapper)
  await wrapper.locator('input').focus()
  await page.waitForTimeout(200)
  const focused = await frame(wrapper)
  check(idle.style === 'solid' && parseFloat(focused.width) > parseFloat(idle.width), `輸入框有框、聚焦變粗：${idle.style} ${idle.width} → ${focused.width}`)
  await page.close()
}
{
  const page = await open('/calendar/months', 1440)
  const box = page.locator('.app-input:visible').first()
  const idle = await box.evaluate(el => getComputedStyle(el).outlineStyle)
  await box.focus()
  const focused = await box.evaluate(el => getComputedStyle(el).outlineWidth)
  check(idle === 'solid' && parseFloat(focused) >= 2, `原生輸入框有框、聚焦 ${focused}`)
  await page.close()
}
for (const [scheme, stored] of [['dark', 'LIGHT'], ['light', 'DARK']]) {
  // 兩邊各反著存一次：canvas 與 SVG 的墨水照 html.dark 選
  const page = await open('/stock/2330/holders', 1440, { scheme, stored })
  check(await page.evaluate(() => document.documentElement.classList.contains('dark')) === (scheme === 'dark'), `圖表跟系統的${scheme === 'dark' ? '深' : '淺'}色配色走（網站存的是 ${stored}）`)
  const ground = await canvas(page)
  for (const [name, selector] of [['公司 logo 的底', '.summary-card__logo'], ['站名標誌', '.app-logo__mark'], ['堆疊圖的圖例色塊', '.stock-stacked-bar-chart__swatch']]) {
    const color = await bg(page.locator(`${selector}:visible`).first())
    // logo 的底是白的，淺色配色下跟頁面同色，只在深色配色比
    check(scheme === 'light' && selector === '.summary-card__logo' ? color === 'rgb(255, 255, 255)' : color !== ground, `${name}：${color}、頁面底色 ${ground}`)
  }
  await page.close()
}
for (const [path, name, selector] of [['/learn/lessons/earnings/1', '課程插畫的底板', '.learn-plate'], ['/appearance', '外觀設定的主題色（沒選中的）', '.hub-chip[aria-pressed="false"] .appearance-page__swatch-dot']]) {
  const page = await open(path, 1440, { scheme: 'dark' })
  const ground = await canvas(page)
  const color = await bg(page.locator(`${selector}:visible`).nth(0))
  check(color !== ground, `${name}：${color}、頁面底色 ${ground}`)
  await page.close()
}
await browser.close()
if (failures) { console.log(`\n${failures} 項失敗`); process.exit(1) }
console.log('\n全部通過')
