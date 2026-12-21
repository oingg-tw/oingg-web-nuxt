// 從指標目錄挑欄位（2026-10-20，使用者：「…抽成一個完整元件 讓 watchlist 也是走同樣邏輯」）：/watchlist 欄位設定彈窗的「＋ 新增欄位」
//（2026-10-22 起）：挑選器本體在彈窗裡換一頁（不疊彈窗），挑了回到清單、按「儲存」才存進欄位組合（2026-11-06 起跟篩選共用，分段與額度見
// check-watchlist-sections）。原本也測 /holdings/columns 的「新增指標」，那一頁 2026-12-21 刪了
// 持股、觀察清單、欄位設定、方案全是攔截的假資料；寫入一律擋下並記錄（PUT 的內容拿來比對）。
//
// Run: 本機 dev（:3000）開著，node --env-file=.env scripts/check-metric-columns.mjs（要 A11Y_TEST_EMAIL／A11Y_TEST_PASSWORD）
import { chromium } from 'playwright'
import { signedInState } from './sign-in.mjs'
const base = process.env.BASE ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }

// 預期的欄名照目錄算（「交易所／即時」前綴＋期別），不寫死
const catalog = await (await fetch(`${base}/api/hub/filter-schema`)).json()
const roe = catalog.categories.flatMap(category => category.metrics).find(metric => metric.key === 'roe')
// 挑單季：普通股的基本欄位 2026-12-07 起是篩選的總覽（7 欄），近四季的 ROE 本來就在裡面，挑它不會多一欄
const ROE_Q_LABEL = `${roe.nameSuffix ? `${roe.nameSuffix} ${roe.name}` : roe.name}（單季）`

const puts = []
const blocked = []
// 設了就扣住帶 roe.Q 的 /screener/values，resolve() 才放行：看欄位設定按儲存後的讀取遮罩
let holdRoe = null
const mock = async (ctx) => {
  await ctx.route('**/*', async (route) => {
    const req = route.request(); const url = new URL(req.url()); const p = url.pathname; const m = req.method()
    if (p === '/api/core/billing/entitlement' && m === 'GET') return route.fulfill({ json: { tier: 'FREE', source: 'none', status: null, currentPeriodEndsAt: null, trialEndsAt: null, renewalMode: null, quotas: { watchlistItemCount: 10, customHoldingColumnCount: 10, screenerPresetCount: 3, columnPresetCount: 3 }, usage: {} } })
    if (p === '/api/core/portfolios' && m === 'GET') return route.fulfill({ json: { portfolios: [{ id: 'p-a', name: '元大', brokerCode: null, position: 0, createdAt: '2026-10-01T00:00:00Z' }] } })
    if (p === '/api/core/holdings' && m === 'GET') return route.fulfill({ json: { holdings: [{ symbol: '2330', quantity: 1000, costUnknownQuantity: 0, averageCost: '580.0000', totalCost: '580000', realizedProfitLoss: '0', close: '100', tradeDate: '2026-10-16', dayClose: '100', dayCloseTradeDate: '2026-10-16', priceChange: '2' }, { symbol: '0056', quantity: 2000, costUnknownQuantity: 0, averageCost: '36.5100', totalCost: '73020', realizedProfitLoss: '0', close: '100', tradeDate: '2026-10-16', dayClose: '100', dayCloseTradeDate: '2026-10-16', priceChange: '2' }] } })
    if (p === '/api/core/shares' && m === 'GET') return route.fulfill({ json: { shares: [] } })
    if (p === '/api/core/screener/column-presets' && m === 'GET') return route.fulfill({ json: { columnPresets: [] } })
    if (p === '/api/core/screener/column-presets' && m === 'POST') {
      const body = JSON.parse(req.postData() ?? '{}')
      puts.push({ path: p, universe: body.universe, columns: body.columns })
      return route.fulfill({ json: { columnPreset: { id: 'set-1', name: body.name, isDefault: false, columns: body.columns } } })
    }
    if (p.startsWith('/api/core/screener/column-presets/') && m === 'PATCH') return route.fulfill({ json: { columnPreset: { id: 'set-1', name: '觀察清單欄位', isDefault: true, columns: puts.at(-1)?.columns ?? [] } } })
    if (p === '/api/core/watchlists' && m === 'GET') return route.fulfill({ json: { watchlists: [{ id: 'w-1', name: '存股名單', position: 0, sourceShareToken: null, createdAt: '2026-10-01T00:00:00Z' }] } })
    if (p === '/api/core/watchlist' && m === 'GET') return route.fulfill({ json: { entries: ['2330', '0056'].map(symbol => ({ id: `i-${symbol}`, watchlistId: 'w-1', symbol, note: null, createdAt: 'x', updatedAt: 'y' })) } })
    // 公開的讀取 POST：ROE 2330 是 15.2（%）、0056（ETF）沒有；報價一律 100
    if (p === '/api/core/screener/values' && m === 'POST') {
      const body = JSON.parse(req.postData() ?? '{}')
      if (holdRoe && body.columns.some(({ field }) => field === 'roe.Q')) await holdRoe.promise
      const valueOf = (symbol, field) => (field.startsWith('roe.') ? (symbol === '2330' ? '15.2' : null) : field === 'livePriceChange.EOD' ? '2' : field === 'livePriceChangeRate.EOD' ? '2.04' : '100')
      return route.fulfill({ json: { results: body.symbols.map(symbol => ({ symbol, values: Object.fromEntries(body.columns.map(({ field }) => [field, { value: valueOf(symbol, field), knowledgeDate: '2026-10-16', nullReason: null }])) })) } })
    }
    if (m === 'GET' || p === '/api/core/etf-screener' || /identitytoolkit|securetoken/.test(url.host + p)) return route.continue()
    blocked.push(`${m} ${p}`)
    return route.abort()
  })
}

