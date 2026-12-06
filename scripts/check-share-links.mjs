// 分享連結（SharedShareButton、/share/[token]）的行為檢查，2026-10-19。業務中台 的 /shares 與 /public/shares 全部模擬，
// 其他寫入一律擋下（測試帳號不會被寫入）：
//   - 擁有者：預設勾表格上的欄、備註不勾；建立送出的 PUT；網址、焦點、念出狀態、複製；更新欄位；按鈕「分享／已分享」；
//     關閉連結先關對話框、10 秒內不送 DELETE、按復原就不送；10 秒內又建立是先刪舊的再發新網址；讀不到連結狀態時不出現；
//     晚出現時沒有版面位移；持股的「分享頁的標題」（displayName 每次 PUT 都帶）；方案 C 的兩頁（第一頁的「連結設定」摘要、
//     換頁的焦點、建立前後「連結設定」不跳）、連結期限（預設 30 天、換天數直接存、再選一次同一個天數＝延長）、全部帳戶列出包含的
//     帳戶、勾了報酬率提醒推算得出平均成本（2026-11-09）；axe。
//   - 訪客：分享頁的標題（持股是「○○分享的持股」）、noindex、檔數、備註只在分享了才出現、沒有操作欄、找不到是 404；axe。
//   - 加到我的觀察清單：一次 POST /watchlists 帶整批與 sourceShareToken；存過的靠帳號裡的清單認出來。
// 分享頁用站內換頁打開（請求從瀏覽器發，才攔得到）；SSR 那一條這支腳本攔不到，要對 DEV 的真分享連結實際打一次。
//
// Run: 本機 dev（:3000）開著，node --env-file=.env scripts/check-share-links.mjs（要 A11Y_TEST_EMAIL／PASSWORD；DIR＝截圖目錄，可省略）
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { formatSignificantDigits } from '../shared/utils/number-format.ts'
const base = process.env.BASE ?? 'http://localhost:3000'
const dir = process.env.DIR
const shot = async (page, name, fullPage = false) => { if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage }) }
const browser = await chromium.launch()
const TOKEN = 'Zq3x9VbN1mKp7RtY2wLc8A'
const symbols = ['2330', '2317', '0056', '2884', '00878', '2412']
const items = symbols.map((symbol, index) => ({ id: `i-${symbol}`, watchlistId: 'w-1', symbol, note: index === 1 ? '等法說會再看' : null, createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z' }))
const hash = text => [...text].reduce((sum, char) => sum + char.charCodeAt(0), 0)
// 持股（第二階段）：一個帳戶、兩檔。公開資料分兩種：只分享比例（占比、報酬率）與連部位大小一起分享
const TOKEN_H = 'Hq7x2VbN1mKp7RtY2wLc8B'
const holdings = [
  { symbol: '2330', quantity: 1000, costUnknownQuantity: 0, averageCost: 80, totalCost: 80000, realizedProfitLoss: 0, close: 100, tradeDate: '2026-10-16', dayClose: 100, dayCloseTradeDate: '2026-10-16', priceChange: 2 },
  { symbol: '0056', quantity: 2000, costUnknownQuantity: 0, averageCost: 120, totalCost: 240000, realizedProfitLoss: 0, close: 100, tradeDate: '2026-10-16', dayClose: 100, dayCloseTradeDate: '2026-10-16', priceChange: 2 }
]
// 持股特色（業務中台 GET /holdings/traits，分享時同一份）：Beta 0.7（低 Beta），本益比、ROE、九宮格只涵蓋 60%（ETF 沒有財報、
// 不分規模風格），2330 在大型均衡；前三大（ETF 除外）只有 2330 的 60%（持股集中）。market 還沒上線時是 null，上線後同形狀，
// 大盤九宮格是 DEV 10/16 的實際數字
const trait = (value, coverage = 1) => ({ value, coverage })
const BOX = ['large', 'mid', 'small'].flatMap(row => ['Value', 'Core', 'Growth'].map(column => `${row}${column}Pct`))
const box = (values, coverage) => Object.fromEntries(BOX.map((key, index) => [key, trait(values[index], coverage)]))
const TRAITS = {
  asOf: '2026-10-16',
  portfolio: { exchangePeRatio: trait(14.2, 0.6), exchangePbRatio: trait(1.8, 0.6), dividendYield: trait(5.1, 0.6), roe: trait(12.3, 0.6), revenueGrowth: trait(4, 0.6), beta: trait(0.7), revenueYoyVolatility: trait(null, 0), top3HoldingsPct: trait(60, 1), largeCapPct: trait(100, 0.6), ...box([0, 100, 0, 0, 0, 0, 0, 0, 0], 0.6) },
  benchmark: null
}
const TRAITS_WITH_MARKET = { ...TRAITS, benchmark: { exchangePeRatio: trait(21.5), exchangePbRatio: trait(2.6), dividendYield: trait(3), roe: trait(11.8), revenueGrowth: trait(9.2), beta: trait(1), revenueYoyVolatility: trait(null, 0), top3HoldingsPct: trait(44.97), largeCapPct: trait(70.04), ...box([10.96, 50.2, 9.28, 5.91, 7.57, 6.43, 3.3, 3.43, 2.93], 0.9945) } }
const HOLDINGS_PAYLOAD = {
  ratios: { kind: 'holdings', displayName: null, asOf: '2026-10-16', columns: [{ key: 'traits', label: '持股特色' }, { key: 'weight', label: '占比' }, { key: 'returnPct', label: '報酬率' }, { key: 'dayChange', label: '今日漲跌' }], holdings: [{ symbol: '0056', weight: 0.4, returnPct: -5 }, { symbol: '2330', weight: 0.6, returnPct: 25 }], traits: TRAITS },
  market: { kind: 'holdings', displayName: '小明', asOf: '2026-10-16', columns: [{ key: 'traits', label: '持股特色' }, { key: 'weight', label: '占比' }], holdings: [{ symbol: '0056', weight: 0.4 }, { symbol: '2330', weight: 0.6 }], traits: TRAITS_WITH_MARKET },
  sizes: { kind: 'holdings', displayName: null, asOf: null, columns: [{ key: 'quantity', label: '股數' }, { key: 'marketValue', label: '市值' }, { key: 'unrealizedPnl', label: '未實現損益' }], holdings: holdings.map(({ realizedProfitLoss: _realized, totalCost: _cost, ...holding }) => holding) }
}
let storedShares = []
const issued = { watchlist: 0, holdings: 0 }
const calls = []
let failures = 0
const check = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }
const mock = async (ctx, { withNote = false, holdingsPayload = 'ratios' } = {}) => {
  // 「加到我的觀察清單」建的清單與項目（模擬、只在這個 context 裡）：之後的 GET 也要讀得到，跟真的後端一樣
  const createdLists = []
  const createdItems = []
  await ctx.route('**/*', async (route) => {
    const req = route.request(); const url = new URL(req.url()); const p = url.pathname; const m = req.method()
    if (p === '/api/core/watchlists' && m === 'GET') return route.fulfill({ json: { watchlists: [{ id: 'w-1', name: '存股名單', position: 0, createdAt: '2026-10-01T00:00:00Z' }, ...createdLists] } })
    if (p === '/api/core/watchlist' && m === 'GET') return route.fulfill({ json: { entries: [...items, ...createdItems] } })
    // 整批建立（業務中台 670db40）：清單與項目一起建；同一條分享已經存過、那組還在，回那一組（200、created false）
    if (p === '/api/core/watchlists' && m === 'POST') {
      const body = JSON.parse(req.postData()); calls.push(`POST /watchlists ${body.name} ${(body.symbols ?? []).join(',')} ${body.sourceShareToken ?? ''}`.trim())
      const saved = body.sourceShareToken && createdLists.find(list => list.sourceShareToken === body.sourceShareToken)
      if (saved) return route.fulfill({ json: { watchlist: saved, watchlistItems: createdItems.filter(item => item.watchlistId === saved.id), skipped: [], created: false } })
      const watchlist = { id: `w-new-${createdLists.length + 1}`, name: body.name, position: createdLists.length + 1, sourceShareToken: body.sourceShareToken ?? null, createdAt: '2026-10-20T00:00:00Z' }
      createdLists.push(watchlist)
      const newItems = (body.symbols ?? []).map(symbol => ({ id: `i-new-${createdItems.length + 1}-${symbol}`, watchlistId: watchlist.id, symbol, note: null, createdAt: 'x', updatedAt: 'y' }))
      createdItems.push(...newItems)
      return route.fulfill({ status: 201, json: { watchlist, watchlistItems: newItems, skipped: [], created: true } })
    }
    if (p === '/api/core/watchlist' && m === 'POST') {
      const body = JSON.parse(req.postData()); calls.push(`POST /watchlist ${body.watchlistId} ${body.symbol}`)
      const item = { id: `i-new-${createdItems.length + 1}`, watchlistId: body.watchlistId, symbol: body.symbol, note: null, createdAt: '2026-10-20T00:00:00Z', updatedAt: '2026-10-20T00:00:00Z' }
      createdItems.push(item)
      return route.fulfill({ json: { item } })
    }
    if (p === '/api/core/screener/column-presets' && m === 'GET') return route.fulfill({ json: { columnPresets: [] } })
    if (p === '/api/core/portfolios' && m === 'GET') return route.fulfill({ json: { portfolios: [{ id: 'p-a', name: '元大', brokerCode: null, position: 0, createdAt: '2026-10-01T00:00:00Z' }] } })
    if (p === '/api/core/holdings' && m === 'GET') return route.fulfill({ json: { holdings } })
    if (p === '/api/core/holdings/traits' && m === 'GET') return route.fulfill({ json: TRAITS })
    if (p === '/api/core/shares' && m === 'GET') return route.fulfill({ json: { shares: storedShares } })
    if (p === '/api/core/shares' && m === 'PUT') {
      const body = JSON.parse(req.postData()); calls.push(`PUT ${JSON.stringify(body)}`)
      // 跟 業務中台 一樣：同一個對象已經有連結就沿用那個 token；關掉之後再建，發新的 token（第二條是 TOKEN 後面加 2）
      const existing = storedShares.find(item => item.kind === body.kind && (item.watchlistId ?? item.portfolioId) === (body.watchlistId ?? body.portfolioId))
      const first = body.kind === 'holdings' ? TOKEN_H : TOKEN
      const token = existing?.token ?? (issued[body.kind]++ ? `${first}${issued[body.kind]}` : first)
      // 期限與包含的帳戶（業務中台 48a1c34）：每次 PUT 都從那一刻重新算；全部帳戶的持股分享記下當時的帳戶
      const now = Date.now()
      const share = { token, kind: body.kind, watchlistId: body.watchlistId ?? null, portfolioId: body.portfolioId ?? null, columns: body.columns, displayName: body.displayName?.trim() || null, expiresAt: new Date(now + (body.expiresInDays ?? 30) * 86_400_000).toISOString(), portfolioIds: body.kind === 'holdings' && !body.portfolioId ? ['p-a'] : null, createdAt: new Date(now).toISOString(), updatedAt: new Date(now).toISOString() }
      storedShares = [...storedShares.filter(item => item.token !== share.token), share]
      return route.fulfill({ json: { share } })
    }
    if (p.startsWith('/api/core/shares/') && m === 'DELETE') {
      const token = p.split('/').pop()
      calls.push(token === TOKEN ? 'DELETE' : `DELETE ${token}`)
      storedShares = storedShares.filter(item => item.token !== token)
      return route.fulfill({ status: 204, body: '' })
    }
    if (p === `/api/core/public/shares/${TOKEN}`) {
      const columns = [{ key: 'stock.price', label: '收盤價' }, { key: 'watchlist.change', label: '漲跌' }, { key: 'exchangePeRatio.EOD', label: '本益比' }, ...(withNote ? [{ key: 'note', label: '備註' }] : [])]
      return route.fulfill({ json: { kind: 'watchlist', name: '存股名單', columns, watchlistItems: items.map(({ symbol, note }) => ({ symbol, ...(withNote && note ? { note } : {}) })) } })
    }
    if (p === `/api/core/public/shares/${TOKEN_H}`) return route.fulfill({ json: HOLDINGS_PAYLOAD[holdingsPayload] })
    if (p.startsWith('/api/core/public/shares/')) return route.fulfill({ status: 404, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: 'Not Found', status: 404 }) })
    if (p === '/api/core/screener/values' && m === 'POST') {
      const body = JSON.parse(req.postData() ?? '{}')
      return route.fulfill({ json: { results: body.symbols.map(symbol => ({ symbol, values: Object.fromEntries(body.columns.map(({ field }) => [field, { value: String(field.startsWith('livePriceChange') ? (hash(symbol) % 7) - 3 : 100 + (hash(symbol + field) % 7) - 3), knowledgeDate: '2026-10-16', nullReason: null }])) })) } })
    }
    if (m === 'GET' || p === '/api/core/etf-screener' || /identitytoolkit|securetoken/.test(url.host + p)) return route.continue()
    calls.push(`BLOCKED ${m} ${p}`)
    return route.abort()
  })
}
const axe = async page => (await new AxeBuilder({ page }).exclude('#nuxt-devtools-container').analyze()).violations.map(v => `${v.id}(${v.nodes.length})`).join(',') || '0'

