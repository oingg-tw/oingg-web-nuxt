// 持股明細的兩種檢視（2026-11-14，使用者：「持股管理 也要有地方可以切換顯示的欄位，共用欄位設定」，看過設計圖選方案 A：「A很好，請這樣做」）：
//   - 標題列有「損益／指標」切換與傳給朋友；選了哪一個記在 cookie，重新整理還是那一個
//   - 損益：一張持股表、全部類別一起；寬螢幕名稱下面一行是代號與股數（00878・1,000 股），「明細」是無框文字鈕；市值下面是總成本、未實現損益下面是已實現損益
//     （2026-11-14「合併成兩行的格子」），損益、報酬率、今日漲跌各一欄（2026-12-24「不要疊在一起」）；這個檢視不問指標（不呼叫 /etf-screener）
//   - 損益與指標同一條斷點（使用者：「「損益」和「指標」我認為可以用同樣斷點」）：持股明細這一塊 722 起兩個都是表格、721 兩個都是卡片（表格本身在卡片框線裡滿 720，2026-12-06）；
//     722 的損益表也放得下、不左右捲
//   - 切換損益／指標時順序沿用（2026-11-19，使用者：「切換膠囊的時候 在上面的還是要在上面 不然對不到位置」）：指標每一段照損益的先後，
//     回到損益照指標由上到下，排序選單寫「沿用指標的順序」
//   - 指標：每一類一段，表格同觀察清單（代號、名稱、那一類的欄位組合）；選單換組合＝那一類的預設；欄位設定有組合就改那一組，基本欄位就新增
//     一組「顯示欄位 N」（同篩選，2026-12-08）並設成預設
//   - 手機：損益是持股自己的卡片，指標是篩選的卡片；沒有橫向捲動。2026-11-14 的手機整理：總覽每一列左右（名稱左、金額右）、未計入收成一行、
//     頁首兩顆並排；持股明細的標題列照方案 B（標題、切換、沒有框的分享同一行）；排序照 C 方案（2026-11-15，同篩選）：有框的下拉加方向鈕，
//     寬螢幕損益的表頭打開指標同一個選單（只有排序）
//   - 損益的表頭：排序圖示在欄名後面，每一欄都是（2026-12-06）
//   - 匯出 CSV（2026-12-08，使用者選「畫面是哪個就匯哪個」）：損益是持股表的欄、數字是原始值、有 BOM；指標每一類一段、段落前寫類別
//   - 重新整理時骨架跟資料一樣高（兩種檢視、寬窄都量；名稱長的 ETF 00878 也在）；登入後沒有 hydration 警告；axe 亮、暗
// 持股、交易紀錄、欄位組合、方案是攔截的假資料（寫入記下來比對，其他寫入一律擋下），指標數字讀真的本機業務中台。
//
// Run: 本機 dev（:3000）與業務中台開著，node --env-file=.env scripts/check-holdings-columns.mjs（要 A11Y_TEST_EMAIL／A11Y_TEST_PASSWORD；
// BASE= 換伺服器；DIR=資料夾 存截圖）
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { signedInState } from './sign-in.mjs'

const base = process.env.BASE ?? 'http://localhost:3000'
const dir = process.env.DIR
let failures = 0
const check = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }

const preset = (id, name, isDefault, fields) => ({ id, name, isDefault, columns: fields.map(field => ({ field })), createdAt: 'x', updatedAt: 'y' })
const MIXED = ['2330', '0050', '00878', '2881A']
const newState = symbols => ({
  symbols,
  presets: {
    common: [preset('c1', '估值兩欄', true, ['peRatio.TTM', 'grossMargin.Q']), preset('c2', '反過來', false, ['grossMargin.Q', 'peRatio.TTM'])],
    etf: [preset('e1', '看配息與成本', true, ['trailing12MonthDistributionYieldPct.snapshot', 'premiumDiscountPct.snapshot'])],
    preferred: []
  },
  writes: [],
  blocked: [],
  etfReads: 0,
  delayMs: 0
})
const holding = symbol => ({ symbol, quantity: 1000, costUnknownQuantity: 0, averageCost: 50, totalCost: 50000, realizedProfitLoss: 0, close: 100, tradeDate: '2026-11-13', dayClose: 100, dayCloseTradeDate: '2026-11-13', priceChange: 2 })
const tx = symbol => ({ id: `t-${symbol}`, portfolioId: 'p-a', symbol, action: 'BUY', quantity: 1000, price: 50, fee: 20, tax: 0, tradeDate: '2024-01-12', note: null, source: null, externalRef: null, importId: null, costUnknown: false })

