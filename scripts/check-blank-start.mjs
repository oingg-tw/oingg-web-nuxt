// 普通股「新增篩選」的「空白開始」（2026-12-09，使用者：「簡單用市值排行，篩出前50」）：普通股的查詢至少要一個條件，原本先放「ROE > 30」，
// 數據中台回測高 ROE 兩個景氣循環都輸。改成「市值排名 ≤ 50」（12-09 到 12-10 市值排名還沒上來時是「市場別：上市、上櫃」），照即時市值由大到小。
// 登入測試帳號，但篩選組合與欄位組合全是這支腳本假的：帳號裡什麼都不會變，其他寫入一律擋下。驗：
//   - 建立的那一組只有一個條件：市值排名 ≤ 50，沒有 ROE
//   - 排序存進那一組（即時市值、由大到小），而且只存一次，查詢也照這個排
// Run: 本機 dev（:3000）開著，node --env-file=.env scripts/check-blank-start.mjs（要 A11Y_TEST_EMAIL／PASSWORD）
import { chromium } from 'playwright'

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const browser = await chromium.launch()
let failures = 0
const check = (cond, label, detail = '') => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? `（${detail}）` : ''}`); if (!cond) failures++ }

const shape = { sectorCodes: [], excludeSectorCodes: [], heldPortfolioIds: [], excludeHeldPortfolioIds: [], sortField: null, order: null, lastColumnPresetId: null }
const presets = [{ id: 'c-a', name: '現有的一組', filters: [{ field: 'roe.TTM', min: 10, max: null, exclude: false }], ...shape }]
const columnPresets = [{ id: 'cc-o', name: '總覽', isDefault: true, universe: 'common', columns: [{ field: 'stock.price' }, { field: 'liveMarketCap.EOD' }] }]
const runResult = { screener: { count: 1, page: 1, pageSize: 20, totalPages: 1, columns: [{ field: 'liveMarketCap.EOD', metricName: '市值', fieldName: 'EOD', unit: '元' }], results: [{ symbol: '2330', name: '台積電', values: { 'liveMarketCap.EOD': { value: 5e13, knowledgeDate: '2026-12-09', nullReason: null } } }] } }
const log = { created: [], patches: [], runs: [], blocked: [] }
const mock = async (ctx) => {
  await ctx.route('**/*', async (route) => {
    const req = route.request(); const url = new URL(req.url()); const p = url.pathname; const m = req.method()
    if (p === '/api/core/screener/presets' && m === 'GET') return route.fulfill({ json: { presets } })
    if (p === '/api/core/screener/column-presets' && m === 'GET') return route.fulfill({ json: { columnPresets } })
    if (p === '/api/core/screener/presets' && m === 'POST') {
      const body = req.postDataJSON()
      log.created.push(body)
      const preset = { id: 'c-new', name: '篩選 2', ...shape, filters: body.filters }
      presets.push(preset)
      return route.fulfill({ json: { preset } })
    }
    const one = p.match(/^\/api\/core\/screener\/presets\/([^/]+)$/)
    if (one && m === 'PATCH') {
      const body = req.postDataJSON()
      log.patches.push({ id: one[1], body })
      const preset = presets.find(item => item.id === one[1])
      Object.assign(preset, body)
      return route.fulfill({ json: { preset } })
    }
    const run = p.match(/^\/api\/core\/screener\/presets\/([^/]+)\/run$/)
    if (run) {
      log.runs.push({ id: run[1], search: url.search, body: req.postData() ?? '' })
      return route.fulfill({ json: runResult })
    }
    if (m === 'GET' || /identitytoolkit|securetoken/.test(url.host + p)) return route.continue()
    log.blocked.push(`${m} ${p}`)
    return route.abort()
  })
}

// ---- 登入（同 check-screener-column-memory） ----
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

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
await mock(ctx)
const page = await ctx.newPage()
await page.goto(`${base}/screener/common`, { waitUntil: 'networkidle', timeout: 180000 })
const savedGroup = page.getByRole('group', { name: '我的篩選' })
await savedGroup.waitFor({ timeout: 60000 })
await page.waitForTimeout(1500)
log.patches.length = 0
log.runs.length = 0

await savedGroup.getByRole('button', { name: '新增篩選' }).click()
await page.getByRole('button', { name: '空白開始' }).click()
for (const start = Date.now(); Date.now() - start < 15000 && !log.runs.some(run => run.id === 'c-new'); await page.waitForTimeout(200));
await page.waitForTimeout(1500)

const filters = log.created.at(-1)?.filters ?? []
check(filters.length === 1 && filters[0].field === 'marketCapRank.EOD' && filters[0].min == null && filters[0].max === 50, '空白開始的條件是市值排名 ≤ 50', JSON.stringify(filters))
check(!filters.some(filter => filter.field.startsWith('roe')), '沒有 ROE 條件')
const sortPatches = log.patches.filter(patch => patch.id === 'c-new' && 'sortField' in patch.body)
check(sortPatches.length === 1 && sortPatches[0].body.sortField === 'liveMarketCap.EOD' && sortPatches[0].body.order === 'desc', '排序存進那一組：即時市值由大到小，只存一次', JSON.stringify(log.patches))
const newRuns = log.runs.filter(run => run.id === 'c-new')
check(newRuns.length > 0 && newRuns.every(run => `${run.search} ${run.body}`.includes('liveMarketCap.EOD') && `${run.search} ${run.body}`.includes('desc')), '查詢照即時市值由大到小', newRuns.map(run => `${run.search} ${run.body}`.slice(0, 160)).join(' ／ '))
check(log.blocked.length === 0, '沒有其他寫入', log.blocked.join('、'))

await browser.close()
console.log(failures ? `\nFAIL ${failures}` : '\nALL PASS')
process.exit(failures ? 1 : 0)