const browser = await chromium.launch()
const storageState = await signedInState(browser, base, mock)

const open = async (ctx, path) => {
  const page = await ctx.newPage()
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 180000 }); await page.waitForTimeout(2000)
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
  return page
}
// 搜「ROE」、點那一個期別的列（英文縮寫要搜得到）
const pickRoe = async (page, dialog, label) => {
  await dialog.getByRole('textbox', { name: '搜尋指標名稱' }).fill('ROE'); await page.waitForTimeout(300)
  await dialog.locator('.indicator-dialog__item', { hasText: label }).first().click(); await page.waitForTimeout(1500)
}

console.log('觀察清單「＋ 新增欄位」（1440）')
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await mock(ctx)
  const page = await open(ctx, '/watchlist')
  // 2026-11-11 起表格是篩選的結果表：欄位設定是每一段表格自己的按鈕（同篩選），第一段是普通股
  await page.locator('.watchlist-section').first().locator('.smt-toolbar__settings').click(); await page.waitForTimeout(500)
  // 沒有「重設預設欄位」（2026-12-08 拿掉，使用者：「根本不應該出現在用戶自定義的欄位當中」）
  check(await page.getByRole('dialog', { name: '欄位設定' }).getByRole('button', { name: '重設預設欄位' }).count() === 0, '欄位設定沒有「重設預設欄位」')
  await page.getByRole('button', { name: '＋ 新增欄位' }).click(); await page.waitForTimeout(800)
  const dialog = page.getByRole('dialog', { name: '新增欄位' })
  check(await dialog.isVisible() && await page.locator('.el-dialog:visible').count() === 1, '欄位設定的「＋ 新增欄位」在同一個彈窗換成挑指標（不疊彈窗）')
  // 2026-12-09，使用者：「欄位設定 切到新增欄位時請focus在搜尋框」
  check(await page.evaluate(() => document.activeElement?.matches('.indicator-dialog__search input') ?? false), '換到「新增欄位」，焦點在搜尋框')
  await pickRoe(page, dialog, ROE_Q_LABEL)
  const settings = page.getByRole('dialog', { name: '欄位設定' })
  check(await settings.locator('.column-settings__row', { hasText: ROE_Q_LABEL }).count() === 1, '挑了回到清單、多一列')
  check(!puts.some(put => put.path.endsWith('column-presets')), '還沒按「儲存」就不存')
  // 按下儲存就蓋上讀取遮罩，新欄位的值到了才拿掉（2026-11-15，使用者：「新增欄位並按下儲存以後 要立刻 出現loader」）：值的請求先扣住
  holdRoe = Promise.withResolvers()
  const section = page.locator('.watchlist-section').first()
  const mask = section.locator('.smt-table-view > .el-loading-mask')
  await settings.getByRole('button', { name: '儲存' }).click(); await page.waitForTimeout(150)
  check(await mask.isVisible(), '按下儲存，表格馬上蓋上讀取遮罩')
  await page.waitForTimeout(1500)
  check(await mask.isVisible(), '欄位組合存好了、新欄位的值還沒到：遮罩還在')
  holdRoe.resolve(); holdRoe = null
  await mask.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {})
  check(!await mask.isVisible(), '值到了，遮罩拿掉')
  const roeCells = await section.locator('.smt-table-view .el-table__body-wrapper tr').evaluateAll(rows => rows.map(row => [...row.querySelectorAll('td')].map(cell => cell.textContent.trim()).join(' | ')))
  check(roeCells.some(text => text.startsWith('2330') && text.endsWith('15.2')), `新欄位的值到了：2330 的 ROE 是假資料的 15.2（${roeCells.join(' ／ ')}）`)
  const saved = puts.filter(put => put.path.endsWith('column-presets')).at(-1)
  check(saved?.universe === 'common' && saved.columns.at(-1)?.field === 'roe.Q', `存進普通股的欄位組合，接在最後：roe.Q（${saved?.columns.map(column => column.field).join('、')}）`)
  check(await page.locator('.smt-table-view .el-table__header-wrapper th', { hasText: ROE_Q_LABEL }).count() === 1, `表頭是「${ROE_Q_LABEL}」`)
  await ctx.close()
}

await browser.close()
console.log(`被擋下的寫入： ${JSON.stringify(blocked)}`)
if (failures) { console.log(`\n${failures} 項失敗`); process.exit(1) }
console.log('\n全部通過')