const mock = (ctx, state) => ctx.route('**/*', async (route) => {
  const req = route.request(); const url = new URL(req.url()); const p = url.pathname; const m = req.method()
  const body = () => JSON.parse(req.postData() ?? '{}')
  if (p === '/api/core/billing/entitlement' && m === 'GET') return route.fulfill({ json: { tier: 'FREE', source: 'none', status: null, currentPeriodEndsAt: null, trialEndsAt: null, renewalMode: null, quotas: { watchlistItemCount: 10, customHoldingColumnCount: 10, screenerPresetCount: 3, columnPresetCount: 5 }, usage: {} } })
  if (p === '/api/core/billing/plans' && m === 'GET') return route.fulfill({ json: { plans: [] } })
  if (p === '/api/core/portfolios' && m === 'GET') return route.fulfill({ json: { portfolios: [{ id: 'p-a', name: '元大', brokerCode: null, position: 0, createdAt: '2026-10-01T00:00:00Z' }] } })
  if (p === '/api/core/holdings' && m === 'GET') {
    if (state.delayMs) await new Promise(resolve => setTimeout(resolve, state.delayMs))
    return route.fulfill({ json: { holdings: state.symbols.map(holding) } })
  }
  if (p === '/api/core/transactions' && m === 'GET') return route.fulfill({ json: { transactions: [tx(url.searchParams.get('symbol'))] } })
  if (p === '/api/core/shares' && m === 'GET') return route.fulfill({ json: { shares: [] } })
  if (p === '/api/core/screener/column-presets' && m === 'GET') return route.fulfill({ json: { columnPresets: state.presets[url.searchParams.get('universe')] } })
  if (p === '/api/core/screener/column-presets' && m === 'POST') {
    const { universe, name, columns } = body()
    state.writes.push(`POST ${universe} ${name} ${columns.map(column => column.field).join(',')}`)
    const created = preset(`new-${universe}`, name, false, columns.map(column => column.field))
    state.presets[universe].push(created)
    return route.fulfill({ json: { columnPreset: created } })
  }
  if (p.startsWith('/api/core/screener/column-presets/') && m === 'PATCH') {
    const id = p.split('/').at(-1)
    const patch = body()
    state.writes.push(`PATCH ${id} ${JSON.stringify(patch)}`)
    const list = Object.values(state.presets).find(sets => sets.some(set => set.id === id))
    if (patch.isDefault === true) for (const set of list) set.isDefault = false
    Object.assign(list.find(item => item.id === id), patch)
    return route.fulfill({ json: { columnPreset: list.find(item => item.id === id) } })
  }
  if (p === '/api/core/etf-screener') state.etfReads++
  if (m === 'GET' || p === '/api/core/screener/values' || p === '/api/core/etf-screener' || /identitytoolkit|securetoken/.test(url.host + p)) return route.continue()
  state.blocked.push(`${m} ${p}`)
  return route.abort()
})

const browser = await chromium.launch()
const storageState = await signedInState(browser, base, context => mock(context, newState(['2330'])))

const newContext = async (width, state, { view, dark } = {}) => {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, storageState, isMobile: width < 768, hasTouch: width < 768 })
  if (view) await ctx.addCookies([{ name: 'holdings-view', value: view, url: base }])
  if (dark) await ctx.addCookies([{ name: 'theme-mode', value: '%22DARK%22', url: base }])
  await mock(ctx, state)
  return ctx
}
const settled = async (page) => {
  await page.waitForFunction(() => !document.querySelector('.holdings-page__list-head .app-skeleton, .view-table .app-skeleton, .holdings-kind .app-skeleton'), null, { timeout: 60000 })
  await page.waitForTimeout(2500)
}
// 登入後的 hydration（check-hydration.mjs 只開訪客版）：每一頁、每次重新整理都聽主控台
const hydration = []
const open = async (ctx) => {
  const page = await ctx.newPage()
  page.on('console', (message) => { if (/hydrat|mismatch/i.test(message.text())) hydration.push(message.text().slice(0, 200)) })
  await page.goto(`${base}/holdings`, { waitUntil: 'networkidle', timeout: 180000 })
  await settled(page)
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
  return page
}
const shot = (page, name) => (dir ? page.screenshot({ path: `${dir}/holdings-columns-${name}.png`, fullPage: true }) : null)
const axe = async (page, include) => (await new AxeBuilder({ page }).include(include).analyze()).violations.map(v => `${v.id}(${v.nodes.length})`).join(',') || '0'
const sectionOf = (page, label) => page.locator(`.holdings-kind[aria-label="${label}"]`)
// 表頭按鈕後面藏著給讀屏的排序狀態（「，由大到小排序中」），只比欄名
// 一顆表頭按鈕一個欄名（兩行的格子是同一格兩顆）；按鈕後面藏著排序狀態「，由大到小排序中」
const pnlHeaders = page => page.locator('.view-table .el-table__header-wrapper thead .symbol-table__head').allInnerTexts().then(list => list.map(text => text.split('，')[0].trim()))
const metricHeaders = section => section.locator('.smt-table-view .el-table__header-wrapper thead th').allInnerTexts().then(list => list.map(text => text.trim()))
const metricCell = async (section, symbol, header) => {
  const headers = await metricHeaders(section)
  return (await section.locator('.smt-table-view .el-table__body tr.el-table__row', { hasText: symbol }).locator('td').nth(headers.findIndex(text => text.startsWith(header))).innerText()).trim()
}
// 顯示欄位同篩選的下拉（ScreenerPresetSelect，2026-11-14「欄位組合也比照確保ux一致性」）
const pick = async (page, section, name) => {
  await section.locator('.screener-preset-select__select').click()
  await page.locator('.el-select-dropdown__item:visible', { hasText: name }).first().click()
  await page.waitForTimeout(2000)
}
const saveWithout = async (page, section, column) => {
  await section.locator('.smt-toolbar__settings').click()
  const dialog = page.getByRole('dialog', { name: '欄位設定' })
  await dialog.waitFor({ state: 'visible' })
  await dialog.getByRole('button', { name: new RegExp(`移除「${column}」`) }).click()
  await dialog.getByRole('button', { name: '儲存' }).click()
  await page.waitForTimeout(2000)
}
// 2026-11-19 報酬率自己一欄（「我主要希望把報酬率與損益拆開」）；2026-12-24 今日漲跌自己一欄；總成本在市值下面、已實現損益在未實現損益下面，股數在代號後面（使用者選丙）
// 表格 899 寬起名稱後面多一格收盤價／平均成本（2026-12-21，使用者「都按照建議實作」）；1440 的表格 1145 寬
const HOLDING_HEADERS = ['名稱', '收盤價', '平均成本', '市值', '總成本', '未實現損益', '已實現損益', '報酬率', '今日漲跌', '預估年股利']
// 表頭黏在頁首下面，同篩選（2026-11-14「為什麼股票篩選表格可以貼頂表頭 但是 持股明細表格沒有貼頂」）：捲到表格裡 40px，量表頭離頁首下緣多遠。
// 量的時候視窗矮一點：四檔的頁面在 900 高時捲不到那麼深
const stuckGap = async (page, selector) => {
  const size = page.viewportSize()
  await page.setViewportSize({ width: size.width, height: 420 })
  const gap = await page.evaluate(async (sel) => {
    const table = document.querySelector(sel)
    const root = getComputedStyle(document.documentElement)
    const top = (parseFloat(root.getPropertyValue('--app-header-height')) || 0) + (parseFloat(root.getPropertyValue('--app-banner-height')) || 0)
    window.scrollTo(0, table.getBoundingClientRect().top + window.scrollY - top + 40)
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return Math.round(table.querySelector('.el-table__header-wrapper').getBoundingClientRect().top - top)
  }, selector)
  await page.setViewportSize(size)
  return gap
}

