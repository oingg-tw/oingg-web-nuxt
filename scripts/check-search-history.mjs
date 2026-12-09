// 搜尋紀錄的檢查（2026-11-20，使用者：「搜尋能否加上歷史搜尋紀錄？手機版就直接呈現，電腦版則是focus後把搜尋歷史作為預測打開」）。
// 對著跑著的網站，真的瀏覽器：
//   node scripts/check-search-history.mjs            （SEARCH_HISTORY_URL 可覆寫，例如 DEV 的網址）
// 電腦版：沒有紀錄時聚焦不開下拉；搜過之後聚焦打開「最近搜尋」，新的在前，最後一列是「清除搜尋紀錄」，方向鍵＋Enter 選得到；重新整理還在。
// 手機版：搜尋層還沒打字就列出來，「清除」之後焦點回到輸入框。
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const base = (process.env.SEARCH_HISTORY_URL ?? 'http://localhost:3000').replace(/\/$/, '')
const failures = []
const expect = (condition, message) => {
  if (!condition) failures.push(message)
}
const browser = await chromium.launch()

const desk = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await desk.goto(`${base}/stock/2330`, { waitUntil: 'networkidle', timeout: 240000 })
const input = desk.locator('.app-header-menu__input input')
const rows = () => desk.locator('.app-header-menu__popper li:visible')
await input.click()
await desk.waitForTimeout(600)
expect(await rows().count() === 0, '電腦版：沒有紀錄時聚焦就打開了下拉')
for (const code of ['2317', '0050']) {
  await input.fill(code)
  await desk.waitForTimeout(500)
  await input.press('Enter')
  await desk.waitForURL(url => url.pathname.includes(code), { timeout: 60000 })
  await desk.waitForLoadState('networkidle')
}
await desk.reload({ waitUntil: 'networkidle' })
await input.click()
await desk.waitForTimeout(800)
const texts = (await rows().allInnerTexts()).map(text => text.replace(/\s+/g, ' '))
expect(texts.length === 3 && texts[0].includes('0050') && texts[1].includes('2317') && texts[2] === '清除搜尋紀錄', `電腦版：聚焦後的下拉是 ${texts.join('／')}`)
expect(await desk.locator('.app-header-menu__popper .app-search-popper__head:visible').count() === 1, '電腦版：下拉沒有「最近搜尋」標題')
for (let i = 0; i < 3; i++) await input.press('ArrowDown')
await input.press('Enter')
await desk.waitForTimeout(500)
await input.click()
await desk.waitForTimeout(800)
expect(await rows().count() === 0, '電腦版：選了「清除搜尋紀錄」之後聚焦還有下拉')

const phone = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
await phone.goto(`${base}/stock/2330`, { waitUntil: 'networkidle', timeout: 240000 })
const openLayer = async () => {
  await phone.locator('.mobile-header__btn', { hasText: '搜尋' }).click()
  await phone.waitForTimeout(1200)
}
const results = () => phone.locator('.landing-stock-search--layer .landing-stock-search__result:visible')
await openLayer()
// 打字前後輸入框不跳（2026-12-09，使用者：「手機版搜尋是不是有跑版？」：黏在上面的輸入框，一列出結果就往下跳 16px）
const boxTop = () => phone.evaluate(() => Math.round(document.querySelector('.landing-stock-search--layer .el-input__wrapper').getBoundingClientRect().top))
const beforeTyping = await boxTop()
await phone.locator('.landing-stock-search--layer input').fill('2454')
await phone.waitForTimeout(500)
const afterTyping = await boxTop()
expect(beforeTyping === afterTyping, '手機版：打字前後輸入框跳了（' + beforeTyping + ' → ' + afterTyping + '）')
// 清單往下捲，輸入框留在原處（2026-12-07：「歷史在scroll的時候 不可以把search input滑不見」）：捲的是清單，不是整個面板
await phone.locator('.landing-stock-search--layer input').fill('2')
await phone.waitForTimeout(500)
const scrolled = await phone.evaluate(() => { const list = document.querySelector('.landing-stock-search__list'); list.scrollTop = 300; return { list: list.scrollTop, body: document.querySelector('.slide-layer--open .slide-layer__body').scrollTop } })
const whileScrolled = await boxTop()
expect(scrolled.list > 0 && scrolled.body === 0 && whileScrolled === beforeTyping, '手機版：清單捲動時輸入框不在原處（清單捲了 ' + scrolled.list + '、面板捲了 ' + scrolled.body + '，輸入框 ' + beforeTyping + ' → ' + whileScrolled + '）')
await phone.locator('.landing-stock-search--layer input').fill('2454')
await phone.waitForTimeout(500)
await results().first().click()
await phone.waitForURL(url => url.pathname.includes('2454'), { timeout: 60000 })
await phone.waitForLoadState('networkidle')
await openLayer()
const recent = (await results().allInnerTexts()).map(text => text.replace(/\s+/g, ' '))
expect(recent.length === 1 && recent[0].includes('2454'), `手機版：搜尋層還沒打字時列的是 ${recent.join('／') || '沒有'}`)
await phone.locator('.landing-stock-search__recent-clear').click()
await phone.waitForTimeout(400)
expect(await results().count() === 0, '手機版：清除之後還有紀錄')
expect(await phone.evaluate(() => document.activeElement?.tagName === 'INPUT' && !!document.activeElement.closest('.landing-stock-search--layer')), '手機版：清除之後焦點不在輸入框')

await browser.close()
console.log(failures.length ? failures.map(failure => `FAIL ${failure}`).join('\n') : 'ok   電腦版聚焦打開紀錄、清除列；手機版直接列出、清除，打字前後與清單捲動時輸入框不動')
process.exit(failures.length ? 1 : 0)
