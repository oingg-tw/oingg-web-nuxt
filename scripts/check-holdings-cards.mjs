// 持股的手機卡片（HoldingsSymbolTable 的 view-card，2026-10-20 改版，使用者：「不展開還好，一展開看起來有夠髒」「明細按鈕放在右上角
// 不太順，放在下面反而比較合理」）：
//   - 開關是卡片的頁尾：最後一個元素、整張卡片寬；展開的內容長在它上面
//   - 數字一種排法：卡片的列右緣切齊，交易紀錄的股數、成交價各自切齊一欄（2026-12-24）；點一筆開編輯，刪除在編輯視窗左下；
//     系統記的列沒有箭頭、放說明圖示
//   - 看完長明細才按收合，卡片要捲回看得到的地方（不躲在頁首底下）
//   - 已實現損益頁：「賣出（期間內）」不會被切成兩半；報酬率（已實現損益 ÷ costBasis）在卡片與答句上
//   - 沒有橫向捲動、axe 0
//   - 記一筆交易（2026-11-10，使用者：「手機版的 記一筆交易跑版了」）：交易日期的外框跟裡面的框一樣高（不伸出去蓋住下一行）、跟其他欄一樣寬；
//     日期面板的箭頭跟年月字同一列，320 寬也放得下。預設日期是最近一個交易日（同一天，「由系統自動設定為最近一個交易日就好」），
//     2026-11-28 起照開休市日（GET /market/calendar）避開國定假日
// 持股與交易紀錄全是攔截的假資料，寫入一律擋下。
//
// Run: 本機 dev（:3000）開著，node --env-file=.env scripts/check-holdings-cards.mjs（要 A11Y_TEST_EMAIL／A11Y_TEST_PASSWORD；DIR=資料夾 會存截圖）
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { holdingsLatestTradingDay } from '../app/utils/holdings-format.ts'
import { signedInState } from './sign-in.mjs'
const base = process.env.BASE ?? 'http://localhost:3000'
const dir = process.env.DIR
let failures = 0
const check = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }

