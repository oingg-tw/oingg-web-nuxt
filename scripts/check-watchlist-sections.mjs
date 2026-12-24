// 觀察清單依類別分段，欄位組合跟篩選共用（2026-11-06，使用者選方案 B：「這樣就可以跟篩選那邊的欄位設定共用一套，簡化管理」）：
//   - 混合清單分成普通股、ETF、特別股三段，各段讀得到自己的數字；2026-12-08 起沒有固定欄（使用者選「拿掉固定欄」），收盤價是基本欄位裡的一般欄位
//   - 只有一種類別時沒有分段標題；ETF 只問清單上的 ETF，一次 200 檔；不再碰 /users/me/watchlist-columns
//   - 顯示欄位：選一組＝那一類的 isDefault，選基本欄位＝清掉；欄位設定：有組合就改那一組，基本欄位就新增一組並設成預設，額度滿了開額度彈窗
//   - ETF 讀不到時只有 ETF 那一段空著，普通股照常顯示
//   - 訪客沒有選單，欄位設定是登入；手機是對齊的四欄表、沒有橫向捲動；傳給朋友只有代號、名稱與網站首頁的網址
// 2026-11-07 改版（使用者看過方案頁選 A，再加 B 的「今天」）：每一類的工具收成一顆「欄位」選單（2026-11-14 換成篩選的顯示欄位：下拉＋新增＋管理），
// 備註與移除收進「編輯」（「今天」那一塊 2026-11-08 拿掉：使用者「觀察清單移除summary」）。
// 2026-11-11 表格換成篩選的結果表（SharedMetricTable，使用者：「以篩選那邊的表格為主」，電腦版「拿掉，跟篩選一樣」、手機「改成篩選的
// 卡片」）：欄位設定是表格自己的按鈕，窄的時候是卡片與排序列；河道位置有七格軌道（使用者的例子：淨值比河流圖原本是原始文字），格子連到指標頁
// 清單、欄位組合、方案是攔截的假資料（寫入記下來比對），報價、ETF、特別股讀真的本機業務中台。
//
// Run: 本機 dev（:3000）與業務中台開著，node --env-file=.env scripts/check-watchlist-sections.mjs（要 A11Y_TEST_EMAIL／A11Y_TEST_PASSWORD；
// BASE= 換伺服器；DIR=資料夾 存截圖）
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { signedInState } from './sign-in.mjs'

const base = process.env.BASE ?? 'http://localhost:3000'
const dir = process.env.DIR
let failures = 0
const check = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }

const MIXED = ['2330', '0050', '2881A']
// 2026-12-08 拿掉的固定欄：不該再出現（除息／發放 2026-12-15 起是型錄的「下一次股利事件日」三欄）
const GONE_FIXED = ['漲跌', '除息／發放']
const preset = (id, name, isDefault, fields) => ({ id, name, isDefault, columns: fields.map(field => ({ field })), createdAt: 'x', updatedAt: 'y' })
const newState = (items = MIXED) => ({
  items,
  presets: { common: [], etf: [preset('e1', '看配息與成本', false, ['trailing12MonthDistributionYieldPct.snapshot', 'premiumDiscountPct.snapshot'])], preferred: [] },
  writes: [],
  etfBodies: [],
  oldApi: 0,
  quotaFull: false,
  blocked: []
})