// ---- 擁有者 ----
const loginCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
await mock(loginCtx)
const lp = await loginCtx.newPage()
await lp.goto(`${base}/calendar`, { waitUntil: 'networkidle', timeout: 180000 })
await lp.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 }); await lp.waitForTimeout(500)
await lp.locator('button[title="登入"]:visible').first().click()
const ui = lp.locator('#firebaseui-auth-container')
await ui.locator('.firebaseui-idp-password').click({ timeout: 30000 })
await ui.locator('input[name="email"]').fill(process.env.A11Y_TEST_EMAIL); await ui.locator('.firebaseui-id-submit').click()
await ui.locator('input[name="password"]').fill(process.env.A11Y_TEST_PASSWORD); await ui.locator('.firebaseui-id-submit').click()
await lp.locator('.user-menu-button__trigger').first().waitFor({ state: 'attached', timeout: 60000 })
const storageState = await loginCtx.storageState({ indexedDB: true })
await loginCtx.close()

console.log('擁有者（1440）')
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState, permissions: ['clipboard-read', 'clipboard-write'] })
  await mock(ctx)
  const page = await ctx.newPage()
  await page.goto(`${base}/watchlist`, { waitUntil: 'networkidle', timeout: 180000 }); await page.waitForTimeout(2000)
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
  const button = page.locator('.shared-share__button')
  check((await button.innerText()).trim() === '分享', '還沒分享：按鈕寫「分享」')
  await button.click(); await page.waitForTimeout(400)
  check(await page.getByRole('dialog', { name: '分享「存股名單」' }).isVisible(), '對話框標題是 分享「存股名單」')
  // 方案 C（2026-11-09）：第一頁只有連結和「連結設定」一列，期限與欄位在第二頁，同一個對話框換頁（標題跟著換，所以不用名字找對話框）
  const dialog = page.getByRole('dialog')
  const settingsRow = dialog.locator('.share-dialog__settings')
  const dateIn = days => new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + days * 86_400_000))
  check((await settingsRow.innerText()).includes('30 天內有效'), `第一頁的「連結設定」寫期限與項數（${(await settingsRow.innerText()).replace(/\s+/g, ' ')}）`)
  await page.mouse.move(0, 0); await page.waitForTimeout(600)
  const newViolations = await axe(page)
  check(newViolations === '0', `建立前的對話框 axe 0（${newViolations}）`)
  await shot(page, 'share-dialog-new-1440')
  await settingsRow.click(); await page.waitForTimeout(400)
  check(await page.getByRole('dialog', { name: '連結設定' }).isVisible() && await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === '回到分享', '按「連結設定」換到第二頁，焦點在「回到分享」')
  const checked = await dialog.locator('.el-checkbox.is-checked').allInnerTexts()
  // 清單有普通股與 ETF：固定欄在前，兩段的欄位寫出是哪一類
  check(JSON.stringify(checked.slice(0, 5)) === JSON.stringify(['收盤價', '漲跌', '除息／發放', '普通股・本益比', '普通股・股價淨值比']) && checked.some(label => label.startsWith('ETF・')) && !checked.includes('備註'), `預設勾表格上的欄，備註不勾（實得 ${checked.join('、')}）`)
  check((await dialog.locator('.share-dialog__period', { hasText: '30 天' }).innerText()).includes(`到 ${dateIn(30)}`), `每個天數旁邊寫選了會到哪天（30 天：到 ${dateIn(30)}）`)
  await page.mouse.move(0, 0); await page.waitForTimeout(600)
  const settingsViolations = await axe(page)
  check(settingsViolations === '0', `第二頁 axe 0（${settingsViolations}）`)
  await shot(page, 'share-dialog-settings-1440')
  await dialog.getByRole('button', { name: '回到分享' }).click(); await page.waitForTimeout(400)
  check(await page.evaluate(() => document.activeElement?.classList.contains('share-dialog__settings')), '回第一頁，焦點回到「連結設定」')
  // 連結列固定在最上面：建立前後「連結設定」的位置不動（使用者：分享彈跳視窗「請再設計，確保 UIUX」）
  const rowBefore = await settingsRow.boundingBox()
  check((await dialog.locator('.share-dialog__footer').getByRole('button').allInnerTexts()).map(text => text.trim()).join() === '取消', '建立前底部只有「取消」，主要按鈕在連結列')
  await dialog.getByRole('button', { name: '建立連結' }).click(); await page.waitForTimeout(600)
  check(calls.at(-1).startsWith('PUT {"kind":"watchlist","watchlistId":"w-1","columns":[{"key":"stock.price","label":"收盤價"},{"key":"watchlist.change","label":"漲跌"},{"key":"watchlist.exDividend","label":"除息／發放"},{"key":"exchangePeRatio.EOD","label":"普通股・本益比"},{"key":"livePbRatio.EOD","label":"普通股・股價淨值比"}') && calls.at(-1).endsWith(',"expiresInDays":30}'), 'PUT 的 body 正確（期限預設 30 天）')
  const rowAfter = await settingsRow.boundingBox()
  check(Math.abs(rowAfter.y - rowBefore.y) < 1, `建立後連結列換成網址，下面的「連結設定」不跳（y ${rowBefore.y} → ${rowAfter.y}）`)
  const url = await dialog.getByLabel('分享連結').inputValue()
  check(url === `${base}/share/${TOKEN}`, `網址是 ${url}`)
  check(await page.evaluate(() => document.activeElement?.textContent?.trim()) === '複製連結', '焦點移到「複製連結」')
  check((await dialog.locator('[role=status]').innerText()).includes('已建立連結'), '念出「已建立連結」')
  check((await settingsRow.innerText()).includes(`30 天有效（${dateIn(30)} 到期）`), `建立後摘要寫到期日（${dateIn(30)}）`)
  await dialog.getByRole('button', { name: '複製連結' }).click(); await page.waitForTimeout(300)
  check(await page.evaluate(() => navigator.clipboard.readText()) === url, '剪貼簿裡是網址')
  check(await dialog.getByRole('button', { name: '更新欄位' }).count() === 0, '沒有「更新欄位」：改勾選就直接存')
  await settingsRow.click(); await page.waitForTimeout(400)
  const putsBefore = calls.filter(call => call.startsWith('PUT')).length
  await dialog.locator('.el-checkbox', { hasText: '備註' }).click(); await page.waitForTimeout(1200)
  const puts = calls.filter(call => call.startsWith('PUT'))
  check(puts.length === putsBefore + 1 && puts.at(-1).includes('{"key":"note","label":"備註"}') && (await dialog.locator('[role=status]').innerText()).trim() === '已儲存', '第二頁勾了備註：自己存一次（PUT 帶 note），寫出「已儲存」')
  // 連結期限（2026-11-09，業務中台 48a1c34）：換天數直接存；再選一次同一個天數＝延長（同樣的設定再存一次）
  await dialog.locator('.share-dialog__period', { hasText: '7 天' }).click(); await page.waitForTimeout(1200)
  check(calls.at(-1).endsWith(',"expiresInDays":7}'), '換成 7 天：直接存（expiresInDays 7）')
  const putsBeforeRenew = calls.filter(call => call.startsWith('PUT')).length
  await dialog.locator('.share-dialog__period', { hasText: '7 天' }).click(); await page.waitForTimeout(800)
  check(calls.filter(call => call.startsWith('PUT')).length === putsBeforeRenew + 1 && calls.at(-1).endsWith(',"expiresInDays":7}'), '再選一次 7 天＝延長：同樣的設定再存一次')
  await page.mouse.move(0, 0); await page.waitForTimeout(600)
  const sharedViolations = await axe(page)
  check(sharedViolations === '0', `已分享的第二頁 axe 0（${sharedViolations}）`)
  await dialog.getByRole('button', { name: '完成' }).click(); await page.waitForTimeout(400)
  const summary = (await settingsRow.innerText()).replace(/\s+/g, ' ')
  check(summary.includes(`7 天有效（${dateIn(7)} 到期）`) && summary.includes('含備註'), `第二頁的「完成」回第一頁，摘要寫 7 天、到期日、含備註（${summary}）`)
  await page.mouse.move(0, 0); await page.waitForTimeout(600)
  await shot(page, 'share-dialog-shared-1440')
  await dialog.getByRole('button', { name: '完成' }).click(); await page.waitForTimeout(500)
  check((await button.innerText()).trim() === '已分享', '按鈕變成「已分享」')
  // 關閉連結：先復原一次，再真的關
  await button.click(); await page.waitForTimeout(400)
  await dialog.getByRole('button', { name: '關閉連結' }).click(); await page.waitForTimeout(500)
  check(!(await dialog.isVisible()), '關閉連結時對話框先關（不疊）')
  check((await page.locator('.el-message').first().innerText()).includes('已關閉「存股名單」的分享連結'), '提示寫已關閉，可以復原')
  check((await button.innerText()).trim() === '分享', '10 秒內畫面上當作已經關了')
  await page.getByRole('button', { name: '復原' }).click(); await page.waitForTimeout(500)
  check((await button.innerText()).trim() === '已分享' && !calls.includes('DELETE'), '按復原：沒送 DELETE，按鈕回到「已分享」')
  await button.click(); await page.waitForTimeout(400)
  await dialog.getByRole('button', { name: '關閉連結' }).click(); await page.waitForTimeout(300)
  await page.evaluate(() => document.activeElement?.blur()); await page.mouse.move(5, 5)
  await page.waitForTimeout(4000)
  check(!calls.includes('DELETE'), '4 秒時還沒送 DELETE')
  await page.waitForTimeout(8000)
  check(calls.includes('DELETE'), '10 秒後送出 DELETE')
  check((await button.innerText()).trim() === '分享', '關掉之後按鈕回到「分享」')
  await ctx.close()
}