console.log('損益（1440，預設）')
{
  const state = newState(MIXED)
  const ctx = await newContext(1440, state)
  const page = await open(ctx)
  check(await page.getByRole('radio', { name: '損益' }).isChecked(), '標題列的切換在「損益」')
  check(await page.locator('.holdings-page__list-head .holdings-page__share').count() === 1, '傳給朋友在標題列')
  check(await page.locator('.holdings-kind').count() === 0 && await page.locator('.view-table').count() === 1, '一張表，不分段')
  const headers = await pnlHeaders(page)
  check(HOLDING_HEADERS.every((header, i) => headers[i] === header), `持股的欄：${headers.join(',')}`)
  const subs = await page.locator('.view-table .el-table__body .symbol-table__sub').allInnerTexts()
  check(['2330', '0050', '00878', '2881A'].every(code => subs.includes(`${code}・1,000 股`)), `名稱下面是代號與股數：${subs.join('、')}`)
  check(await page.locator('.view-table .el-tag').count() === 0, '表格裡不再有類別標籤')
  check(await page.locator('.view-table .el-table__body td .el-button.is-text[aria-expanded]').count() === 4, '「明細」是無框文字鈕')
  // 名稱後面那一格：收盤價在上、平均成本在下，都寫到小數 2 位；表格寫了，展開的明細就不再列這兩個（td 0 是隱藏的展開欄）
  const topRow = page.locator('.view-table .el-table__body tr.el-table__row').first()
  const priceCell = (await topRow.locator('td').nth(2).innerText()).replace(/\s+/g, ' ').trim()
  check(priceCell === '100.00 50.00', `收盤價在上、平均成本在下，小數 2 位（${priceCell}）`)
  await topRow.getByRole('button', { name: /明細/ }).click()
  // 讀屏器（2026-12-22）：資料那張表有名字、欄名、列標題（useElTableA11y）；展開的交易紀錄是一般的表格
  await page.locator('.view-table .ledger tbody tr').first().waitFor({ timeout: 10000 }).catch(() => {})
  const readable = await page.locator('.view-table .el-table').evaluateAll(tables => tables.map((table) => {
    const body = table.querySelector('.el-table__body')
    const names = [...body.tHead?.rows[0].cells ?? []].map(th => th.textContent)
    return { label: body.getAttribute('aria-label'), names, ok: names.every(Boolean) && names.length === table.querySelector('.el-table__header').rows[0].cells.length && [...body.tBodies[0].rows].filter(row => row.cells.length === names.length).every(row => [...row.cells].some(cell => cell.getAttribute('role') === 'rowheader')) }
  }))
  check(readable.map(table => table.label).join('、') === '持股' && readable.every(table => table.ok), `讀屏器：表格有名字、欄名、列標題（${JSON.stringify(readable)}）`)
  await page.waitForTimeout(500)
  // 展開只有交易（總成本這些在上面那張表），數字排在上面同一欄底下
  const ledger = await page.locator('.view-table .ledger').evaluate((el) => {
    const rights = cells => [...cells].map(cell => Math.round(cell.getBoundingClientRect().right))
    return { text: el.innerText.replace(/\s+/g, ' '), own: rights(el.querySelectorAll('thead th')), above: rights([...document.querySelectorAll('.view-table .el-table__header thead th')].slice(1, 5)) }
  })
  check(ledger.text.includes('1 筆交易 成交價 股數 費稅') && !ledger.text.includes('現在持有'), `展開只有交易（${ledger.text}）`)
  check(ledger.own.every((right, i) => Math.abs(right - ledger.above[i]) <= 1), `交易的欄跟上面同寬（${ledger.own.join('、')}／${ledger.above.join('、')}）`)
  // 整列點下去也能收合
  await topRow.locator('td').nth(4).click()
  await page.waitForTimeout(400)
  check(await page.locator('.view-table .ledger').count() === 0, '點持股那一列就收合')
  await topRow.locator('td').nth(4).click()
  await page.waitForTimeout(400)
  await topRow.getByRole('button', { name: /收合/ }).click()
  // 最後一列沒有底線（全站表格），少 1px，不算
  const heights = await page.locator('.view-table .el-table__body tr.el-table__row').evaluateAll(rows => rows.slice(0, -1).map(row => Math.round(row.getBoundingClientRect().height)))
  check(new Set(heights).size === 1, `每列一樣高，名稱長的 00878 也是（${heights.join('、')}）`)
  const overflow = await page.evaluate(() => { const wrap = document.querySelector('.view-table .el-scrollbar__wrap'); return wrap.scrollWidth - wrap.clientWidth })
  check(overflow <= 0, `放得下、不左右捲（${overflow}）`)
  check(state.etfReads === 0, `損益檢視不問指標（/etf-screener ${state.etfReads} 次）`)
  await shot(page, 'pnl-1440')
  check(await axe(page, '.holdings-page__list-head, .view-table') === '0', 'axe（損益）')
  // 排序圖示在欄名後面，每一欄都是（2026-12-06，使用者問「為什麼有的排序icon在中文前面有些在後面？」之後「按照建議」）
  const iconsBefore = await page.evaluate(() => [...document.querySelectorAll('.view-table .el-table__header-wrapper .symbol-table__head')].filter((head) => {
    const icon = head.querySelector('.sort-icon')?.getBoundingClientRect()
    const text = [...head.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
    if (!icon || !text) return true
    const range = document.createRange()
    range.selectNodeContents(text)
    return icon.left < range.getBoundingClientRect().right - 1
  }).map(head => head.textContent.split('，')[0].trim()))
  check(iconsBefore.length === 0, `損益：排序圖示在欄名後面（${iconsBefore.join('、') || '每一欄都是'}）`)
  // 方案 A（2026-11-14）：點表頭打開指標檢視同一個選單，只有排序；選了表格照著排（代號由大到小：2881A 在最前面）
  const nameHead = page.locator('.view-table .symbol-table__head', { hasText: '名稱' })
  await nameHead.click()
  const menuItems = (await page.locator('.column-menu:visible [role="menuitem"]').allInnerTexts()).map(text => text.replace(/\s+/g, ''))
  await page.locator('.column-menu:visible [role="menuitem"]', { hasText: '由大到小' }).click()
  await page.waitForTimeout(300)
  const firstRow = (await page.locator('.view-table .el-table__body tr.el-table__row').first().innerText()).replace(/\s+/g, ' ')
  check(menuItems.join('、') === '↑由小到大、↓由大到小' && firstRow.includes('2881A') && (await nameHead.innerText()).includes('由大到小排序中'), `表頭選單只有排序，選了照著排（${menuItems.join('、')}；第一列 ${firstRow.slice(0, 20)}）`)
  const pnlGap = await stuckGap(page, '.view-table')
  check(pnlGap === 0, `損益：捲到表格中段，表頭黏在頁首下面（差 ${pnlGap}px）`)
  await page.evaluate(() => window.scrollTo(0, 0))

  console.log('切到指標')
  await page.locator('.el-radio-button', { hasText: '指標' }).click()
  await settled(page)
  check((await ctx.cookies()).find(cookie => cookie.name === 'holdings-view')?.value === 'metrics', '記在 cookie')
  // 切換時順序沿用（2026-11-19，使用者：「切換膠囊的時候 在上面的還是要在上面 不然對不到位置」）：損益剛照代號由大到小排，
  // ETF 這一段就是 00878 在 0050 前面（沒沿用的話照市值，四檔一樣大，是持股原本的 0050、00878）
  const etfCodes = await sectionOf(page, 'ETF').locator('.smt-table-view .el-table__body tr.el-table__row').evaluateAll(rows => rows.map(row => row.querySelector('td')?.innerText.trim()))
  check(JSON.stringify(etfCodes) === '["00878","0050"]', `指標沿用損益的順序（ETF：${etfCodes.join('、')}）`)
  const labels = await page.locator('.holdings-kind').evaluateAll(list => list.map(el => el.getAttribute('aria-label')))
  check(JSON.stringify(labels) === '["普通股","ETF","特別股"]', `三段依序：${labels}`)
  check(JSON.stringify(await page.locator('.holdings-kind__title').allInnerTexts()) === '["普通股1 檔","ETF2 檔","特別股1 檔"]', '每段的標題寫檔數')
  // 顯示欄位那一組靠左，同篩選結果（2026-11-26，使用者：「持股管理 顯示欄位 UI Group請靠左 這樣才跟篩選那邊使用體感相近」）：
  // 標題自己一排，下面那一排從卡片左緣 16px 排起，欄位設定接在後面 8px
  const toolbars = await page.locator('.holdings-kind').evaluateAll(list => list.map((section) => {
    const row = section.querySelector('.smt-toolbar__row')
    const [title, group, settings] = [...row.children].map(el => el.getBoundingClientRect())
    const card = section.querySelector('.watchlist-table__card').getBoundingClientRect()
    return { titleAlone: title.bottom <= group.top, groupLeft: Math.round(group.left - card.left), settingsGap: Math.round(settings.left - group.right), sameRow: Math.abs(settings.top - group.top) < 4 }
  }))
  check(toolbars.every(item => item.titleAlone && item.groupLeft === 17 && item.settingsGap === 8 && item.sameRow), `顯示欄位那一組靠左、標題自己一排（${JSON.stringify(toolbars[0])}）`)
  const common = sectionOf(page, '普通股')
  const commonHeaders = await metricHeaders(common)
  check(commonHeaders[0] === '代號' && commonHeaders[1] === '名稱' && commonHeaders[2].startsWith('交易所 本益比') && commonHeaders[3].startsWith('毛利率') && commonHeaders.length === 4, `代號、名稱接那一類的欄位組合，沒有持股的欄：${commonHeaders.join(',')}`)
  const pe = await metricCell(common, '2330', '本益比')
  const gm = await metricCell(common, '2330', '毛利率')
  check(/\d/.test(pe) && gm.endsWith('%'), `指標有值：本益比 ${pe}、毛利率 ${gm}`)
  check(state.etfReads > 0, '切到指標才問 ETF 的數字')
  // 每一類一列顯示欄位，同普通股篩選：下拉寫著那一組，旁邊是＋新增、管理、欄位設定
  check((await common.locator('.screener-preset-select__select').innerText()).trim() === '估值兩欄' && await common.getByRole('button', { name: '管理顯示欄位' }).isVisible() && await common.getByRole('button', { name: '新增欄位組合' }).isVisible() && await common.locator('.smt-toolbar__settings').isVisible(), '顯示欄位同篩選：下拉、新增、管理、欄位設定')
  const metricsGap = await stuckGap(page, '.holdings-kind[aria-label="ETF"] .smt-table-view')
  check(metricsGap === 0, `指標：捲到表格中段，表頭黏在頁首下面（差 ${metricsGap}px）`)
  await page.evaluate(() => window.scrollTo(0, 0))
  await shot(page, 'metrics-1440')
  check(await axe(page, '.holdings-page__metrics') === '0', 'axe（指標）')

  await pick(page, common, '反過來')
  check(state.writes.at(-1) === 'PATCH c2 {"isDefault":true}', `選一組＝那一類的預設（${state.writes.at(-1)}）`)
  const swapped = await metricHeaders(common)
  check(swapped[2].startsWith('毛利率') && swapped[3].startsWith('交易所 本益比'), `換順序：${swapped.join(',')}`)
  await saveWithout(page, sectionOf(page, 'ETF'), '折溢價率')
  check(state.writes.at(-1) === 'PATCH e1 {"columns":[{"field":"trailing12MonthDistributionYieldPct.snapshot"}]}', `有組合：改那一組（${state.writes.at(-1)}）`)
  await saveWithout(page, sectionOf(page, '特別股'), '最差殖利率 YTW')
  check(state.writes.some(write => write.startsWith('POST preferred 顯示欄位 ') && !write.includes('ytwPct')), `基本欄位：新增一組「顯示欄位 N」（${state.writes.filter(write => write.startsWith('POST')).join('｜')}）`)
  check(state.writes.at(-1) === 'PATCH new-preferred {"isDefault":true}', '新增的那組設成預設')
  check(state.blocked.length === 0, `沒有其他寫入（${state.blocked.join(',') || '無'}）`)

  // 反過來：指標裡 ETF 改照代號由小到大，回到損益就照指標由上到下（普通股、ETF、特別股接起來），排序選單寫「沿用指標的順序」
  await sectionOf(page, 'ETF').locator('button.screener-result-table__head[data-field="symbol"]').click()
  await page.locator('.column-menu:visible [role="menuitem"]', { hasText: '由小到大' }).click()
  await page.waitForTimeout(300)
  await page.locator('.el-radio-button', { hasText: '損益' }).click()
  await settled(page)
  const pnlCodes = await page.locator('.view-table .el-table__body tr.el-table__row').evaluateAll(rows => rows.map(row => row.querySelector('.symbol-table__sub')?.textContent.split('・')[0].trim()))
  const sortValue = await page.locator('.symbol-table__toolbar select').inputValue()
  check(JSON.stringify(pnlCodes) === '["2330","0050","00878","2881A"]' && sortValue === 'inherited', `損益沿用指標的順序（${pnlCodes.join('、')}；排序選單 ${sortValue}）`)
  await ctx.close()

  const darkContext = await newContext(1440, newState(MIXED), { dark: true, view: 'metrics' })
  const dark = await open(darkContext)
  check(await axe(dark, '.holdings-page__metrics') === '0', 'axe（指標、暗）')
  await dark.locator('.el-radio-button', { hasText: '損益' }).click()
  await settled(dark)
  check(await axe(dark, '.holdings-page__list-head, .view-table') === '0', 'axe（損益、暗）')
  await darkContext.close()
}

console.log('匯出 CSV（1440）')
{
  const state = newState(MIXED)
  const ctx = await newContext(1440, state, { view: 'pnl' })
  const page = await open(ctx)
  const exportFile = async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '匯出 CSV' }).click()])
    return { name: download.suggestedFilename(), text: readFileSync(await download.path(), 'utf8') }
  }
  const pnl = await exportFile()
  const pnlLines = pnl.text.replace(/^\uFEFF/, '').split('\r\n')
  check(pnl.text.startsWith('\uFEFF'), 'CSV 開頭有 BOM（Excel 才認得 UTF-8）')
  check(/^持股明細（損益）_.+_\d{4}-\d{2}-\d{2}\.csv$/.test(pnl.name), `檔名寫檢視、帳戶、日期：${pnl.name}`)
  check(pnlLines[0].startsWith('代號,名稱,類別,平均成本（元）,收盤價（元）,股數,市值（元）,總成本（元）,'), `損益的表頭照畫面的欄、帶單位：${pnlLines[0]}`)
  check(pnlLines.length === 1 + MIXED.length, `一檔一列（${pnlLines.length - 1} 列）`)
  const tsmc = pnlLines.find(line => line.startsWith('2330,'))
  check(!!tsmc && tsmc.startsWith('2330,台積電,普通股,50,100,1000,100000,50000,'), `數字是原始值，不寫萬、億：${tsmc}`)
  await page.getByRole('radio', { name: '指標' }).click({ force: true })
  await settled(page)
  const metrics = await exportFile()
  const metricLines = metrics.text.replace(/^\uFEFF/, '').split('\r\n')
  check(metrics.name.startsWith('持股明細（指標）_'), `指標檢視的檔名：${metrics.name}`)
  check(['普通股', 'ETF', '特別股'].every(label => metricLines.includes(label)), `指標每一類一段、段落前寫類別：${metricLines.filter(line => !line.includes(',')).join('｜')}`)
  check(metricLines.filter(line => line.startsWith('代號,名稱,')).length === 3, '每一段有自己的表頭')
  await ctx.close()
}