const mock = (ctx, state) => ctx.route('**/*', async (route) => {
  const req = route.request(); const url = new URL(req.url()); const p = url.pathname; const m = req.method()
  const body = () => JSON.parse(req.postData() ?? '{}')
  if (p === '/api/core/billing/entitlement' && m === 'GET') return route.fulfill({ json: { tier: 'FREE', source: 'none', status: null, currentPeriodEndsAt: null, trialEndsAt: null, renewalMode: null, quotas: { watchlistItemCount: 10, customHoldingColumnCount: 10, screenerPresetCount: 3, columnPresetCount: 3 }, usage: {} } })
  if (p === '/api/core/billing/plans' && m === 'GET') return route.fulfill({ json: { plans: [] } })
  if (p === '/api/core/watchlists' && m === 'GET') return route.fulfill({ json: { watchlists: [{ id: 'w-1', name: '存股名單', position: 0, createdAt: '2026-10-01T00:00:00Z' }] } })
  if (p === '/api/core/watchlist' && m === 'GET') return route.fulfill({ json: { entries: state.items.map(symbol => ({ id: `i-${symbol}`, watchlistId: 'w-1', symbol, note: null, createdAt: 'x', updatedAt: 'y' })) } })
  if (p === '/api/core/users/me/watchlist-columns') {
    state.oldApi++
    return route.abort()
  }
  if (p === '/api/core/screener/column-presets' && m === 'GET') return route.fulfill({ json: { columnPresets: state.presets[url.searchParams.get('universe')] } })
  if (p === '/api/core/screener/column-presets' && m === 'POST') {
    const { universe, name, columns } = body()
    state.writes.push(`POST ${universe} ${name} ${columns.map(column => column.field).join(',')}`)
    if (state.quotaFull) return route.fulfill({ status: 403, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: 'Forbidden', status: 403, code: 'quota_exceeded' }) })
    const created = preset(`new-${universe}`, name, false, columns.map(column => column.field))
    state.presets[universe].push(created)
    return route.fulfill({ json: { columnPreset: created } })
  }
  // 管理（2026-11-14 顯示欄位同篩選）：排序與刪除
  if (p === '/api/core/screener/column-presets/reorder' && m === 'POST') {
    state.writes.push(`REORDER ${body().ids.join(',')}`)
    return route.fulfill({ status: 204 })
  }
  if (p.startsWith('/api/core/screener/column-presets/') && m === 'DELETE') {
    const id = p.split('/').at(-1)
    state.writes.push(`DELETE ${id}`)
    for (const universe of Object.keys(state.presets)) state.presets[universe] = state.presets[universe].filter(set => set.id !== id)
    return route.fulfill({ status: 204 })
  }
  if (p.startsWith('/api/core/screener/column-presets/') && m === 'PATCH') {
    const id = p.split('/').at(-1)
    const patch = body()
    state.writes.push(`PATCH ${id} ${JSON.stringify(patch)}`)
    const list = Object.values(state.presets).find(sets => sets.some(set => set.id === id))
    if (patch.isDefault === true) for (const set of list) set.isDefault = false
    const set = list.find(item => item.id === id)
    Object.assign(set, patch)
    return route.fulfill({ json: { columnPreset: set } })
  }
  if (p === '/api/core/etf-screener' && m === 'POST') {
    state.etfBodies.push(body())
    return route.continue()
  }
  if (m === 'GET' || p === '/api/core/screener/values' || /identitytoolkit|securetoken/.test(url.host + p)) return route.continue()
  state.blocked.push(`${m} ${p}`)
  return route.abort()
})

const browser = await chromium.launch()
const storageState = await signedInState(browser, base, context => mock(context, newState()))

const open = async (ctx, path, ready = '.watchlist-page__count') => {
  const page = await ctx.newPage()
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.locator(ready).first().waitFor({ state: 'visible', timeout: 60000 })
  await page.waitForFunction(() => !document.querySelector('.app-skeleton'), null, { timeout: 60000 })
  await page.waitForTimeout(800)
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
  return page
}
const shot = (page, name) => (dir ? page.screenshot({ path: `${dir}/watchlist-${name}.png`, fullPage: true }) : null)
const headersOf = section => section.locator('.smt-table-view .el-table__header-wrapper thead th').allInnerTexts().then(list => list.map(text => text.trim()))
// 基金月報的欄名帶月份（規模 2026-09）
const sameHeader = (text, header) => text === header || text.startsWith(`${header} `)
const sectionOf = (page, label) => page.locator(`.watchlist-section[aria-label="${label}"]`)
const cellOf = async (section, rowName, header) => {
  const headers = await headersOf(section)
  const row = section.locator('.smt-table-view .el-table__body tr.el-table__row', { hasText: rowName })
  return (await row.locator('td').nth(headers.findIndex(text => sameHeader(text, header))).innerText()).trim()
}
// 顯示欄位同篩選的下拉（ScreenerPresetSelect，2026-11-14）
const pick = async (page, section, name) => {
  await section.locator('.screener-preset-select__select').click()
  await page.locator('.el-select-dropdown__item:visible', { hasText: name }).first().click()
  await page.waitForTimeout(1500)
}
const openSettings = section => section.locator('.smt-toolbar__settings').click()

