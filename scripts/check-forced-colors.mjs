// Windows 高對比（forced-colors: active）下，「選中」「目前」「今天」「走到哪」還分得出來（2026-12-15，使用者給的元件指南「強制色彩環境契約」）：
// 系統把作者的底色換成 Canvas，只靠底色表示狀態的元件會跟旁邊一模一樣。每一種挑一頁，比選中的跟沒選中的底色（或開關的圓鈕跟軌道）：
//   分段鈕（/rank 的卡片）、晶片（/rank/roe 手機的換指標）、開關（篩選的「顯示期別」）、表頭選單目前的那一項（篩選結果表）、
//   月曆的今天（/calendar）、課程的步驟線（新手專區第 1 堂）；
//   輸入框、下拉的框與聚焦（同日：都是內陰影，系統會拿掉，改畫外框線）；
//   圖表的深淺跟系統那組配色走、不看網站的設定（useAppTheme.ts）；底色本身就是內容的東西留著顏色（.app-keep-colors：課程插畫的底板、
//   公司 logo 的白底、站名標誌、堆疊圖的圖例色塊、外觀設定的色點）；
//   用底色畫的數字（.app-data-mark：長條、比例條、熱力格）留著顏色再描一條細框（三種畫法使用者選了甲）；
//   方向鍵走到的那一列（搜尋、下拉）、對話框的外框、挑指標與手機選單的目前一格、排序的三角形；
//   讀取中的骨架：占位的透明字（「1,234,567 元」）不能被系統上色，看起來會像真的數字
// 樣式在 element-plus.css（Element 的元件）、main.css（晶片、月曆、原生的 .app-select／.app-input、.app-keep-colors）、SharedColumnMenu.vue（表頭選單）、LearnLessonShell.vue（步驟線）
//
// Run: 本機 dev（:3000）開著，node scripts/check-forced-colors.mjs（BASE= 換伺服器）
import { chromium } from 'playwright'
const base = process.env.BASE ?? 'http://localhost:3000'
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
  const page = await open('/stock/2330/ulcer-index', 1440)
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
  const page = await open('/screener/common?f=livePbRatio.EOD:~1&f=piotroskiFScore.Q:7~&f=market.EOD:sii,otc', 1440)
  const toggle = page.locator('.el-switch:visible').first()
  const read = async () => ({ checked: await toggle.evaluate(el => el.classList.contains('is-checked')), core: await bg(toggle.locator('.el-switch__core')), knob: await bg(toggle.locator('.el-switch__action')) })
  const first = await read()
  await toggle.click(); await page.waitForTimeout(400)
  const second = await read()
  check(first.checked !== second.checked, '開關：點了會換狀態')
  for (const state of [first, second]) check(state.knob !== state.core, `開關${state.checked ? '開' : '關'}：圓鈕 ${state.knob} 跟軌道 ${state.core} 不同`)
  check(first.core !== second.core, `開關：開與關的軌道不同（${first.core}、${second.core}）`)
  // 表頭選單（2026-12-21 換回清單）：目前的那一項跟旁邊的不同。先照第一個數字欄由大到小排，再打開同一欄看
  const menuHead = page.locator('.screener-result-table__head:not(.screener-result-table__head--start):visible').first()
  const menu = page.locator('.column-menu:visible')
  await menuHead.click()
  await menu.waitFor({ timeout: 5000 })
  await menu.getByRole('menuitem', { name: /由大到小/ }).click()
  await page.waitForTimeout(1500)
  await menuHead.click()
  await menu.waitFor({ timeout: 5000 })
  const currentItem = await bg(menu.locator('.column-menu__item.is-current').first())
  const otherItem = await bg(menu.locator('.column-menu__item:not(.is-current):not([aria-disabled="true"])').last())
  check(currentItem !== otherItem, `表頭選單目前的那一項：${currentItem}、其他 ${otherItem}`)
  await page.keyboard.press('Escape')
  check(await page.locator('.sort-icon:visible').first().evaluate(el => getComputedStyle(el).forcedColorAdjust) === 'none', '排序的三角形留著透明的邊框（不變成方塊）')
  // 挑指標：目前的分類跟其他分類不同；對話框有外框（打開時在聚焦狀態，Element 那時寫死 outline: none）
  await page.locator('[class*="condition-pill"]:visible').first().click()
  const current = page.locator('.indicator-dialog__category.is-active:visible').first()
  await current.waitFor({ timeout: 10000 })
  const picked = await bg(current)
  const others = await bg(page.locator('.indicator-dialog__category:not(.is-active):visible').first())
  check(picked !== others, `挑指標的目前分類 ${picked}、其他 ${others}`)
  check(await page.locator('.el-dialog:visible').first().evaluate(el => getComputedStyle(el).borderTopStyle) === 'solid', '對話框有外框')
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
  const select = page.locator('.el-select__wrapper:visible').first()
  const selectFrame = await frame(select)
  check(selectFrame.style === 'solid', `下拉有框：${selectFrame.style} ${selectFrame.width}`)
  await select.click(); await page.waitForTimeout(400)
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(200)
  const option = await frame(page.locator('.el-select-dropdown__item.is-hovering:visible').first())
  check(option.style === 'solid', `下拉裡方向鍵走到的選項有框：${option.style} ${option.width}`)
  await page.keyboard.press('Escape')
  const wrapper = page.locator('.el-input__wrapper:visible').first()
  const idle = await frame(wrapper)
  await wrapper.locator('input').focus()
  await page.waitForTimeout(200)
  const focused = await frame(wrapper)
  check(idle.style === 'solid' && parseFloat(focused.width) > parseFloat(idle.width), `輸入框有框、聚焦變粗：${idle.style} ${idle.width} → ${focused.width}`)
  await wrapper.locator('input').fill('23')
  await page.locator('.el-autocomplete-suggestion li:visible').first().waitFor({ timeout: 15000 })
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(200)
  const row = await frame(page.locator('.el-autocomplete-suggestion li.highlighted').first())
  check(row.style === 'solid', `搜尋結果裡方向鍵走到的那一列有框：${row.style} ${row.width}`)
  // 骨架的占位字：放一個真的 class 進去量，不用等到讀取中那一刻
  const sample = await page.evaluate(() => { const el = document.createElement('span'); el.className = 'app-skeleton app-skeleton--flow'; el.textContent = '1,234,567 元'; document.body.append(el); const color = getComputedStyle(el).color; el.remove(); return color })
  check(sample.endsWith(', 0)'), `讀取中的占位字維持透明：${sample}`)
  await page.close()
}
{
  const page = await open('/rank', 390)
  await page.addStyleTag({ content: '#nuxt-devtools-container { display: none !important }' })
  await page.locator('header button:visible', { hasText: '選單' }).first().click()
  const here = page.locator('.feature-menu__item.router-link-active:visible, .feature-menu__item[aria-current="page"]:visible').first()
  await here.waitFor({ timeout: 5000 })
  const ground = await canvas(page)
  check(await bg(here) !== ground, `手機選單的目前一格：${await bg(here)}、頁面底色 ${ground}`)
  await page.close()
}
for (const [path, width, name] of [['/rank/roe', 390, '排行的長條'], ['/', 1440, '首頁的除權息月份'], ['/stock/2330/holders', 1440, '股東結構的比例條'], ['/stock/2330/six-dimensions', 1440, '個股輪廓的位置條'], ['/stock/2330/cash-cycle', 1440, '現金循環的時間軸'], ['/calendar/months', 1440, '全年除權息的熱力格']]) {
  // 深淺兩種配色都比：淺的色階在白底、深的色階在黑底都要靠框看出有多長
  for (const scheme of ['light', 'dark']) {
    const page = await open(path, width, { scheme })
    const ground = await canvas(page)
    // 現金循環的時間軸一步長一段：走到最後一步，四段才都在
    for (let step = 0; path.endsWith('/cash-cycle') && step < 2; step++) { await page.getByRole('button', { name: '下一步' }).click(); await page.waitForTimeout(1200) }
    const marks = await page.locator('.app-data-mark:visible').evaluateAll(list => list.map(el => { const s = getComputedStyle(el); return { fill: s.backgroundColor, frame: s.outlineStyle } }))
    const bare = marks.filter(mark => mark.frame !== 'solid' || mark.fill === ground || mark.fill === 'rgba(0, 0, 0, 0)')
    check(marks.length > 0 && !bare.length, `${name}（${scheme === 'dark' ? '深' : '淺'}色配色）：${marks.length} 塊，沒框或沒底色的 ${bare.length}`)
    if (path === '/calendar/months') check(new Set(marks.map(mark => mark.fill)).size >= 3, `熱力格分得出多少：${new Set(marks.map(mark => mark.fill)).size} 階`)
    await page.close()
  }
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