const tx = (id, symbol, action, quantity, price, tradeDate, note = null) => ({ id, portfolioId: 'p-a', symbol, action, quantity, price, fee: 20, tax: action === 'SELL' ? 150 : 0, tradeDate, note, source: null, externalRef: null, importId: null, costUnknown: false })
// 2330 的紀錄夠多，展開後比 700px 的畫面高——收合時卡片頂已經捲出畫面
const transactions = {
  2330: [tx('t1', '2330', 'SELL', 500, '1050', '2026-06-20'), ...Array.from({ length: 8 }, (_, i) => tx(`b${i}`, '2330', 'BUY', 100, String(500 + i * 10), `2024-0${i + 1}-12`, i === 0 ? '第一次買' : null))],
  '0056': [
    { ...tx('s1', '0056', 'REDUCE', 1000, '0', '2025-06-18'), source: 'split-event', splitEvent: { heldBefore: 1000, heldAfter: 2000, oldShares: 1, newShares: 2, kind: 'etf_split' } },
    { ...tx('s2', '0056', 'REDUCE', 200, '0', '2024-06-18'), source: 'split-event', splitEvent: { heldBefore: 800, heldAfter: 1000, oldShares: 4, newShares: 5, kind: 'par_value_change' } },
    tx('t4', '0056', 'BUY', 800, '36.5', '2023-11-02')
  ]
}
// 開休市日（2026-11-28）：把今天（台北）和前四天都列成休市，預設日期要再往回——只看平日／週末算不出這一天，這一頁真的讀了清單才會對
const taipeiToday = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)
const calendarDates = Array.from({ length: 5 }, (_, back) => ({ date: new Date(Date.parse(taipeiToday) - back * 86_400_000).toISOString().slice(0, 10), isTradingDay: false, name: '檢查用的休市日', description: null }))
const blocked = []
const mock = async (ctx) => {
  await ctx.route('**/*', async (route) => {
    const req = route.request(); const url = new URL(req.url()); const p = url.pathname; const m = req.method()
    if (p === '/api/cached/market/calendar') return route.fulfill({ json: { entries: calendarDates, coverage: { from: `${taipeiToday.slice(0, 4)}-01-01`, to: `${taipeiToday.slice(0, 4)}-12-31` } } })
    if (p === '/api/core/portfolios' && m === 'GET') return route.fulfill({ json: { portfolios: [{ id: 'p-a', name: '元大', brokerCode: null, position: 0, createdAt: '2026-10-01T00:00:00Z' }] } })
    if (p === '/api/core/holdings' && m === 'GET') return route.fulfill({ json: { holdings: [{ symbol: '2330', quantity: 300, costUnknownQuantity: 0, averageCost: 660, totalCost: 198000, realizedProfitLoss: 230000, close: 100, tradeDate: '2026-10-16', dayClose: 100, dayCloseTradeDate: '2026-10-16', priceChange: 2 }, { symbol: '0056', quantity: 2000, costUnknownQuantity: 0, averageCost: 36.51, totalCost: 73020, realizedProfitLoss: 0, close: 100, tradeDate: '2026-10-16', dayClose: 100, dayCloseTradeDate: '2026-10-16', priceChange: 2 }] } })
    if (p === '/api/core/transactions' && m === 'GET') return route.fulfill({ json: { transactions: transactions[url.searchParams.get('symbol')] ?? [] } })
    if (p === '/api/core/shares' && m === 'GET') return route.fulfill({ json: { shares: [] } })
    if (p === '/api/core/holdings/realized' && m === 'GET') return route.fulfill({ json: { from: null, to: null, symbols: [{ symbol: '2330', realizedProfitLoss: '230000', costBasis: '294830', excludedSellCount: 0, excludedShares: 0 }], tradeStats: { sellCount: 1, winCount: 1, lossCount: 0, winRate: '1', averageWin: '230000', averageLoss: null, profitFactor: null, averageHoldingDays: '700' }, totalRealizedProfitLoss: '230000', totalCostBasis: '294830', excludedSellCount: 0, excludedShares: 0 } })
    // 報價（公開的讀取 POST）：收盤 100、漲 2（2.04%，2026-11-22 起漲跌是參考價口徑的 livePriceChange）——卡片上有市值和漲跌色，數字寬度與對比也一起量到
    if (p === '/api/core/screener/values' && m === 'POST') {
      const body = JSON.parse(req.postData() ?? '{}')
      return route.fulfill({ json: { entries: body.symbols.map(symbol => ({ symbol, values: Object.fromEntries(body.columns.map(({ field }) => [field, { value: field === 'livePriceChange.EOD' ? '2' : field === 'livePriceChangeRate.EOD' ? '2.04' : '100', knowledgeDate: '2026-10-16', nullReason: null }])) })) } })
    }
    if (m === 'GET' || /identitytoolkit|securetoken/.test(url.host + p)) return route.continue()
    blocked.push(`${m} ${p}`)
    return route.abort()
  })
}
const axe = async page => (await new AxeBuilder({ page }).include('.symbol-table__cards').analyze()).violations.map(v => `${v.id}(${v.nodes.length})`).join(',') || '0'

const browser = await chromium.launch()
const storageState = await signedInState(browser, base, mock)

const ctx = await browser.newContext({ viewport: { width: 375, height: 700 }, isMobile: true, hasTouch: true, storageState })
await mock(ctx)
const page = await ctx.newPage()
const open = async (path) => {
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 180000 }); await page.waitForTimeout(2000)
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
}

console.log('持股總覽 375')
await open('/holdings')
const card = page.locator('.symbol-table__card', { hasText: '2330' })
const toggle = card.locator('.symbol-table__toggle')
const foot = () => card.evaluate((el) => {
  const last = el.lastElementChild
  return { last: last.classList.contains('symbol-table__toggle'), widths: [el.clientWidth, last.getBoundingClientRect().width], expanded: last.getAttribute('aria-expanded') }
})
let state = await foot()
check(state.last && state.widths[0] === state.widths[1], `收著：明細是卡片最後一個、整張卡片寬（${state.widths.join('／')}）`)
if (dir) await page.locator('.symbol-table__cards').screenshot({ path: `${dir}/cards-collapsed.png` })