console.log('混合清單（1440）')
{
  const state = newState()
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await mock(ctx, state)
  const page = await open(ctx, '/watchlist')
  const titles = await page.locator('.watchlist-section__title').allInnerTexts()
  check(titles.join('|').replace(/\s/g, '') === '普通股1檔|ETF1檔|特別股1檔', `三段依序（${titles.join('、')}）`)
  const common = sectionOf(page, '普通股')
  const etf = sectionOf(page, 'ETF')
  const preferred = sectionOf(page, '特別股')
  for (const [name, section] of [['普通股', common], ['ETF', etf], ['特別股', preferred]]) {
    const headers = await headersOf(section)
    check(headers[0] === '代號' && headers[1] === '名稱' && !headers.some(text => GONE_FIXED.includes(text)), `${name}：沒有固定欄（${headers.join('、')}）`)
  }
  check(/^\d/.test(await cellOf(common, '台積電', '交易所 本益比')), '普通股讀得到本益比')
  check(/^\d/.test(await cellOf(etf, '0050', '規模')), 'ETF 讀得到規模')
  check(/^\d/.test(await cellOf(preferred, '2881A', '票面利率')), '特別股讀得到票面利率')
  check(/^\d/.test(await cellOf(etf, '0050', '收盤價')) && !(await headersOf(etf)).slice(5).includes('收盤價'), '收盤價不重複畫')
  const asked = state.etfBodies.at(-1)
  check(asked?.symbols?.join() === '0050' && asked?.pageSize === 200, `ETF 只問清單上的 ETF、一次 200 檔（${JSON.stringify(asked?.symbols)}、${asked?.pageSize}）`)
  check(state.oldApi === 0, '不再碰 /users/me/watchlist-columns')
  await shot(page, 'mixed-1440')

  // 卡片拆框與表格換卡片同一個寬度（2026-11-30，使用者：「觀察清單 ui group好像間距跑掉了」：視窗 768 有捲軸時，容器 721px，卡片拆了框、
  // 表格還是表格，工具列貼到邊）。視窗 750～790 一 px 一 px 掃，每一段都是有框⇔表格
  const mismatched = []
  for (let width = 750; width <= 790; width++) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(100)
    const cards = await page.evaluate(() => [...document.querySelectorAll('.watchlist-table__card')].map((card) => {
      const view = card.querySelector('.smt-table-view')
      const framed = getComputedStyle(card).borderLeftWidth !== '0px'
      return framed === (!!view && getComputedStyle(view).display !== 'none')
    }))
    if (!cards.length || cards.includes(false)) mismatched.push(width)
  }
  check(!mismatched.length, `視窗 750～790：每一段有框就是表格、沒框就是卡片（不合：${mismatched.join('、') || '無'}）`)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(300)

  // 備註與移除收進編輯
  check(await page.locator('.smt-table-view .smt-actions').count() === 0, '平常沒有備註、移除')
  await page.getByRole('button', { name: '編輯', exact: true }).click()
  check(await page.locator('.smt-table-view .smt-actions').count() === 3 && (await headersOf(common)).at(-1) === '操作', '按編輯才有操作欄（備註、移除）')
  await page.getByRole('button', { name: '完成', exact: true }).click()
  check(await page.locator('.smt-table-view .smt-actions').count() === 0, '按完成收起來')
  // 顯示欄位同篩選（2026-11-14，使用者：「欄位組合也比照確保ux一致性」）：下拉寫著現在那一組，旁邊是＋新增與管理
  const setSelect = common.locator('.screener-preset-select__select')
  check((await setSelect.innerText()).trim() === '基本欄位' && await common.getByRole('button', { name: '新增欄位組合' }).isVisible() && await common.getByRole('button', { name: '管理顯示欄位' }).isVisible(), `顯示欄位：下拉寫著現在那一組，旁邊是新增與管理（${(await setSelect.innerText()).trim()}）`)

  await pick(page, etf, '看配息與成本')
  check(state.writes.at(-1) === 'PATCH e1 {"isDefault":true}', `選組合＝設成預設（${state.writes.at(-1)}）`)
  check((await headersOf(etf)).includes('折溢價率') && !(await headersOf(etf)).some(text => sameHeader(text, '規模')), '選了組合，欄位跟著換')
  check((await headersOf(common)).some(text => text.startsWith('交易所 本益比')), '別的段不受影響')
  await pick(page, etf, '基本欄位')
  check(state.writes.at(-1) === 'PATCH e1 {"isDefault":false}', `選基本欄位＝清掉預設（${state.writes.at(-1)}）`)

  // 基本欄位沒有組合：欄位設定新增一組並設成預設
  await openSettings(preferred)
  const dialog = page.getByRole('dialog', { name: '欄位設定' })
  await dialog.waitFor({ state: 'visible' })
  await dialog.getByRole('button', { name: /移除「最差殖利率 YTW」/ }).click()
  await dialog.getByRole('button', { name: '儲存' }).click()
  await page.waitForTimeout(1500)
  check(state.writes.some(write => write.startsWith('POST preferred 顯示欄位 ') && !write.includes('ytwPct')), '基本欄位改欄位：新增一組')
  check(state.writes.at(-1) === 'PATCH new-preferred {"isDefault":true}', `並設成預設（${state.writes.at(-1)}）`)
  check(!(await headersOf(preferred)).includes('最差殖利率 YTW'), '表格跟著少一欄')

  // 已經有組合：改那一組，不新增
  await pick(page, etf, '看配息與成本')
  await openSettings(etf)
  await dialog.waitFor({ state: 'visible' })
  await dialog.getByRole('button', { name: /移除「折溢價率」/ }).click()
  await dialog.getByRole('button', { name: '儲存' }).click()
  await page.waitForTimeout(1500)
  check(state.writes.at(-1) === 'PATCH e1 {"columns":[{"field":"trailing12MonthDistributionYieldPct.snapshot"}]}', `有組合就改那一組（${state.writes.at(-1)}）`)

  // 管理同篩選：改名存進那一組
  await etf.getByRole('button', { name: '管理顯示欄位' }).click()
  const manage = page.getByRole('dialog', { name: '管理顯示欄位' })
  await manage.waitFor({ state: 'visible' })
  await manage.getByLabel('「看配息與成本」的名稱').fill('配息成本')
  await manage.getByRole('button', { name: '儲存' }).click()
  await page.waitForTimeout(1200)
  check(state.writes.at(-1) === 'PATCH e1 {"name":"配息成本"}' && (await etf.locator('.screener-preset-select__select').innerText()).trim() === '配息成本', `管理：改名存進那一組（${state.writes.at(-1)}）`)
  // 複製：副本用原本那組的欄位建立、排在它後面、儲存後就用它；刪掉正在用的那一組：換到鄰近的那一組（同篩選頁）
  const writesBefore = state.writes.length
  await etf.getByRole('button', { name: '管理顯示欄位' }).click()
  await manage.waitFor({ state: 'visible' })
  // 工具列在選到那一組的正下方（2026-12-22 管理彈窗改版）：先點那一組的名稱框
  await manage.getByLabel('「配息成本」的名稱').click()
  await manage.getByRole('button', { name: '複製「配息成本」' }).click()
  await manage.getByRole('button', { name: '儲存' }).click()
  await page.waitForTimeout(1500)
  const copied = state.writes.slice(writesBefore).join(' | ')
  // 原本那組上面剛在欄位設定拿掉折溢價率，副本照它現在的欄位
  check(copied === 'POST etf 配息成本 的副本 trailing12MonthDistributionYieldPct.snapshot | REORDER e1,new-etf | PATCH new-etf {"isDefault":true}', `管理：複製、排在後面、改用副本（${copied}）`)
  await etf.getByRole('button', { name: '管理顯示欄位' }).click()
  await manage.waitFor({ state: 'visible' })
  await manage.getByLabel('「配息成本 的副本」的名稱').click()
  await manage.getByRole('button', { name: '刪除「配息成本 的副本」' }).click()
  await manage.getByRole('button', { name: '儲存' }).click()
  await page.waitForTimeout(1500)
  check(state.writes.slice(-2).join(' | ') === 'DELETE new-etf | PATCH e1 {"isDefault":true}' && (await etf.locator('.screener-preset-select__select').innerText()).trim() === '配息成本', `管理：刪掉正在用的那一組，換到鄰近的那一組（${state.writes.slice(-2).join(' | ')}）`)

  // 額度滿了：開額度彈窗，表格不變
  state.quotaFull = true
  await openSettings(common)
  await dialog.waitFor({ state: 'visible' })
  await dialog.getByRole('button', { name: /移除「交易所 本益比/ }).click()
  await dialog.getByRole('button', { name: '儲存' }).click()
  await page.waitForTimeout(1200)
  check(await page.locator('.quota-dialog').isVisible(), '額度滿了開額度彈窗')
  check((await headersOf(common)).some(text => text.startsWith('交易所 本益比')), '沒存到，表格不變')

  // ＋新增同篩選：「空白開始」建一組空的並設成預設（欄位之後在欄位設定加）
  state.quotaFull = false
  await page.locator('.quota-dialog').getByRole('button', { name: '知道了' }).click()
  await common.getByRole('button', { name: '新增欄位組合' }).click()
  const add = page.getByRole('dialog', { name: '新增欄位組合' })
  await add.waitFor({ state: 'visible' })
  await add.getByRole('button', { name: '空白開始' }).click()
  await page.waitForTimeout(1500)
  check(state.writes.slice(-2).join(' | ') === 'POST common 欄位組合 1  | PATCH new-common {"isDefault":true}' && (await common.locator('.screener-preset-select__select').innerText()).trim() === '欄位組合 1', `新增：空白的一組、設成預設（${state.writes.slice(-2).join(' | ')}）`)
  check(state.blocked.length === 0, `沒有意料外的寫入（${state.blocked.join('、')}）`)
  await ctx.close()
}