console.log('分享鈕出現的時機')
{
  // 業務中台 還沒有 /shares（404）：不出現
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await mock(ctx)
  // 後註冊的先比對：蓋過 mock 裡的 /shares
  await ctx.route('**/api/core/shares', route => route.fulfill({ status: 404, contentType: 'application/problem+json', body: '{"status":404}' }))
  const page = await ctx.newPage()
  await page.goto(`${base}/watchlist`, { waitUntil: 'networkidle', timeout: 180000 }); await page.waitForTimeout(2000)
  check(await page.locator('.shared-share__button').count() === 0, '讀不到連結狀態（404）時不出現分享鈕')
  await ctx.close()
}
{
  // /shares 晚 2 秒才回：分享鈕出現時，旁邊的編輯不動、沒有版面位移
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await ctx.addInitScript(() => {
    // dev 才有的 Nuxt devtools 浮動鈕會自己挪幾 px，先藏起來，免得算進去
    document.addEventListener('DOMContentLoaded', () => { const style = document.createElement('style'); style.textContent = '#nuxt-devtools-container{display:none!important}'; document.head.append(style) })
    window.__cls = 0
    new PerformanceObserver(list => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value }).observe({ type: 'layout-shift', buffered: true })
  })
  await mock(ctx)
  await ctx.route('**/api/core/shares', async (route) => { await new Promise(resolve => setTimeout(resolve, 10000)); await route.fulfill({ json: { shares: [] } }) })
  const page = await ctx.newPage()
  await page.goto(`${base}/watchlist`, { waitUntil: 'domcontentloaded', timeout: 180000 })
  const settings = page.locator('.watchlist-page__edit').first()
  await settings.waitFor({ state: 'visible', timeout: 60000 })
  // 報價等其他東西先穩定下來，只量分享鈕出現的那一刻。等到分段標題出現再開始量，不是等一個猜的秒數：這個瀏覽器第一次來，資料到了才知道
  // 有幾類，標題那一排那時才出現、把表格往下推一次（第一次造訪可以跳一次；2026-11-26 起標題自己一排、顯示欄位靠左，同篩選結果）
  await page.locator('.watchlist-section__title').first().waitFor({ state: 'visible', timeout: 60000 })
  await page.waitForTimeout(1500)
  check(await page.locator('.shared-share__button').count() === 0, '（前提）/shares 還沒回來時分享鈕還沒出現')
  const before = await settings.boundingBox()
  const clsBefore = await page.evaluate(() => window.__cls)
  await page.locator('.shared-share__button').waitFor({ state: 'visible', timeout: 20000 })
  await page.waitForTimeout(500)
  const after = await settings.boundingBox()
  const clsAfter = await page.evaluate(() => window.__cls)
  check(before.x === after.x && before.y === after.y, `分享鈕出現時編輯不動（${before.x},${before.y} → ${after.x},${after.y}）`)
  check(clsAfter - clsBefore === 0, `分享鈕出現沒有版面位移（CLS 增加 ${(clsAfter - clsBefore).toFixed(4)}）`)
  await ctx.close()
}