console.log('損益與指標同一條斷點（持股明細這一塊 722）')
{
  // 直放沒有側欄：視窗寬跟這一塊一比一，調到剛好 722／721
  const listWidth = page => page.evaluate(() => Math.round(document.querySelector('.holdings-page__list-head').getBoundingClientRect().width))
  const fitTo = async (page, width) => {
    for (let i = 0; i < 3 && await listWidth(page) !== width; i++) {
      const size = page.viewportSize()
      await page.setViewportSize({ width: size.width + width - await listWidth(page), height: size.height })
      await page.waitForTimeout(400)
    }
    return listWidth(page)
  }
  const visible = (page, selector) => page.evaluate(sel => [...document.querySelectorAll(sel)].some(element => element.offsetParent), selector)
  for (const view of ['pnl', 'metrics']) {
    const ctx = await newContext(800, newState(MIXED), { view })
    const page = await open(ctx)
    const table = view === 'pnl' ? '.view-table' : '.smt-table-view'
    const wide = await fitTo(page, 722)
    check(wide === 722 && await visible(page, table), `${view}：722 是表格（${wide}）`)
    if (view === 'pnl') {
      const overflow = await page.evaluate(() => { const wrap = document.querySelector('.view-table .el-scrollbar__wrap'); return wrap.scrollWidth - wrap.clientWidth })
      check(overflow <= 0, `pnl：722 放得下、不左右捲（${overflow}）`)
    }
    if (view === 'pnl') {
      const narrowHeaders = await pnlHeaders(page)
      check(['報酬率', '今日漲跌'].every(name => narrowHeaders.includes(name)) && !narrowHeaders.includes('預估年股利'), `pnl：722 今日漲跌自己一欄、預估年股利在明細（${narrowHeaders.join(',')}）`)
      // 展開的交易紀錄：編輯、刪除都在表格裡面，沒有被切掉（2026-12-24，722～815 時交易表比框寬又捲不過去）
      await page.locator('.view-table').getByRole('button', { name: /^明細/ }).first().click()
      await page.waitForTimeout(1200)
      for (const width of [722, 815, 816]) {
        await fitTo(page, width)
        const cut = await page.evaluate(() => {
          const right = document.querySelector('.view-table').getBoundingClientRect().right
          const buttons = [...document.querySelectorAll('.view-table .ledger__tools button')].filter(button => button.offsetParent)
          return { shown: buttons.length, cut: buttons.filter(button => button.getBoundingClientRect().right > right).length }
        })
        check(cut.shown === 2 && cut.cut === 0, `pnl：${width} 展開後的編輯、刪除都看得到（${cut.shown} 顆、切掉 ${cut.cut}）`)
      }
      await page.locator('.view-table').getByRole('button', { name: /^收合/ }).first().click()
      // 收盤價／平均成本與預估年股利：這一塊 901（表格 899）起才有，900 沒有；901 也放得下、不左右捲
      const hasPrice = () => pnlHeaders(page).then(list => list.includes('收盤價'))
      const at900 = await fitTo(page, 900)
      check(at900 === 900 && !await hasPrice(), `pnl：900 沒有收盤價那一欄（${at900}）`)
      const at901 = await fitTo(page, 901)
      const overflow901 = await page.evaluate(() => { const wrap = document.querySelector('.view-table .el-scrollbar__wrap'); return wrap.scrollWidth - wrap.clientWidth })
      check(at901 === 901 && await hasPrice() && overflow901 <= 0, `pnl：901 有收盤價那一欄、不左右捲（${at901}，${overflow901}）`)
    }
    const narrow = await fitTo(page, 721)
    check(narrow === 721 && !await visible(page, table), `${view}：721 是卡片（${narrow}）`)
    await ctx.close()
  }
}