console.log('ETF 讀不到')
{
  const state = newState()
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await mock(ctx, state)
  await ctx.route('**/api/core/etf-screener', route => route.fulfill({ status: 502, contentType: 'application/problem+json', body: JSON.stringify({ title: 'Bad Gateway', status: 502 }) }))
  const page = await open(ctx, '/watchlist')
  check(/^\d/.test(await cellOf(sectionOf(page, '普通股'), '台積電', '收盤價')), '普通股照常顯示')
  check(/^\d/.test(await cellOf(sectionOf(page, '特別股'), '2881A', '票面利率')), '特別股照常顯示')
  check(await cellOf(sectionOf(page, 'ETF'), '0050', '收盤價') === '－', 'ETF 空著等重試，不寫成假的數字')
  await ctx.close()
}

console.log('已經離開市場的')
{
  // 2026-12-24：目錄（/securities）沒有的，名稱與種類從離開市場的名單補，下市的 ETF 不能變成只有代號的普通股；搜尋框找得到它，沒有下市日的只寫「已下櫃」
  const state = newState(['2330', '2311', '00847B'])
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await mock(ctx, state)
  await ctx.route('**/api/cached/securities*', async (route) => {
    const response = await route.fetch()
    const list = await response.json()
    await route.fulfill({ response, json: { ...list, entries: list.entries.filter(entry => entry.symbol !== '00847B') } })
  })
  await ctx.route('**/api/cached/stocks/delisted', async (route) => {
    const response = await route.fetch()
    const list = await response.json()
    await route.fulfill({ response, json: { companies: [...list.companies.filter(entry => entry.symbol !== '00847B'), { symbol: '00847B', companyName: '中信美國市政債', market: 'otc', delistingDate: null, type: 'etf' }] } })
  })
  const page = await open(ctx, '/watchlist')
  const rowsOf = async name => (await sectionOf(page, name).locator('.smt-table-view .el-table__body tr.el-table__row').allInnerTexts()).join('｜')
  check((await rowsOf('ETF')).includes('中信美國市政債'), `下市的 ETF 在 ETF 那一段、有名稱（${(await rowsOf('ETF')).slice(0, 60)}）`)
  check((await rowsOf('普通股')).includes('日月光'), '下市的公司有名稱')
  const input = page.locator('.app-header-menu__input input')
  await input.fill('00847')
  await page.waitForTimeout(800)
  const found = (await page.locator('.app-header-menu__popper li:visible').allInnerTexts()).join('')
  check(found.includes('中信美國市政債') && found.includes('已下櫃'), `搜尋框找得到下市的 ETF（${found.replace(/\s+/g, ' ')}）`)
  await input.fill('2311')
  await page.waitForTimeout(800)
  check((await page.locator('.app-header-menu__popper li:visible').allInnerTexts()).join('').includes('2018 年下市'), '搜尋框照樣找得到下市的公司')
  await ctx.close()
}