await toggle.click(); await page.waitForTimeout(1500)
state = await foot()
check(state.last && state.expanded === 'true', '展開：明細還在最底下（內容長在它上面），aria-expanded=true')
const rights = await card.evaluate(el => [...el.querySelectorAll('.holdings-card__row dd')].map(node => Math.round(node.getBoundingClientRect().right)))
check(rights.length >= 5 && new Set(rights).size === 1, `卡片的列數字右緣切齊（${[...new Set(rights)].join('／')}，${rights.length} 個）`)
const ledgerText = (await card.locator('.ledger').innerText()).replace(/\s+/g, ' ')
check(ledgerText.includes('9 筆交易 股數 成交價') && !/現在持有|已經賣出/.test(ledgerText), `下面只有交易（${ledgerText.slice(0, 40)}…）`)
const cardText = (await card.innerText()).replace(/\s+/g, ' ')
check(cardText.startsWith('台積電 2330・300 股') && cardText.includes('平均成本 660 總成本 198,000 元 已實現損益 ▲ +230,000 元'), `股數在代號後面，成本與已實現損益在上面那一串（${cardText.slice(0, 150)}）`)
// 點一筆就開那一筆的編輯，刪除在視窗的左下角；不改就關掉
await card.locator('.ledger tbody tr').first().click(); await page.waitForTimeout(800)
const editDialog = page.getByRole('dialog', { name: '編輯交易' })
check(await editDialog.isVisible() && await editDialog.getByRole('button', { name: '刪除這一筆' }).isVisible(), '點一筆開編輯，視窗裡有「刪除這一筆」')
await editDialog.getByRole('button', { name: '取消' }).click(); await page.waitForTimeout(600)
check(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) === 0, '沒有橫向捲動')
await page.mouse.move(0, 0); await page.waitForTimeout(800)
const violations = await axe(page)
check(violations === '0', `axe 0（${violations}）`)
if (dir) await page.locator('.symbol-table__cards').screenshot({ path: `${dir}/cards-expanded.png` })