console.log('只有普通股（指標）')
{
  const ctx = await newContext(1440, newState(['2330', '2317']), { view: 'metrics' })
  const page = await open(ctx)
  check(await page.locator('.holdings-kind').count() === 1 && await page.locator('.holdings-kind__title').count() === 0, '一段、沒有標題')
  check(await page.locator('.screener-preset-select').count() === 1, '只有一組顯示欄位')
  await ctx.close()
}

console.log('手機（375）')
{
  const ctx = await newContext(375, newState(MIXED))
  const page = await open(ctx)
  check(await page.locator('.symbol-table__card:visible').count() === 4, '損益：持股卡片')
  check(await page.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth) <= 0, '損益：沒有橫向捲動')
  // 手機整理（2026-11-14）：總覽每一列左右（使用者：「可以跟電腦版一樣左右印刷嗎?」選了「每一列左右」）——名稱同一條左線、金額同一條右線、
  // 名稱跟它的金額同一行；未計入收成一行、頁首兩顆並排；持股明細的標題列照方案 B：375 寬不到 10 檔時標題、切換、分享同一行，
  // 分享是沒有框的一行字、靠右；排序照 C 方案是有框的下拉加方向鈕
  const phone = await page.evaluate(() => {
    const box = el => el.getBoundingClientRect()
    const label = text => [...document.querySelectorAll('.holdings-overview__row dt, .holdings-overview__yield-label')].find(el => el.textContent.trim() === text)
    const amounts = [...document.querySelectorAll('.holdings-overview__row dd:first-of-type')]
    const midOf = el => box(el).top + box(el).height / 2
    const buttons = [...document.querySelectorAll('.holdings-page__actions .el-button')].map(box)
    const excluded = [...document.querySelectorAll('.holdings-page__excluded')].find(el => el.offsetParent !== null)
    const head = document.querySelector('.holdings-page__list-head')
    const share = head.querySelector('.holdings-page__share')
    const mid = el => Math.round(box(el).top + box(el).height / 2)
    const sort = document.querySelector('.symbol-table__toolbar')
    const select = sort.querySelector('.sort-control__select')
    return {
      lefts: ['未實現損益', '今日漲跌', '預估年度股利', '殖利率'].map(text => Math.round(box(label(text)).left)),
      rights: amounts.map(el => Math.round(box(el).right)),
      sameLine: Math.round(Math.abs(midOf(label('未實現損益')) - midOf(amounts[0]))),
      buttons: buttons.map(rect => `${Math.round(rect.top)}+${Math.round(rect.width)}`),
      excluded: excluded && `${excluded.tagName} ${excluded.querySelector('summary')?.textContent.trim()} ${excluded.open}`,
      oneRow: [head.querySelector('.holdings-page__section-title'), head.querySelector('.holdings-page__view'), share].map(mid).every((value, _, all) => Math.abs(value - all[0]) <= 2),
      shareRight: Math.round(box(head).right - box(share).right),
      shareFrame: getComputedStyle(share).borderTopColor,
      sortText: `${sort.querySelector('.sort-control__label').textContent.trim()} ${select.selectedOptions[0].textContent.trim()}`,
      // 下拉的框是內陰影（.app-select），不是 border
      sortFrame: getComputedStyle(select).boxShadow,
      direction: sort.querySelector('.sort-control__direction').textContent.replace('排序方向：', '').trim(),
      sortGap: Math.round(box(sort).top - box(head).bottom)
    }
  })
  check(new Set(phone.lefts).size === 1 && new Set(phone.rights).size === 1 && phone.sameLine <= 4, `總覽每一列左右：名稱同一條左線、金額同一條右線、同一行（${phone.lefts.join('／')}；${phone.rights.join('／')}；差 ${phone.sameLine}px）`)
  check(phone.buttons.length === 2 && phone.buttons[0] === phone.buttons[1], `頁首兩顆同一行、一樣寬（${phone.buttons.join('／')}）`)
  check(phone.excluded === 'DETAILS 未計入：4 檔無股利資料 false', `未計入收成一行（${phone.excluded}）`)
  await page.locator('.holdings-page__excluded summary:visible').click()
  check(/2330/.test(await page.locator('.holdings-page__excluded:visible p').innerText()), '打開未計入：列出是哪幾檔')
  check(phone.oneRow && phone.shareRight === 0 && phone.shareFrame === 'rgba(0, 0, 0, 0)', `標題、切換、傳給朋友同一行，傳給朋友靠右、沒有框（${phone.oneRow}／${phone.shareRight}px／${phone.shareFrame}）`)
  // C 方案（2026-11-15「比照現行篩選」）：有框的排序下拉加方向鈕（SharedSortControl，同篩選），離標題列 8px
  check(phone.sortText === '排序 市值' && phone.direction === '大到小' && phone.sortGap === 8 && /inset/.test(phone.sortFrame) && !phone.sortFrame.startsWith('rgba(0, 0, 0, 0)'), `排序是有框的下拉加方向鈕（${phone.sortText}・${phone.direction}，離標題列 ${phone.sortGap}px，框 ${phone.sortFrame}）`)
  // 換排序是原生選單；換欄時方向回到那一欄的預設（代號小到大），方向鍵再反過來
  await page.getByLabel('排序', { exact: true }).selectOption({ label: '代號' })
  const firstCard = () => page.locator('.symbol-table__card:visible').first().innerText()
  const directionButton = page.locator('.symbol-table__toolbar .sort-control__direction')
  const directionText = () => directionButton.innerText().then(text => text.replace('排序方向：', '').trim())
  check(await page.locator('.symbol-table__toolbar .sort-control__select').inputValue() === 'symbol' && await directionText() === '小到大' && (await firstCard()).includes('0050'), '換排序：選單跟著換、代號小到大')
  await directionButton.click()
  check(await directionText() === '大到小' && (await firstCard()).includes('2881A'), '方向鍵：代號大到小，2881A 在最前面')
  await page.locator('.el-radio-button', { hasText: '指標' }).click()
  await settled(page)
  check(await page.locator('.holdings-kind .smt-card:visible').count() === 4 && await page.locator('.holdings-kind .smt-table-view:visible').count() === 0, '指標：篩選的卡片')
  // C 方案：指標的工具列同篩選結果——類別標題自己一排，下面是欄位選單、整排的「欄位 N 個」、排序下拉加方向鈕。
  // 2026-12-15 起（按鈕的樣式丙）按鈕是淡底、沒有框，要填的下拉才有框
  const framed = await page.evaluate(() => {
    const section = document.querySelector('.holdings-kind')
    const box = el => el.getBoundingClientRect()
    const title = section.querySelector('.holdings-kind__title')
    const columnSet = section.querySelector('.smt-toolbar__row > :not(.holdings-kind__title)')
    const [columnsOpen, select, direction] = ['.smt-columns-open', '.sort-control__select', '.sort-control__direction'].map(selector => section.querySelector(selector))
    return {
      titleAlone: Boolean(title) && box(title).bottom <= box(columnSet).top,
      columnsFull: Math.round(box(columnsOpen).width) === Math.round(box(section.querySelector('.smt-toolbar')).width),
      buttons: [columnsOpen, direction].map(el => { const style = getComputedStyle(el); return `底 ${style.backgroundColor} 框 ${style.borderTopColor}` }),
      selectFrame: getComputedStyle(select).boxShadow
    }
  })
  const tonal = value => !value.startsWith('底 rgba(0, 0, 0, 0)') && value.endsWith('框 rgba(0, 0, 0, 0)')
  check(framed.titleAlone && framed.columnsFull && framed.buttons.every(tonal) && /inset/.test(framed.selectFrame) && !framed.selectFrame.startsWith('rgba(0, 0, 0, 0)'), `指標的工具列同篩選：標題自己一排、「欄位 N 個」整排、按鈕淡底沒有框、下拉有框（${framed.titleAlone}／${framed.columnsFull}／${framed.buttons.join('／')}／下拉 ${framed.selectFrame}）`)
  check(await page.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth) <= 0, '指標：沒有橫向捲動')
  await shot(page, 'metrics-375')
  check(await axe(page, '.holdings-page__metrics') === '0', 'axe（指標卡片）')
  await ctx.close()
}