console.log('只有一種類別')
{
  const state = newState(['2330', '2317'])
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await mock(ctx, state)
  const page = await open(ctx, '/watchlist')
  check(await page.locator('.watchlist-section').count() === 1 && await page.locator('.watchlist-section__title').count() === 0, '一段、沒有標題')
  check(await page.locator('.screener-preset-select').count() === 1, '一組顯示欄位')
  check(state.etfBodies.length === 0, `清單沒有 ETF 就不問（${state.etfBodies.length} 次）`)
  await ctx.close()
}

console.log('手機（375）')
{
  const state = newState()
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, storageState })
  await mock(ctx, state)
  const page = await open(ctx, '/watchlist')
  check(await page.locator('.watchlist-section').count() === 3, '三段')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check(overflow <= 0, `沒有橫向捲動（多 ${overflow}px）`)
  const etf = sectionOf(page, 'ETF')
  // 同篩選結果的手機：一檔一張卡片，固定欄在前面，排序是卡片上面的排序列
  check(await etf.locator('.smt-card:visible').count() === 1 && await etf.locator('.smt-table-view').isHidden(), '卡片，不是表格')
  const labels = (await etf.locator('.smt-card:visible dt').allInnerTexts()).map(text => text.trim())
  check(!labels.some(text => GONE_FIXED.includes(text)) && labels.some(text => sameHeader(text, '規模')), `卡片：沒有固定欄、是 ETF 的欄位（${labels.join('、')}）`)
  const sortOptions = await etf.locator('.sort-control__select option').allInnerTexts()
  check(!sortOptions.some(text => GONE_FIXED.includes(text)) && sortOptions.some(text => sameHeader(text, '規模')) && await etf.locator('.smt-columns-open').isVisible(), `排序列與「欄位 N 個」（${sortOptions.join('、')}）`)
  await page.getByRole('button', { name: '編輯', exact: true }).click()
  check(await etf.locator('.smt-card__actions:visible').count() === 1, '編輯：卡片底下有備註、移除')
  await shot(page, 'mixed-375-edit')
  await page.getByRole('button', { name: '完成', exact: true }).click()
  const violations = (await new AxeBuilder({ page }).include('.watchlist-page').analyze()).violations
  check(violations.length === 0, `axe ${violations.map(item => `${item.id}(${item.nodes.length})`).join('、') || '0'}`)
  await shot(page, 'mixed-375')
  await ctx.close()
}

