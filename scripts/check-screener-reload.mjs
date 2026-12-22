// 三組篩選重新整理前後，顯示欄位不能跑掉（2026-11-05，使用者：「screener 顯示欄位重新整理以後會跑掉」）：改欄位 → 記下兩個下拉、表頭順序 →
// 重新整理 → 要一模一樣。原本 21 條流程有多條不一樣：換欄位組合時表格的順序跟存的不同（SharedMetricTable）、普通股訪客的總覽有被藏起來的舊指標、
// 未儲存的那組變成「請選擇」、沒有條件的已存篩選跳回「全部」、套用官方欄位組合時舊指標要到下次開頁才換、沒有欄位可顯示的組合（空白或全被上游拿掉）變「請選擇」，
// ETF、特別股只剩代號與名稱、帳號有了第一組之後其他篩選停在「請選擇」、別的篩選用的組合被刪掉之後表格還是舊的欄位、特別股的排序沒有存、普通股晚到的舊結果蓋掉新的、
// 離開普通股再回來之後一次編輯查兩次（晚到的失敗清掉表格、檔數還是上一次的）。
// 登入的流程用測試帳號，但篩選與欄位組合全是這支腳本假的（記得住狀態，存了下次讀得到）：帳號裡什麼都不會變，其他寫入一律擋下。訪客的流程是真的查。
// Run: 本機 dev（:3000）開著，node --env-file=.env scripts/check-screener-reload.mjs [流程名稱的一部分]（要 A11Y_TEST_EMAIL／PASSWORD；BASE 可換 DEV）
import { chromium } from 'playwright'
import { signedInState } from './sign-in.mjs'

const base = process.env.BASE ?? 'http://localhost:3000'
const only = process.argv[2]
const browser = await chromium.launch()

const preset = (id, name, filters) => ({ id, name, sectorCodes: [], excludeSectorCodes: [], heldPortfolioIds: [], excludeHeldPortfolioIds: [], sortField: null, order: null, lastColumnPresetId: null, filters })
const range = (field, min) => ({ field, min, max: null, exclude: false })
const set = (id, isDefault, fields) => ({ id, name: `組合${id}`, isDefault, columns: fields.map(field => ({ field })) })
const UNIVERSES = {
  common: { path: '/screener/common', guestPath: '/screener/common?f=livePbRatio.EOD:~1&f=piotroskiFScore.Q:7~&f=market.EOD:sii,otc', first: '高 ROE', second: '低負債', guestColumn: '負債比率', column: '毛利率', presets: () => [preset('p1', '高 ROE', [range('roe.TTM', 15)]), preset('p2', '低負債', [range('debtRatio.Q', 1)])], sets: () => [set('A', true, ['roe.TTM', 'debtRatio.Q']), set('B', false, ['netIncomeGrowthRate.TTM', 'roe.TTM', 'debtRatio.Q']), set('C', false, ['roe.TTM', 'oldGone.TTM', 'debtRatio.Q']), set('D', false, ['oldGone.TTM', 'oldGoneToo.Q']), set('E', false, [])] },
  etf: { path: '/screener/etf', guestPath: '/screener/etf', first: '大型', second: '人多', guestColumn: '受益人數', column: '受益人數', presets: () => [preset('p1', '大型', [range('aum', 100)]), preset('p2', '人多', [range('holders', 1)])], sets: () => [set('A', false, ['aum', 'holders']), set('B', false, ['return1y', 'aum', 'return3y']), set('C', false, ['aum', 'oldGone', 'holders']), set('D', false, ['oldGone', 'oldGoneToo'])] },
  preferred: { path: '/screener/preferred', guestPath: '/screener/preferred', first: '高殖利率', second: '低溢價', guestColumn: '發行價', column: '最差殖利率', presets: () => [preset('p1', '高殖利率', [range('currentYieldPct', 1)]), preset('p2', '低溢價', [range('premiumRatePct', -100)])], sets: () => [set('A', false, ['issuePrice', 'ytwPct']), set('B', false, ['currentYieldPct', 'issuePrice', 'premiumRatePct']), set('C', false, ['issuePrice', 'oldGone', 'ytwPct']), set('D', false, ['oldGone', 'oldGoneToo'])] }
}

// 官方範本固定帶一支被藏起來的舊指標：業務中台的範本改好之後這條照樣驗得到，隱藏清單歸網站管，範本隨時可能又過期
const TEMPLATE = { key: 'dividendIncome', name: '存股與股利', description: '殖利率與 ROE', fields: ['dividendYield.EOD', 'roe.TTM'] }