console.log('重新整理不推動版面（第二次來）')
const measure = page => page.evaluate(() => {
  const top = el => (el ? Math.round(el.getBoundingClientRect().top + window.scrollY) : null)
  const visible = list => [...list].find(el => el.offsetParent !== null)
  const boxes = [...document.querySelectorAll('.holdings-kind')].map(section => `${section.getAttribute('aria-label')}@${top(section)}+${Math.round(section.getBoundingClientRect().height)}`)
  const table = visible(document.querySelectorAll('.view-table, .symbol-table__cards'))
  return { blocks: boxes.length ? boxes.join(' ') : `表@${top(table)}+${Math.round(table?.getBoundingClientRect().height ?? 0)}`, below: top(document.querySelector('.holdings-page__method')) }
})
for (const [width, view] of [[1440, 'pnl'], [1280, 'pnl'], [1440, 'metrics'], [375, 'pnl'], [375, 'metrics']]) {
  const state = newState(MIXED)
  const ctx = await newContext(width, state, { view })
  const page = await open(ctx)
  state.delayMs = 4000
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
  await page.waitForTimeout(1200)
  const skeleton = await measure(page)
  const wasSkeleton = await page.evaluate(() => !!document.querySelector('.view-table .app-skeleton, .symbol-table__cards .app-skeleton, .holdings-kind .app-skeleton'))
  await settled(page)
  const real = await measure(page)
  check(wasSkeleton && skeleton.blocks === real.blocks && skeleton.below === real.below, `${width} ${view}：${skeleton.blocks} → ${real.blocks}；計算方式 ${skeleton.below} → ${real.below}`)
  await ctx.close()
}

check(hydration.length === 0, `登入後沒有 hydration 警告（${hydration.join('｜') || '無'}）`)
await browser.close()
console.log(failures ? `\n${failures} 項沒過` : '\n全部通過')
process.exit(failures ? 1 : 0)