console.log('跟篩選一樣的格子（1440）')
{
  // 使用者的例子：淨值比河流圖在觀察清單原本是原始文字。普通股用一組「淨值比河流圖、ROE」，報價與數值讀本機業務中台
  const state = newState(['2330'])
  state.presets.common = [preset('c1', '河流圖', true, ['pbRatioRiverBand.5Y_1D', 'roe.TTM'])]
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await mock(ctx, state)
  const page = await open(ctx, '/watchlist')
  const common = page.locator('.watchlist-section')
  const headers = await headersOf(common)
  const river = common.locator('.smt-table-view .el-table__body tr.el-table__row').locator('td').nth(headers.findIndex(text => text.startsWith('股價淨值比河流圖') || text.includes('河')))
  check(await river.locator('.screener-result-table__zone-track').count() === 1, `河道位置有七格軌道（${(await river.innerText()).trim()}）`)
  const roe = common.locator('.smt-table-view .el-table__body tr.el-table__row').locator('td').nth(headers.findIndex(text => text.startsWith('ROE')))
  check(await roe.locator('a').getAttribute('href') === '/stock/2330/roe', `格子連到那家公司那支指標的頁（${await roe.locator('a').getAttribute('href')}）`)
  await shot(page, 'river-1440')
  await ctx.close()
}