console.log('擁有者（375）')
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 900 }, isMobile: true, hasTouch: true, storageState })
  await mock(ctx)
  const page = await ctx.newPage()
  await page.goto(`${base}/watchlist`, { waitUntil: 'networkidle', timeout: 180000 }); await page.waitForTimeout(2000)
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
  await shot(page, 'share-watchlist-375')
  await page.locator('.shared-share__button').click(); await page.waitForTimeout(400)
  await page.mouse.move(0, 0); await page.waitForTimeout(600)
  const dialogAxe = await axe(page)
  check(dialogAxe === '0', `對話框 axe 0（${dialogAxe}）`)
  await shot(page, 'share-dialog-375')
  await page.getByRole('dialog').locator('.share-dialog__settings').click(); await page.waitForTimeout(500)
  const settingsAxe = await axe(page)
  check(settingsAxe === '0', `第二頁 axe 0（${settingsAxe}）`)
  await shot(page, 'share-dialog-settings-375')
  await ctx.close()
}

console.log('訪客打開分享頁（站內換頁，請求從瀏覽器發）')
for (const [width, withNote] of [[1440, false], [375, true]]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 768, hasTouch: width < 768 })
  await mock(ctx, { withNote })
  const page = await ctx.newPage()
  await page.goto(`${base}/calendar`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
  await page.evaluate(token => window.useNuxtApp().$router.push(`/share/${token}`), TOKEN)
  await page.waitForURL(`**/share/${TOKEN}`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(2500)
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
  check((await page.locator('h1').innerText()).startsWith('存股名單'), `${width}：h1 是清單名`)
  check(await page.title() === '存股名單・分享的觀察清單｜安盈選股', `${width}：分頁標題`)
  check(await page.locator('meta[name="robots"]').getAttribute('content') === 'noindex, nofollow', `${width}：noindex`)
  // 篩選的結果表（2026-11-11）：表格與卡片都在 DOM 裡、CSS 切換，只數看得到的那一份
  const visibleRows = await page.locator('.el-table__body tr.el-table__row:visible, .smt-card:visible').count()
  check(visibleRows === 6, `${width}：6 檔（實得 ${visibleRows}）`)
  check(await page.locator('.smt-note:visible, .smt-card__note:visible', { hasText: '等法說會再看' }).count() === (withNote ? 1 : 0), `${width}：${withNote ? '分享了備註才顯示' : '沒分享備註就沒有'}`)
  check(await page.locator('.smt-actions, .smt-card__actions').count() === 0, `${width}：沒有操作欄`)
  // 頁首（使用者：「share 頁面請再設計，讓 UIUX 邏輯是通暢的」）：標題下一行是誰分享、幾檔、哪天收盤；整份存起來在頁首右邊，手機上在標題下面、整行寬
  const meta = (await page.locator('.share-page__meta').innerText()).trim()
  check(meta === '安盈選股使用者分享・共 6 檔・10/16 收盤', `${width}：標題下一行是分享者、檔數、收盤日（${meta}）`)
  const [titleBox, saveBox, headerBox] = await Promise.all(['h1', '.share-page__save', '.share-page__header'].map(selector => page.locator(selector).boundingBox()))
  if (width >= 1280) check(saveBox.x > titleBox.x + titleBox.width && saveBox.y < titleBox.y + titleBox.height, `${width}：「加到我的觀察清單」在頁首右邊`)
  else check(saveBox.y > titleBox.y + titleBox.height && Math.abs(saveBox.width - headerBox.width) < 2, `${width}：手機上「加到我的觀察清單」在標題下面、整行寬`)
  check((await page.locator('.share-page__hint').innerText()).trim() === '只想追蹤其中幾檔？點名稱進個股頁，按星號加入。', `${width}：最後一句只講挑幾檔，跟整份存起來分開`)
  console.log(`  axe ${width}:`, await axe(page))
  await shot(page, `share-page-${width}`, true)
  await page.evaluate(() => window.useNuxtApp().$router.push('/share/NoSuchTokenNoSuchToken1'))
  await page.waitForTimeout(2500)
  check((await page.locator('body').innerText()).includes('這個分享連結已經關閉、過期，或網址不完整'), `${width}：不存在的 token 是 404 頁、寫出原因`)
  await ctx.close()
}

console.log('持股：擁有者（1440）')
{
  storedShares = []
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await mock(ctx)
  const page = await ctx.newPage()
  await page.goto(`${base}/holdings`, { waitUntil: 'networkidle', timeout: 180000 }); await page.waitForTimeout(2000)
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
  // 分享在持股明細的標題列（2026-11-14 設計圖方案 A：損益／指標兩種檢視都看得到，原本在損益表的工具列）
  const button = page.locator('.holdings-page__list-head .shared-share__button')
  check(await button.count() === 1 && (await button.innerText()).trim() === '分享', '持股明細的標題列有「分享」')
  await button.click(); await page.waitForTimeout(400)
  check(await page.getByRole('dialog', { name: '分享「我的持股」' }).isVisible(), '一個帳戶時標題寫 分享「我的持股」')
  const dialog = page.getByRole('dialog')
  const settingsRow = dialog.locator('.share-dialog__settings')
  await settingsRow.click(); await page.waitForTimeout(400)
  const checkedLabels = (await dialog.locator('.el-checkbox.is-checked').allInnerTexts()).map(text => text.trim())
  check(JSON.stringify(checkedLabels) === '["持股特色","占比","報酬率","今日漲跌"]', `預設勾持股特色、占比、報酬率、今日漲跌（實得 ${checkedLabels.join('、')}）`)
  check((await dialog.locator('.column-checklist__heading').innerText()).includes('部位大小，預設不分享'), '股數、市值、未實現損益、預估年股利在「部位大小，預設不分享」下面、不勾')
  await page.mouse.move(0, 0); await page.waitForTimeout(600)
  const dialogAxe = await axe(page)
  check(dialogAxe === '0', `對話框 axe 0（${dialogAxe}）`)
  await shot(page, 'share-holdings-dialog-1440')
  // 全部帳戶列出包含哪幾個（業務中台存的是當下的帳戶）；報酬率預設勾著：提醒看的人推算得出平均成本（業務中台擋不了）
  check((await dialog.locator('.share-dialog__accounts').innerText()).trim() === '包含的帳戶：元大。之後新增的帳戶，要再儲存一次才會加入。', '全部帳戶：列出包含的帳戶')
  check((await dialog.locator('.share-dialog__cost').innerText()).trim() === '勾了報酬率，看的人可以用公開的股價推算出你的平均成本。', '勾了報酬率：提醒看的人推算得出平均成本')
  // 分享頁的標題（2026-10-20）：名字接在「分享的持股」前面，預設帶帳號名稱、可以改
  const nameInput = dialog.getByLabel('分享頁的標題')
  check(await nameInput.getAttribute('maxlength') === '15' && (await dialog.locator('.share-dialog__name .el-input-group__append').innerText()).trim() === '分享的持股', '有「分享頁的標題」：名字最多 15 字，後面接著「分享的持股」')
  await nameInput.fill('  小明 ')
  // 第二頁的「完成」回第一頁，建立連結在第一頁
  await dialog.getByRole('button', { name: '完成' }).click(); await page.waitForTimeout(400)
  await dialog.getByRole('button', { name: '建立連結' }).click(); await page.waitForTimeout(600)
  check(calls.at(-1) === 'PUT {"kind":"holdings","portfolioId":null,"columns":[{"key":"traits","label":"持股特色"},{"key":"weight","label":"占比"},{"key":"returnPct","label":"報酬率"},{"key":"dayChange","label":"今日漲跌"}],"displayName":"小明","expiresInDays":30}', 'PUT 的 body：kind holdings、全部帳戶（null）、持股特色＋三欄、名稱去掉前後空白、期限 30 天')
  check((await dialog.getByLabel('分享連結').inputValue()) === `${base}/share/${TOKEN_H}`, '網址就是這條連結')
  // 業務中台每次 PUT 整個換掉 displayName、沒帶就變 null：只改欄位也要帶著名稱
  await settingsRow.click(); await page.waitForTimeout(400)
  await dialog.locator('.el-checkbox', { hasText: '今日漲跌' }).click(); await page.waitForTimeout(1200)
  check(!calls.at(-1).includes('dayChange') && calls.at(-1).endsWith('"displayName":"小明","expiresInDays":30}'), '只改欄位：PUT 照樣帶著名稱「小明」')
  await nameInput.fill(''); await page.waitForTimeout(1200)
  check(calls.at(-1).endsWith('"displayName":null,"expiresInDays":30}') && (await dialog.locator('[role=status]').innerText()).trim() === '已儲存', '名稱清空：自己存一次、送 null（分享頁只寫「分享的持股」）')
  await dialog.getByRole('button', { name: '完成' }).click(); await page.waitForTimeout(400)
  await dialog.getByRole('button', { name: '完成' }).click(); await page.waitForTimeout(400)
  check((await button.innerText()).trim() === '已分享', '按鈕變成「已分享」')
  // 關閉之後 10 秒內又建立（使用者 2026-10-20：「關閉分享以後再建立連結，就看不到連結了」）：舊的先真的刪掉、再發新網址
  // （舊網址復活的話，拿到它的人又看得到）；10 秒到了不會再刪一次
  const deletesBefore = calls.filter(call => call.startsWith('DELETE')).length
  await button.click(); await page.waitForTimeout(400)
  await dialog.getByRole('button', { name: '關閉連結' }).click(); await page.waitForTimeout(500)
  await button.click(); await page.waitForTimeout(400)
  await dialog.getByRole('button', { name: '建立連結' }).click(); await page.waitForTimeout(800)
  const [deleted, created] = calls.slice(-2)
  check(deleted === `DELETE ${TOKEN_H}` && created.startsWith('PUT {"kind":"holdings"'), `10 秒內再建立：先刪舊的、再建新的（${deleted} → ${created.slice(0, 24)}…）`)
  check((await dialog.getByLabel('分享連結').inputValue()) === `${base}/share/${TOKEN_H}2`, '看得到連結，而且是新的網址')
  check(await page.locator('.el-message', { hasText: '已關閉' }).count() === 0, '「已關閉…復原」的提示收掉了')
  await dialog.getByRole('button', { name: '完成' }).click()
  await page.evaluate(() => document.activeElement?.blur()); await page.mouse.move(5, 5)
  await page.waitForTimeout(11000)
  check(calls.filter(call => call.startsWith('DELETE')).length === deletesBefore + 1 && (await button.innerText()).trim() === '已分享', '10 秒後沒有再刪（新連結還在），按鈕是「已分享」')
  await ctx.close()
}
{
  // /shares 晚 6 秒才回：分享鈕出現時表格不動（分享鈕先畫同樣大小的骨架）
  storedShares = []
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await ctx.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => { const style = document.createElement('style'); style.textContent = '#nuxt-devtools-container{display:none!important}'; document.head.append(style) })
  })
  await mock(ctx)
  await ctx.route('**/api/core/shares', async (route) => { await new Promise(resolve => setTimeout(resolve, 6000)); await route.fulfill({ json: { shares: [] } }) })
  const page = await ctx.newPage()
  await page.goto(`${base}/holdings`, { waitUntil: 'domcontentloaded', timeout: 180000 })
  const table = page.locator('.view-table')
  await table.waitFor({ state: 'visible', timeout: 60000 })
  await page.waitForTimeout(3000)
  check(await page.locator('.shared-share__button').count() === 0, '（前提）/shares 還沒回來時分享鈕還沒出現')
  // 量分享鈕自己的影響：表格到標題列的距離、按鈕跟骨架一樣大。不量整頁的 y 與 CLS：總覽的「未計入」那一行等公司名稱，第一次造訪
  // 會晚到、把整段推一次（CLAUDE.md 的骨架那一列：首訪可能動一次），本機上游慢時剛好落在這幾秒裡（2026-11-09 量到 458 → 494）。
  // 不能把 /shares 拖得更久來避開：超過網站的 15 秒逾時，分享鈕就不出現了
  const toolbar = page.locator('.holdings-page__list-head')
  const gap = async () => Math.round((await table.boundingBox()).y - (await toolbar.boundingBox()).y)
  const before = await gap()
  const skeleton = await page.locator('.shared-share__skeleton').boundingBox()
  await page.locator('.shared-share__button').waitFor({ state: 'visible', timeout: 10000 }); await page.waitForTimeout(500)
  const after = await gap()
  const shown = await page.locator('.shared-share__button').boundingBox()
  check(before === after, `分享鈕出現時表格不動（離標題列 ${before} → ${after}px）`)
  check(!!skeleton && Math.abs(skeleton.width - shown.width) < 1 && Math.abs(skeleton.height - shown.height) < 1, `分享鈕跟原本的骨架一樣大（${skeleton?.width}×${skeleton?.height} → ${shown.width}×${shown.height}）`)
  await ctx.close()
}