await toggle.evaluate(el => el.scrollIntoView({ block: 'end' })); await page.waitForTimeout(300)
const before = await card.evaluate(el => Math.round(el.getBoundingClientRect().top))
await toggle.click(); await page.waitForTimeout(600)
const after = await card.evaluate(el => ({ top: el.getBoundingClientRect().top, bottom: el.getBoundingClientRect().bottom, header: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-header-height')) }))
check(before < 0 && after.top >= after.header && after.bottom <= 700, `捲到底才收合（卡片頂在 ${before}）：卡片捲回頁首下面（${Math.round(after.top)}～${Math.round(after.bottom)}）`)

// 分割自動入帳的列（業務中台 source "split-event"）：寫出是哪一種、前後股數，不能改也不能刪
const splitCard = page.locator('.symbol-table__card', { hasText: '0056' })
await splitCard.locator('.symbol-table__toggle').click(); await page.waitForTimeout(1500)
const ledgerRows = (await splitCard.locator('.ledger tbody tr').allInnerTexts()).map(text => text.replace(/\s+/g, ' '))
check(ledgerRows.some(text => text.includes('分割') && text.includes('1,000 → 2,000')), '分割列寫出類型與前後股數')
check(ledgerRows.some(text => text.includes('面額變更') && text.includes('800 → 1,000')), '面額變更列寫出類型與前後股數')
const systemRow = splitCard.locator('.ledger tbody tr', { hasText: '面額變更' })
check(await systemRow.getByRole('button').count() === 1 && await systemRow.getByRole('button', { name: /^說明：/ }).count() === 1, '系統記的列沒有編輯、刪除，只有說明')
await systemRow.getByRole('button', { name: /^說明：/ }).click(); await page.waitForTimeout(500)
check(await page.getByText('系統自動記的').filter({ visible: true }).count() === 1, '點說明寫出是系統記的')
await page.keyboard.press('Escape')

console.log('已實現損益 375')
await open('/holdings/realized')
const rcard = page.locator('.symbol-table__card', { hasText: '2330' })
// 報酬率 ＝ 230,000 ÷ 294,830
check((await rcard.innerText()).includes('▲ +230,000 元 +78.01%'), '卡片：已實現損益後面寫報酬率 +78.01%')
check((await page.locator('.realized-page__answer').innerText()).includes('報酬率 +78.01%'), '答句寫出合計報酬率')
await rcard.locator('.symbol-table__toggle').click(); await page.waitForTimeout(1500)
const word = await rcard.locator('.ledger__word', { hasText: '期間內' }).evaluate(el => el.getClientRects().length)
check(word === 1, '「賣出（期間內）」整段在同一行')
const realizedViolations = await axe(page)
check(realizedViolations === '0', `axe 0（${realizedViolations}）`)

// 觸控的 44px 下限只撐日期框裡面的框，外框寫死 32px 時多出的 12px 伸出去蓋住下一行
const openDatePanel = async () => {
  await page.getByRole('button', { name: '記一筆交易' }).first().click()
  const dialog = page.getByRole('dialog', { name: '記一筆交易' })
  await dialog.waitFor(); await page.waitForTimeout(600)
  await dialog.locator('.el-date-editor input').click(); await page.waitForTimeout(600)
  return dialog
}
const datePanel = () => page.evaluate(() => {
  const panel = [...document.querySelectorAll('.el-date-picker')].find(el => el.getClientRects().length)
  const mid = el => { const box = el.getBoundingClientRect(); return (box.top + box.bottom) / 2 }
  const label = panel.querySelector('.el-date-picker__header-label')
  const arrows = [...panel.querySelectorAll('.el-date-picker__header .el-picker-panel__icon-btn')].filter(el => el.getClientRects().length)
  const box = panel.getBoundingClientRect()
  return { off: Math.max(...arrows.map(el => Math.round(Math.abs(mid(el) - mid(label))))), left: Math.round(box.left), right: Math.round(box.right), width: document.documentElement.clientWidth }
})
console.log('記一筆交易 375')
await open('/holdings')
const recordDialog = await openDatePanel()
const date = await recordDialog.evaluate((el) => {
  const editor = el.querySelector('.el-date-editor')
  const frame = editor.querySelector('.el-input__wrapper').getBoundingClientRect()
  return { outer: Math.round(editor.getBoundingClientRect().height), frame: Math.round(frame.height), width: Math.round(frame.width), quantity: Math.round(el.querySelector('.el-input-number').getBoundingClientRect().width), value: editor.querySelector('input').value }
})
check(date.outer === date.frame, `交易日期的外框跟裡面的框一樣高（${date.outer}／${date.frame}）`)
check(date.width === date.quantity, `交易日期跟股數一樣寬（${date.width}／${date.quantity}）`)
const expectedDate = holdingsLatestTradingDay(taipeiToday, calendarDates)
check(expectedDate !== holdingsLatestTradingDay(taipeiToday) && date.value === expectedDate.replaceAll('-', '/'), `交易日期預設是最近一個交易日（${date.value}；清單把 ${calendarDates.at(-1).date}～${taipeiToday} 列成休市）`)
const header = await datePanel()
check(header.off <= 1, `日期面板：箭頭跟年月字同一列置中（差 ${header.off}px）`)
console.log('記一筆交易 320')
await page.setViewportSize({ width: 320, height: 700 })
await open('/holdings')
await openDatePanel()
const narrow = await datePanel()
check(narrow.left >= 0 && narrow.right <= narrow.width, `日期面板放得下（${narrow.left}～${narrow.right}，畫面 ${narrow.width}）`)

await browser.close()
console.log(`被擋下的寫入： ${JSON.stringify(blocked)}`)
if (failures) { console.log(`\n${failures} 項失敗`); process.exit(1) }
console.log('\n全部通過')