// 刪掉一組欄位組合：畫面上刪的（DELETE），或在別的分頁、裝置刪的（流程裡直接呼叫，這一頁不知道）。同外鍵 ON DELETE SET NULL
const deleteSet = (saved, id) => {
  saved.sets = saved.sets.filter(item => item.id !== id)
  for (const item of saved.presets) if (item.lastColumnPresetId === id) item.lastColumnPresetId = null
}

// 假的業務中台：存的東西下次讀得到，/run 回那組欄位組合的順序並記住上次用的（同 run_preset.rs）。查詢是真的
const mock = async (ctx, saved) => {
  await ctx.route('**/*', async (route) => {
    const req = route.request(); const url = new URL(req.url()); const p = url.pathname; const m = req.method()
    if (saved) {
      if (p === '/api/core/screener/presets' && m === 'GET') return route.fulfill({ json: { presets: saved.presets } })
      if (p === '/api/core/screener/column-presets' && m === 'GET') return route.fulfill({ json: { columnPresets: saved.sets } })
      if (p === '/api/cached/screener/column-preset-templates') return route.fulfill({ json: { templates: [TEMPLATE] } })
      if (p === `/api/core/screener/column-preset-templates/${TEMPLATE.key}/apply`) {
        const created = { ...set('T', false, TEMPLATE.fields), name: TEMPLATE.name }
        saved.sets.push(created)
        return route.fulfill({ json: { preset: created } })
      }
      const run = p.match(/^\/api\/core\/screener\/presets\/([^/]+)\/run$/)
      if (run) {
        const target = saved.presets.find(item => item.id === run[1])
        if (!target) return route.fulfill({ status: 404, json: { code: 'screener_preset_not_found', detail: `Screener preset ${run[1]} not found` } })
        const asked = url.searchParams.get('columnPresetId')
        if (asked && !saved.sets.some(item => item.id === asked)) return route.fulfill({ status: 404, json: { code: 'column_preset_not_found', detail: `Column preset ${asked} not found` } })
        if (asked) target.lastColumnPresetId = asked
        const columnSet = saved.sets.find(item => item.id === (asked || target.lastColumnPresetId)) ?? saved.sets.find(item => item.isDefault)
        // 同 resolve_screener_columns（業務中台 448b511）：型錄沒有的欄位略過，一欄都不剩（或這個帳號一組都沒有）就退回官方總覽，columnPresetId 是 null
        const known = (columnSet?.columns ?? []).map(({ field }) => field).filter(field => !field.startsWith('oldGone'))
        const columns = known.length ? known : ['liveMarketCap.EOD', 'roe.TTM']
        // 代號跟著條件數變，舊結果蓋掉新的看得出來
        const symbol = String(2330 + target.filters.length)
        if (saved.failRun === target.filters.length) return route.fulfill({ status: 504, json: { type: 'about:blank', title: 'Gateway Timeout', status: 504, detail: 'The analysis service timed out' } })
        if (saved.slowRun === target.filters.length) await new Promise(resolve => setTimeout(resolve, 3000))
        return route.fulfill({ json: { screener: { count: 1, page: 1, pageSize: 20, totalPages: 1, columns: columns.map(field => ({ field, metricName: field, fieldName: '', unit: '' })), results: [{ symbol, name: '台積電', values: {} }] }, columnPresetId: known.length ? columnSet.id : null, preset: target } })
      }
      if (p === '/api/core/screener/presets' && m === 'POST') {
        const created = { ...preset(`p${saved.presets.length + 1}`, '預設名稱', []), ...req.postDataJSON() }
        saved.presets.push(created)
        return route.fulfill({ json: { preset: created } })
      }
      if (p === '/api/core/screener/column-presets' && m === 'POST') {
        const created = { ...set(`N${saved.sets.length + 1}`, false, []), ...req.postDataJSON() }
        saved.sets.push(created)
        return route.fulfill({ json: { columnPreset: created } })
      }
      const one = p.match(/^\/api\/core\/screener\/presets\/([^/]+)$/)
      if (one && m === 'PATCH') {
        const target = saved.presets.find(item => item.id === one[1])
        if (!target) return route.fulfill({ status: 404, json: { code: 'screener_preset_not_found', detail: `Screener preset ${one[1]} not found` } })
        const patch = req.postDataJSON()
        // 帶了不在帳號裡的欄位組合，整個 PATCH 回 404（業務中台 2026-12-15 指出）
        if (patch.lastColumnPresetId && !saved.sets.some(item => item.id === patch.lastColumnPresetId)) return route.fulfill({ status: 404, json: { code: 'column_preset_not_found', detail: `Column preset ${patch.lastColumnPresetId} not found` } })
        Object.assign(target, patch)
        return route.fulfill({ json: { preset: target } })
      }
      const column = p.match(/^\/api\/core\/screener\/column-presets\/([^/]+)$/)
      if (column && m === 'PATCH') {
        const target = saved.sets.find(item => item.id === column[1])
        Object.assign(target, req.postDataJSON())
        return route.fulfill({ json: { columnPreset: target } })
      }
      if (column && m === 'DELETE') {
        deleteSet(saved, column[1])
        return route.fulfill({ status: 204 })
      }
    }
    if (m === 'GET' || /identitytoolkit|securetoken/.test(url.host + p)) return route.continue()
    if (['/api/core/etf-screener', '/api/core/screener', '/api/core/screener/values'].includes(p) && m === 'POST') return route.continue()
    return route.abort()
  })
}