console.log('訪客')
{
  const state = newState()
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await mock(ctx, state)
  const page = await open(ctx, '/watchlist')
  check(await page.locator('.watchlist-section').count() === 1, '市值前 10 大是一段')
  check(await page.locator('.watchlist-columns').count() === 0 && await page.getByRole('button', { name: '編輯', exact: true }).count() === 0, '沒有欄位選單、沒有編輯')
  await page.getByRole('button', { name: '欄位設定' }).click()
  await page.locator('#firebaseui-auth-container').waitFor({ state: 'attached', timeout: 10000 })
  check(await page.getByRole('dialog', { name: '欄位設定' }).count() === 0, '欄位設定是登入')
  await ctx.close()
}

console.log('傳給朋友（2026-12-22 取代分享連結）')
{
  const state = newState()
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState, permissions: ['clipboard-read', 'clipboard-write'] })
  await mock(ctx, state)
  const page = await ctx.newPage()
  await page.goto(`${base}/watchlist`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: '傳給朋友' }).click()
  await page.waitForTimeout(500)
  const lines = (await page.evaluate(() => navigator.clipboard.readText())).split(/\r?\n/)
  check(/^我的觀察清單（\d{4}\/\d\d\/\d\d）$/.test(lines[0]), `第一行是名稱與日期（${lines[0]}）`)
  const listed = lines.slice(1, -2)
  const codes = listed.map(line => line.split(' ')[0])
  check(codes.length === state.items.length && codes.join() === [...state.items].sort().join() && listed.every(line => /^\S+ \S+$/.test(line)), `每一檔只有代號與名稱，照代號排（${listed.join('、')}）`)
  check(lines.at(-2) === '' && lines.at(-1) === `整理工具：安盈選股 ${new URL(base).origin}`, `最後一行是網站的首頁網址，不是名單的連結（${lines.at(-1)}）`)
  check(!state.blocked.length && !state.writes.length, '不經過伺服器')
  await ctx.close()
}

await browser.close()
if (failures) {
  console.log(`\n${failures} 項失敗`)
  process.exit(1)
}
console.log('\n全部通過')