console.log('持股特色：持股分析頁（1440）')
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await mock(ctx)
  const page = await ctx.newPage()
  await page.goto(`${base}/holdings/analysis`, { waitUntil: 'networkidle', timeout: 180000 }); await page.waitForTimeout(2000)
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
  const headings = (await page.locator('main h2, .holdings-shell h2').allInnerTexts()).map(text => text.trim())
  check(headings.indexOf('資金分布在哪些產業？') >= 0 && headings.indexOf('這組持股有什麼特色？') > headings.indexOf('資金分布在哪些產業？'), `產業之後是「這組持股有什麼特色？」（${headings.join('／')}）`)
  const tags = (await page.locator('.holdings-traits__tag').allInnerTexts()).map(text => text.trim())
  check(JSON.stringify(tags) === '["低 Beta","持股集中"]', `大盤還沒有時只貼不必比大盤的標籤（${tags.join('、')}）`)
  // 每個數字只出現一次（使用者：「資訊還重複了」）：標籤只有名字，涵蓋率只有一行
  const tagText = await page.locator('.holdings-traits__tags').innerText()
  check(!/\d/.test(tagText), `標籤一排只有名字（${tagText.replace(/\s+/g, ' ')}）`)
  const figcaption = (await page.locator('.holdings-traits__boxes figcaption').innerText()).trim()
  const captions = (await page.locator('.holdings-traits__box caption').allInnerTexts()).map(text => text.replace(/\s+/g, ''))
  const headers = await page.locator('.holdings-traits__box th').allInnerTexts()
  const coreCell = (await page.locator('.holdings-traits__box tbody tr').first().locator('td').nth(1).innerText()).trim()
  check(figcaption === '規模與風格九宮格（占市值）' && captions.length === 1 && captions[0].startsWith('這組持股') && headers.join() === '價值,均衡,成長,大型,中型,小型' && coreCell === '100%', `九宮格：大盤還沒有時只有「這組持股」一張，欄是風格、列是規模，大型均衡 100%（${captions.join('、')}；${coreCell}）`)
  check(await page.locator('.holdings-traits tbody tr', { hasText: '大型股占比' }).count() === 0 && await page.locator('.holdings-traits__vs').count() === 0, '沒有大中小型三列（九宮格的列就是規模）；只有一張時沒有 vs')
  const metricHeaders = (await page.locator('.holdings-traits__metrics thead th').allInnerTexts()).map(text => text.trim())
  check(JSON.stringify(metricHeaders) === '["指標","這組持股"]', `指標表：大盤還沒有時只有兩欄、沒有「意思」欄（${metricHeaders.join('、')}）`)
  const top3Row = (await page.locator('.holdings-traits__metrics tbody tr', { hasText: '前三大持股占比（ETF 除外）' }).innerText()).replace(/\s+/g, ' ')
  const roeRow = (await page.locator('.holdings-traits__metrics tbody tr', { hasText: 'ROE' }).innerText()).replace(/\s+/g, ' ')
  check(top3Row.includes('60.0%') && roeRow.includes('12.3%') && !roeRow.includes('涵蓋'), `前三大 60.0%、ROE 12.3%，列裡不再寫涵蓋（${top3Row}｜${roeRow}）`)
  // 指標的意思與計算方式（使用者：「打開怎麼看都像散亂的文字」）：照頁面順序分四組；九宮格不算哪些股票寫在這裡、不放在面板上
  check(await page.locator('.holdings-traits__panel', { hasText: '不計算在九宮格中' }).count() === 0, '面板上不寫九宮格不算哪些股票')
  await page.locator('.holdings-traits__method summary').click(); await page.waitForTimeout(300)
  const groupTitles = (await page.locator('.holdings-traits__method-title').allInnerTexts()).map(text => text.trim())
  const exclusion = (await page.locator('.holdings-traits__method-item', { hasText: '不計算的股票' }).locator('dd').innerText()).trim()
  check(groupTitles.join() === '標籤的門檻,九宮格,指標,大盤' && exclusion === 'ETF、特別股，或上市不久、股價或財報還不夠長的股票，不計算在九宮格中。', `計算方式照頁面順序分組（${groupTitles.join('、')}），九宮格那組寫出不算哪些股票`)
  const [termBox, textBox] = await Promise.all(['dt', 'dd'].map(tag => page.locator('.holdings-traits__method-item').first().locator(tag).boundingBox()))
  check(Math.abs(termBox.y - textBox.y) < 2 && textBox.x > termBox.x + termBox.width, '寬的時候名稱與說明並排成兩欄')
  await page.mouse.move(0, 0); await page.waitForTimeout(300)
  const methodAxe = await axe(page)
  check(methodAxe === '0', `計算方式打開時 axe 0（${methodAxe}）`)
  await shot(page, 'traits-method-1440', true)
  check(await page.locator('.holdings-traits tbody tr', { hasText: '營收年增率波動' }).count() === 0, '營收年增率波動沒有資料時不出現')
  const violations = await axe(page)
  check(violations === '0', `axe 0（${violations}）`)
  await shot(page, 'traits-analysis-1440', true)
  // 九宮格最深的底色（light-7，大型均衡 100%）對格子文字：7 個主色 × 深淺模式逐一量（axe 只量得到目前這一組）
  const lowest = await page.evaluate(() => {
    const html = document.documentElement
    const luminance = (color) => {
      const [r, g, b] = color.match(/[\d.]+/g).slice(0, 3).map((value) => { const v = Number(value) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const results = []
    for (const dark of [false, true]) {
      for (const color of ['GOLD', 'BLUE', 'GREEN', 'PURPLE', 'ORANGE', 'RED', 'TEAL']) {
        html.classList.toggle('dark', dark); html.dataset.themeColor = color
        for (const cell of document.querySelectorAll('.holdings-traits__box td[class*="holdings-traits__cell--"]')) {
          const style = getComputedStyle(cell)
          const [high, low] = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => b - a)
          results.push({ name: `${color}${dark ? ' 深色' : ' 淺色'}`, ratio: (high + 0.05) / (low + 0.05) })
        }
      }
    }
    return results.length === 126 ? results.reduce((min, item) => (item.ratio < min.ratio ? item : min)) : { name: `量到 ${results.length} 組`, ratio: 0 }
  })
  check(lowest.ratio >= 4.5, `九宮格 9 格（0 的淺灰到最深的 light-7）對格子文字，14 種主色組合都 ≥ 4.5:1（最低 ${lowest.ratio.toFixed(2)}:1，${lowest.name}）`)
  // 深色模式也截一張給人看（金色）
  await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.dataset.themeColor = 'GOLD' })
  await shot(page, 'traits-analysis-1440-dark', true)
  await ctx.close()
}