const snapshot = page => page.evaluate(() => ({
  menus: [...document.querySelectorAll('.screener-preset-select__select')].map(el => el.innerText.trim().replace(/\s+/g, ' ')),
  heads: [...document.querySelectorAll('.smt-table-view .el-table__header th .screener-result-table__column-label')].map(el => el.textContent.trim()),
  sort: [...document.querySelectorAll('.smt-table-view .screener-result-table__head')].map(el => el.textContent.trim()).filter(text => text.includes('排序')),
  first: document.querySelector('.smt-table-view .el-table__body tbody tr td')?.textContent.trim()
}))
const settled = async (page) => {
  await page.locator('.screener-result-table .el-table__body tbody tr').first().waitFor({ timeout: 60000 }).catch(() => {})
  await page.waitForTimeout(1800)
}
const choose = async (page, index, name) => {
  await page.locator('.screener-preset-select__select').nth(index).click()
  await page.locator('.el-select-dropdown__item:visible', { hasText: name }).first().click()
  await page.waitForTimeout(1800)
}
const removeLastColumn = async (page) => {
  await page.locator('.smt-table-view .screener-result-table__head').last().click()
  await page.locator('.column-menu:visible').getByRole('menuitem', { name: /移除這一欄/ }).click()
  await page.waitForTimeout(1500)
}
const sortLastColumn = async (page) => {
  await page.locator('.smt-table-view .screener-result-table__head').last().click()
  await page.locator('.column-menu:visible').getByRole('menuitem', { name: /由大到小/ }).click()
  await page.waitForTimeout(1800)
}
async function addColumn(page, name) {
  const dialog = page.getByRole('dialog', { name: /^(欄位設定|新增欄位)$/ })
  await page.getByRole('button', { name: '欄位設定' }).click()
  await dialog.getByRole('button', { name: '＋ 新增欄位' }).click()
  await dialog.getByRole('textbox', { name: '搜尋指標名稱' }).fill(name)
  await dialog.locator('.indicator-dialog__item').first().click()
  await dialog.getByRole('button', { name: '儲存' }).click()
  await page.waitForTimeout(2500)
}
const applyColumnTemplate = async (page) => {
  await page.getByRole('button', { name: '新增欄位組合' }).click()
  // 一格一個官方範本（2026-11-09 起同新增篩選的格子，沒有「官方精選欄位組合」那一步）
  await page.getByRole('dialog', { name: '新增欄位組合' }).getByRole('button', { name: new RegExp(TEMPLATE.name) }).click()
  await page.waitForTimeout(2500)
}
const deleteColumnSet = async (page, name) => {
  const dialog = page.getByRole('dialog', { name: '管理顯示欄位' })
  await page.getByRole('button', { name: '管理顯示欄位' }).click()
  // 工具列在選到那一組的正下方（2026-12-22 管理彈窗改版）：先點那一組的名稱框
  await dialog.getByLabel(`「${name}」的名稱`).click()
  await dialog.getByRole('button', { name: `刪除「${name}」` }).click()
  await dialog.getByRole('button', { name: '儲存' }).click()
  await page.waitForTimeout(2500)
}

// 「存成我的篩選」「存成我的欄位組合」：按鈕 → 取名 → 儲存
const saveAs = async (page, button, name) => {
  await page.getByRole('button', { name: button, exact: true }).click()
  const prompt = page.getByRole('dialog', { name: button })
  await prompt.getByRole('textbox').fill(name)
  await prompt.getByRole('button', { name: '儲存' }).click()
  await page.waitForTimeout(2500)
}

const storageState = await signedInState(browser, base, context => mock(context, null))

const flowsOf = (key) => {
  const u = UNIVERSES[key]
  // 普通股登入後第一組就是目前這組；ETF、特別股要先從內建的「全部」切過去
  const onFirst = page => (key === 'common' ? undefined : choose(page, 0, u.first))
  const flows = [
    // 不屬於哪一組欄位組合的欄位，選單照實寫「未儲存」（2026-12-15：普通股原本寫著「總覽」，登入的人是空的「請選擇」）
    { name: '訪客 加一欄', guest: true, path: u.guestPath, act: page => addColumn(page, u.guestColumn), menu: key === 'common' ? '自訂欄位（未儲存）' : '基本欄位（未儲存）' },
    { name: '選組合B', act: async (page) => { await onFirst(page); await choose(page, 1, '組合B') } },
    { name: '組合B 移除一欄', act: async (page) => { await onFirst(page); await choose(page, 1, '組合B'); await removeLastColumn(page) } },
    { name: '組合B 加一欄', act: async (page) => { await onFirst(page); await choose(page, 1, '組合B'); await addColumn(page, u.column) } },
    { name: '組合B 排序', sorted: true, act: async (page) => { await onFirst(page); await choose(page, 1, '組合B'); await sortLastColumn(page) } },
    { name: '排序之後切到第二組', act: async (page) => { await onFirst(page); await choose(page, 1, '組合B'); await sortLastColumn(page); await choose(page, 0, u.second) } },
    { name: '切到第二組', act: page => choose(page, 0, u.second) },
    { name: '失效 少一欄的組合', act: async (page) => { await onFirst(page); await choose(page, 1, '組合C') } },
    { name: '失效 整組都沒了的組合', act: async (page) => { await onFirst(page); await choose(page, 1, '組合D') } },
    { name: '失效 整組都沒了的組合 排序', sorted: true, act: async (page) => { await onFirst(page); await choose(page, 1, '組合D'); await sortLastColumn(page) } }
  ]
  // 網址只帶條件與排序、沒帶欄位（手打或截斷的連結）：排序照樣套上。原本只比網址帶的欄位，2026-12-10 前這種連結的排序會被丟掉
  const shared = '/screener/common?f=roe.TTM:20~&c=eps.TTM,roe.TTM'
  if (key === 'common') return [...flows,
    { name: '網址帶的欄位', path: shared, act: () => {}, menu: '自訂欄位（未儲存）' },
    { name: '網址帶的欄位 換成組合B 再選回來', path: shared, act: async (page) => { await choose(page, 1, '組合B'); await choose(page, 1, '自訂欄位') }, menu: '自訂欄位（未儲存）' },
    { name: '網址帶的欄位 存成我的欄位組合', path: shared, act: page => saveAs(page, '存成我的欄位組合', '分享的欄位'), menu: '分享的欄位' },
    // 存下來的篩選只記得欄位組合：畫面跟著換成它用的那一組，不會選單寫 A、表格是網址的欄位（再動一欄就把 A 蓋掉）
    { name: '網址帶的欄位 存成我的篩選', path: shared, act: page => saveAs(page, '存成我的篩選', '我的 ROE'), menu: '組合A' },
    { name: '未儲存的那組 選組合B 存成我的篩選', path: '/screener/common?f=roe.TTM:20~', act: async (page) => { await choose(page, 1, '組合B'); await saveAs(page, '存成我的篩選', '我的 ROE') }, menu: '組合B', compare: ({ menus, heads }) => [menus, heads] },
    // 欄位組合或篩選在別的分頁、裝置被刪掉：存成我的篩選照樣有名稱；用著的那一組換旁邊的、選單挑到的就拿掉；篩選本身沒了就留成未儲存的。
    // 不是每次都查不出結果、要重新整理才好
    { name: '別處刪了欄位組合 存成我的篩選', path: '/screener/common?f=roe.TTM:20~', act: async (page, saved) => { await choose(page, 1, '組合B'); deleteSet(saved, 'B'); await saveAs(page, '存成我的篩選', '我的 ROE') }, screen: '我的 ROE', compare: ({ menus }) => menus[0] },
    { name: '別處刪了欄位組合 改條件', presets: () => [preset('p1', '高 ROE', [range('roe.TTM', 15), range('debtRatio.Q', 1)])], act: async (page, saved) => { await choose(page, 1, '組合B'); deleteSet(saved, 'B'); await page.locator('.condition-pill__remove').first().click(); await page.waitForTimeout(2500) }, menu: '組合C' },
    { name: '別處刪了欄位組合 從選單挑它', act: async (page, saved) => { deleteSet(saved, 'B'); await choose(page, 1, '組合B'); await page.locator('.screener-preset-select__select').nth(1).click(); if (await page.locator('.el-select-dropdown__item:visible', { hasText: '組合B' }).count()) throw new Error('選單還列著已經刪掉的組合B'); await page.keyboard.press('Escape') }, menu: '組合A' },
    { name: '別處刪了這組篩選 改條件', presets: () => [preset('p1', '高 ROE', [range('roe.TTM', 15), range('debtRatio.Q', 1)]), preset('p2', '低負債', [range('debtRatio.Q', 2)])], act: async (page, saved) => { saved.presets = saved.presets.filter(item => item.id !== 'p1'); await page.locator('.condition-pill__remove').first().click(); await page.waitForTimeout(2500) }, screen: '高 ROE（未儲存）', menu: '組合A', compare: ({ menus, heads, first }) => [menus[1], heads, first] },
    { name: '別處刪了這組篩選 換欄位組合', presets: () => [preset('p1', '高 ROE', [range('roe.TTM', 15)]), preset('p2', '低負債', [range('debtRatio.Q', 2)])], act: async (page, saved) => { saved.presets = saved.presets.filter(item => item.id !== 'p1'); await choose(page, 1, '組合B') }, screen: '高 ROE（未儲存）', menu: '組合B', compare: ({ menus, heads, first }) => [menus[1], heads, first] },
    // 產業頁的連結：目前這組已存，複製成未儲存的，欄位照它用的那一組
    { name: '已存的那組用組合B 從類股連結進來', path: '/screener/common?sector=24', presets: () => [{ ...preset('p1', '高 ROE', [range('roe.TTM', 15)]), lastColumnPresetId: 'B' }], act: () => {}, menu: '組合B', compare: ({ menus, heads, first }) => [menus[1], heads, first] },
    { name: '訪客 網址只有條件與排序', guest: true, sorted: true, path: '/screener/common?f=roe.TTM:30~&sort=roe.TTM:desc', act: async () => {} }, { name: '未儲存的那組 選組合B', path: '/screener/common?f=roe.TTM:20~', act: page => choose(page, 1, '組合B') }, { name: '套用官方欄位組合', act: applyColumnTemplate }, { name: '空白的組合', act: page => choose(page, 1, '組合E') }, { name: '沒有欄位組合的帳號', sets: () => [], act: () => {} }, { name: '沒有欄位組合 點選單裡的總覽', sets: () => [], act: page => choose(page, 1, '總覽') }, { name: '沒有欄位組合 套用官方欄位組合', sets: () => [], act: applyColumnTemplate }, { name: '沒有欄位組合 有了第一組再切到別組', sets: () => [], act: async (page) => { await applyColumnTemplate(page); await choose(page, 0, u.second) } }, { name: '慢的舊查詢不蓋掉新的', slowRun: 2, presets: () => [preset('p1', '高 ROE', [range('roe.TTM', 15), range('debtRatio.Q', 1), range('eps.TTM', 1)]), preset('p2', '低負債', [range('debtRatio.Q', 1)])], act: async (page) => { await page.locator('.condition-pill__remove').first().click(); await page.waitForTimeout(900); await page.locator('.condition-pill__remove').first().click(); await page.waitForTimeout(4000) } }, { name: '別組用的組合被刪掉', act: async (page) => { await choose(page, 0, u.second); await choose(page, 1, '組合B'); await choose(page, 0, u.first); await deleteColumnSet(page, '組合B'); await choose(page, 0, u.second) } }]
  return [
    ...flows,
    { name: '內建那組 選組合B', act: page => choose(page, 1, '組合B') },
    { name: '已存的那組拿掉全部條件', act: async (page) => { await onFirst(page); await choose(page, 1, '組合B'); await page.locator('.condition-pill__remove').first().click(); await page.waitForTimeout(2500) } }
  ]
}