console.log('持股：訪客打開分享頁（站內換頁）')
const priceOf = symbol => 100 + (hash(`${symbol}stock.latestClose`) % 7) - 3
for (const [width, payload] of [[1440, 'ratios'], [375, 'ratios'], [1440, 'market'], [375, 'market'], [1440, 'sizes']]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 768, hasTouch: width < 768 })
  await mock(ctx, { holdingsPayload: payload })
  const page = await ctx.newPage()
  await page.goto(`${base}/calendar`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
  await page.evaluate(token => window.useNuxtApp().$router.push(`/share/${token}`), TOKEN_H)
  await page.waitForURL(`**/share/${TOKEN_H}`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(2500)
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
  const label = `${width}／${payload}`
  // 標題用分享者填的名稱（market 那份填了「小明」），沒填就是「分享的持股」
  const heading = HOLDINGS_PAYLOAD[payload].displayName ? `${HOLDINGS_PAYLOAD[payload].displayName}分享的持股` : '分享的持股'
  check((await page.locator('h1').innerText()).trim() === heading, `${label}：h1 是「${heading}」`)
  check(await page.title() === `${heading}｜安盈選股`, `${label}：分頁標題`)
  check(await page.getByRole('button', { name: /明細/ }).count() === 0, `${label}：沒有「明細」展開`)
  const traitsBox = await page.locator('.holdings-traits').count() ? await page.locator('.holdings-traits').boundingBox() : null
  // 表格或卡片由持股表自己的寬度決定（HoldingsSymbolTable 的容器查詢），看哪一個看得見
  const tableMode = await page.locator('.view-table').first().isVisible()
  const tableBox = await page.locator(tableMode ? '.view-table' : '.symbol-table__cards').first().boundingBox()
  if (payload === 'sizes') check(!traitsBox, `${label}：沒勾持股特色就沒有那一段`)
  else check(!!traitsBox && traitsBox.y < tableBox.y, `${label}：持股特色在表格上面`)
  if (payload === 'market') {
    const tags = (await page.locator('.holdings-traits__tag').allInnerTexts()).map(text => text.trim())
    const tagText = await page.locator('.holdings-traits__tags').innerText()
    const metricHeaders = (await page.locator('.holdings-traits__metrics thead th').allInnerTexts()).map(text => text.trim())
    check(JSON.stringify(metricHeaders) === '["指標","這組持股","大盤"]', `${label}：大盤到了，指標表是三欄（${metricHeaders.join('、')}）`)
    check(JSON.stringify(tags) === '["低 Beta","高殖利率","低本益比","低股價淨值比","持股集中"]', `${label}：比大盤的標籤照規則出現（${tags.join('、')}）`)
    check(!/\d/.test(tagText), `${label}：標籤只有名字，數字只在表格與九宮格出現一次`)
    // 上下兩層（使用者在三種排法裡選的）：上層九宮格兩張（寬時並排、各占一半寬、在自己那一半置中；窄時上下疊），下層指標表全寬
    const boxes = page.locator('.holdings-traits__box')
    const cores = await Promise.all([0, 1].map(async index => (await boxes.nth(index).locator('tbody tr').first().locator('td').nth(1).innerText()).trim()))
    check(await boxes.count() === 2 && cores.join() === '100%,50%', `${label}：九宮格兩張，這組持股的大型均衡 100%、大盤的 50%（${cores.join('、')}）`)
    const [figureBox, metricsBox, own, market] = await Promise.all([page.locator('.holdings-traits__boxes'), page.locator('.holdings-traits__metrics'), boxes.nth(0), boxes.nth(1)].map(locator => locator.boundingBox()))
    // 兩張中間的 vs（使用者：「中間希望加上 vs」）
    const vs = await page.locator('.holdings-traits__vs').boundingBox()
    if (width >= 1280) {
      const [leftGap, rightGap] = [own.x - figureBox.x, figureBox.x + figureBox.width - (market.x + market.width)]
      check(own.y === market.y && market.x >= own.x + own.width && Math.abs(leftGap - rightGap) < 2, `${label}：兩張並排、左右對稱（左右留白 ${leftGap.toFixed(0)}／${rightGap.toFixed(0)}）`)
      check(!!vs && vs.x >= own.x + own.width && vs.x + vs.width <= market.x && Math.abs(vs.x + vs.width / 2 - (figureBox.x + figureBox.width / 2)) < 2, `${label}：vs 在兩張正中間`)
      // 表格的數字在自己那張九宮格正下方（使用者：「希望底下表格的數字可以對應到上面九宮格的位置」）：文字中心對格子的中心
      const offsets = await page.evaluate(() => {
        const textCenter = (element) => { const range = document.createRange(); range.selectNodeContents(element); const rect = range.getBoundingClientRect(); return rect.left + rect.width / 2 }
        const tilesCenter = (table) => { const cells = table.querySelectorAll('tbody tr:first-child td'); return (cells[0].getBoundingClientRect().left + cells[2].getBoundingClientRect().right) / 2 }
        const [ownTable, marketTable] = document.querySelectorAll('.holdings-traits__box')
        return [...document.querySelectorAll('.holdings-traits__metrics tbody tr')].map(row => [textCenter(row.querySelector('.holdings-traits__own')) - tilesCenter(ownTable), textCenter(row.querySelector('.holdings-traits__market')) - tilesCenter(marketTable)])
      })
      const worst = Math.max(...offsets.flat().map(Math.abs))
      check(offsets.length === 7 && worst < 3, `${label}：表格每一列的數字都在自己那張九宮格正下方（最大偏差 ${worst.toFixed(1)}px）`)
      const nameCenter = await page.locator('.holdings-traits__metrics tbody th').first().evaluate((element) => { const range = document.createRange(); range.selectNodeContents(element); const rect = range.getBoundingClientRect(); return rect.left + rect.width / 2 })
      check(Math.abs(nameCenter - (vs.x + vs.width / 2)) < 3, `${label}：指標名在中間，對著 vs`)
    } else {
      check(market.y >= own.y + own.height, `${label}：兩張上下疊，大盤在下`)
      check(!!vs && vs.y >= own.y + own.height && vs.y + vs.height <= market.y, `${label}：上下疊時 vs 夾在兩張中間`)
    }
    check(metricsBox.y >= figureBox.y + figureBox.height && Math.abs(metricsBox.width - figureBox.width) < 2, `${label}：指標表在九宮格下面、跟九宮格那一層一樣寬（${metricsBox.width.toFixed(0)}／${figureBox.width.toFixed(0)}）`)
  }
  if (tableMode) {
    // 表頭按鈕後面藏著給讀屏的排序狀態（「，由大到小排序中」，2026-11-14 方案 A），只比欄名。一顆按鈕一個欄名：股數在市值下面一行
    //（2026-11-14「合併成兩行的格子」），同一格兩顆
    const headers = (await page.locator('.view-table th .symbol-table__head').allInnerTexts()).map(text => text.split('，')[0].trim()).filter(Boolean)
    if (payload === 'market') {
      check(JSON.stringify(headers) === '["名稱","占比"]', `${label}：各檔只有占比（${headers.join('、')}）`)
    } else if (payload === 'ratios') {
      check(JSON.stringify(headers) === '["名稱","占比","報酬率","今日漲跌"]', `${label}：欄位只有勾的那三欄（${headers.join('、')}）`)
      // 今日漲跌在報酬率下面一行（2026-11-19「把報酬率與今日漲跌合一起」）：三欄表頭，報酬率那一格兩顆
      const columnCount = await page.locator('.view-table th:has(.symbol-table__head)').count()
      check(columnCount === 3, `${label}：今日漲跌併在報酬率那一格（${columnCount} 欄）`)
      const first = (await page.locator('.view-table tbody tr').first().innerText()).replace(/\s+/g, ' ')
      check(first.includes('2330') && first.includes('60.0%') && first.includes('+25.00%'), `${label}：依占比排、2330 在第一列，占比 60.0%、報酬率 +25.00%（${first}）`)
    } else {
      check(JSON.stringify(headers) === '["名稱","市值","股數","未實現損益"]', `${label}：欄位只有勾的那三欄，股數在市值下面（${headers.join('、')}）`)
      const row = (await page.locator('.view-table tbody tr', { hasText: '2330' }).innerText()).replace(/\s+/g, ' ')
      // 市值寫萬／億、4 位有效數字（2026-11-19 F1，同持股總覽與篩選的市值欄）
      const value = formatSignificantDigits(1000 * priceOf('2330'), 4)
      const pnl = (1000 * (priceOf('2330') - 80)).toLocaleString('en-US')
      check(row.includes(value) && row.includes(`▲ +${pnl} 元`), `${label}：市值與未實現損益用公開報價算，跟持股總覽同一套（市值 ${value}、損益 +${pnl}；${row}）`)
    }
  } else {
    check(await page.locator('.symbol-table__cards li').count() === 2, `${label}：兩張卡片`)
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}：九宮格與指標表放得下，沒有橫向捲動`)
  }
  const violations = await axe(page)
  check(violations === '0', `${label}：axe 0（${violations}）`)
  await shot(page, `share-holdings-${payload}-${width}`, true)
  await ctx.close()
}

console.log('加到我的觀察清單（分享頁，2026-10-20）')
const openShare = async (ctx, token) => {
  const page = await ctx.newPage()
  await page.goto(`${base}/calendar`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
  await page.evaluate(target => window.useNuxtApp().$router.push(`/share/${target}`), token)
  await page.waitForURL(`**/share/${token}`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500)
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
  return page
}
const posts = () => calls.filter(call => call.startsWith('POST /watchlist'))
// 沒登入：按下去開登入，對話框寫明會存成哪一組；什麼都不寫入，「要存」記下來
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await mock(ctx)
  const page = await openShare(ctx, TOKEN)
  const before = posts().length
  await page.getByRole('button', { name: '加到我的觀察清單' }).click()
  const dialog = page.getByRole('dialog', { name: '登入' })
  await dialog.waitFor({ timeout: 15000 })
  const reason = (await dialog.locator('.login-dialog__reason').innerText()).trim()
  check(reason === '免費註冊或登入後，這份觀察清單會存成你的觀察清單「存股名單」。', `沒登入：開登入，對話框寫明登入或註冊後會存成哪一組（${reason}）`)
  check(posts().length === before && await page.evaluate(() => sessionStorage.getItem('share-import-pending')) === TOKEN, '沒登入：沒有寫入，記下登入後要存')
  // 對話框與 FirebaseUI 的按鈕有淡入：滑鼠移開、等轉場結束再量，不然量到半透明的字
  await page.mouse.move(0, 0); await page.waitForTimeout(1200)
  const dialogViolations = await axe(page)
  check(dialogViolations === '0', `登入對話框 axe 0（${dialogViolations}；FirebaseUI 的字放到 16px、電子郵件那顆底色調深）`)
  // 在同一個對話框裡登入：回來不用再按，自動存好（清單名「存股名單」撞了，加編號）
  await dialog.locator('.firebaseui-idp-password').click({ timeout: 30000 })
  await dialog.locator('input[name="email"]').fill(process.env.A11Y_TEST_EMAIL); await dialog.locator('.firebaseui-id-submit').click()
  await dialog.locator('input[name="password"]').fill(process.env.A11Y_TEST_PASSWORD); await dialog.locator('.firebaseui-id-submit').click()
  const saved = page.locator('.share-page__saved')
  await saved.waitFor({ timeout: 60000 })
  const created = posts().slice(before)
  check(JSON.stringify(created) === JSON.stringify([`POST /watchlists 存股名單 2 ${symbols.join(',')} ${TOKEN}`]), `登入後自動存：一次送整批，建「存股名單 2」、照分享的順序 ${symbols.length} 檔、記住是哪一條分享（${created.join('｜')}）`)
  check((await saved.innerText()).includes('已存成觀察清單「存股名單 2」') && (await saved.getAttribute('href')) === '/watchlist?list=w-new-1', '存好之後按鈕換成連到那一組的連結')
  check(await page.evaluate(() => sessionStorage.getItem('share-import-pending')) === null, '「要存」用過就清掉')
  await ctx.close()
}
// 已登入：按一下就存好，不用填任何東西；持股照分享的順序
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await mock(ctx, { holdingsPayload: 'market' })
  const page = await openShare(ctx, TOKEN_H)
  const before = posts().length
  await page.getByRole('button', { name: '加到我的觀察清單' }).click()
  await page.locator('.share-page__saved').waitFor({ timeout: 30000 })
  const created = posts().slice(before)
  check(JSON.stringify(created) === JSON.stringify([`POST /watchlists 小明分享的持股 0056,2330 ${TOKEN_H}`]), `已登入：按一下存成「小明分享的持股」（分享者填的名稱），0056、2330 照分享的順序、一次寫入（${created.join('｜')}）`)
  // 「已存成觀察清單」的提示正在淡入：等轉場結束再量（提示本身的對比照樣量）
  await page.mouse.move(0, 0); await page.waitForTimeout(1200)
  const violations = await axe(page)
  check(violations === '0', `存好之後 axe 0（${violations}）`)
  // 離開再回來（站內換頁；重新整理會在伺服器端讀分享，攔不到）：存過、清單也還在（業務中台記著是從這條分享存的），直接顯示連結，
  // 不會再存一次。先清掉這台瀏覽器的儲存，證明靠的是帳號裡的清單，不是本機記錄
  await page.evaluate(() => localStorage.clear())
  await page.evaluate(() => window.useNuxtApp().$router.push('/calendar')); await page.waitForURL('**/calendar')
  await page.evaluate(target => window.useNuxtApp().$router.push(`/share/${target}`), TOKEN_H)
  await page.waitForURL(`**/share/${TOKEN_H}`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500)
  check(await page.locator('.share-page__saved').count() === 1 && await page.getByRole('button', { name: '加到我的觀察清單' }).count() === 0 && posts().length === before + 1, '回到這一頁（本機記錄清掉了）直接顯示「已存成觀察清單」，不會重複存')
  await ctx.close()
}

console.log('被擋下的寫入：', JSON.stringify(calls.filter(call => call.startsWith('BLOCKED'))))
await browser.close()
if (failures) { console.log(`\n${failures} 項失敗`); process.exit(1) }
console.log('\n全部通過')