let failures = 0
for (const key of Object.keys(UNIVERSES)) {
  console.log(`\n== ${key}`)
  for (const flow of flowsOf(key).filter(item => !only || item.name.includes(only))) {
    const u = UNIVERSES[key]
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...(flow.guest ? {} : { storageState }) })
    const saved = flow.guest ? null : { presets: (flow.presets ?? u.presets)(), sets: (flow.sets ?? u.sets)(), slowRun: flow.slowRun }
    await mock(ctx, saved)
    const page = await ctx.newPage()
    await page.goto(`${base}${flow.path ?? u.path}`, { waitUntil: 'networkidle', timeout: 180000 })
    await settled(page)
    await flow.act(page, saved)
    await settled(page)
    const before = await snapshot(page)
    await page.reload({ waitUntil: 'networkidle', timeout: 180000 })
    await settled(page)
    const after = await snapshot(page)
    // 表頭只有代號、名稱（兩欄）也算沒畫對：有資料的欄位一欄都沒有
    // 選單寫的那一組，跟表格畫的是同一組（兩欄是代號與名稱）；整組都被上游拿掉的退回總覽，不比
    const chosen = saved?.sets.find(item => item.name === before.menus[1])?.columns.filter(({ field }) => !field.startsWith('oldGone')).length
    // compare：只比哪幾樣。從別頁帶進來的那一組重新整理之後只剩網址，名稱本來就會換；剛存好的那組，前是真的查詢、後是假的 /run，列不一樣
    const comparable = shot => JSON.stringify(flow.compare ? flow.compare(shot) : shot)
    const same = comparable(before) === comparable(after) && (!flow.menu || before.menus[1] === flow.menu) && (!flow.screen || before.menus[0] === flow.screen) && (!chosen || chosen === before.heads.length - 2) && before.heads.length > 2 && (!flow.sorted || before.sort.length > 0) && !after.heads.some(head => head.startsWith('oldGone')) && !after.menus.includes('請選擇')
    if (!same) failures++
    console.log(`  ${same ? 'PASS' : 'FAIL'}  ${flow.name}${same ? '' : `\n        前 ${JSON.stringify(before)}\n        後 ${JSON.stringify(after)}`}`)
    await ctx.close()
  }
}

// 離開再回來，一次編輯只查一次；查失敗不留上一次的檔數（2026-11-07：開頁時登記的自動查詢活過了那一頁，回來後一次編輯查兩次，
// 晚到的舊失敗把新結果清掉，畫面寫「符合上述條件 48 檔」，表格卻是空的）
if (!only || '離開再回來'.includes(only)) {
  console.log('\n== common 離開再回來')
  const saved = { presets: [preset('p1', '高 ROE', [range('roe.TTM', 15), range('debtRatio.Q', 1), range('eps.TTM', 1)])], sets: UNIVERSES.common.sets() }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await mock(ctx, saved)
  let runs = 0
  ctx.on('request', (req) => { if (/\/screener\/presets\/[^/]+\/run$/.test(new URL(req.url()).pathname)) runs++ })
  const page = await ctx.newPage()
  await page.goto(`${base}/screener/common`, { waitUntil: 'networkidle', timeout: 180000 })
  await settled(page)
  for (const path of ['/calendar', '/screener/common']) {
    await page.evaluate(target => window.useNuxtApp().$router.push(target), path)
    await page.waitForTimeout(2500)
  }
  await settled(page)
  runs = 0
  await page.locator('.condition-pill__remove').first().click()
  await page.waitForTimeout(3000)
  // 檔數要讀得到：讀不到的話，下面「沒有檔數」那條就白過了
  const counted = (await page.locator('.screener-shell__count').textContent()).trim()
  const once = runs === 1 && counted.includes('檔')
  if (!once) failures++
  console.log(`  ${once ? 'PASS' : 'FAIL'}  改一個條件只查一次（${runs} 次，畫面「${counted}」）`)
  saved.failRun = 1
  await page.locator('.condition-pill__remove').first().click()
  await page.waitForTimeout(3000)
  const shown = await page.evaluate(() => ({ count: document.querySelector('.screener-shell__count')?.textContent.trim() ?? '', rows: document.querySelectorAll('.smt-table-view .el-table__body tbody tr.el-table__row').length }))
  const cleared = shown.rows === 0 && !shown.count.includes('檔')
  if (!cleared) failures++
  console.log(`  ${cleared ? 'PASS' : 'FAIL'}  查詢失敗不留上一次的檔數（「${shown.count}」，表格 ${shown.rows} 列）`)
  await ctx.close()
}

await browser.close()
console.log(failures ? `FAIL: screener reload（${failures}）` : 'PASS: screener reload')
process.exit(failures ? 1 : 0)
