// 「我的篩選」的管理彈窗（ScreenerPresetManageDialog，2026-10-22 使用者選 B 彈窗、「如果用彈窗 改名 就 不用倒數了」）。
// 登入測試帳號，但篩選組合的讀寫全是這支腳本假的：帳號裡什麼都不會變；其他寫入一律擋下。驗：
//   - 彈窗列出全部；名稱直接在列上改；上移、下移、複製、刪除只有一排、在選到那一組的正下方（打開時選在第一組，焦點在它第一顆能按的鈕）；上移之後焦點留在上移
//   - 選下面那一組時它往上移、工具列落在指標底下：點兩下名稱不會按到上移、刪除，按下面那一組的「復原」有反應；清單要捲時，選到的那一組連工具列都看得到
//   - 刪除留在原位寫「儲存後刪除」、可以復原、沒有倒數（11 秒後還在、沒送 DELETE）
//   - Tab 不會跑出彈窗；axe 0
//   - 取消什麼都不送；再打開是原本的清單
//   - 複製：副本是草稿列（排在原本那一組下面、名稱可改、刪除直接拿掉），儲存時用原本那一組的條件建立、改名、排在它後面
//   - 儲存照「改名 → 刪除 → 排序」一項做完才送下一項（假的排序跟 業務中台 一樣要全部已存的 id，刪除還沒做完就排會 400）
//   - 名稱框按 Enter 就是儲存（2026-10-24，使用者：「管理我的篩選 連續按下enter 要視同儲存」）
//   - 訪客那一組（未儲存）在彈窗裡只寫一句、不能改
// Run: 本機 dev（:3000）開著，node --env-file=.env scripts/check-screener-manage.mjs（要 A11Y_TEST_EMAIL／PASSWORD；DIR＝截圖目錄，可省略）
import AxeBuilder from '@axe-core/playwright'
import { chromium } from 'playwright'
import { signedInState } from './sign-in.mjs'

const base = process.env.BASE ?? 'http://localhost:3000'
const browser = await chromium.launch()
let failures = 0
const check = (cond, label, detail = '') => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? `（${detail}）` : ''}`); if (!cond) failures++ }

const START = [
  // 殖利率用留下來的那一支（replaced-metrics.ts）：用被藏起來的舊指標，篩選一打開就會換掉並存回，「取消什麼都不送」就不成立
  { id: 'p-a', name: '高股息', filters: [{ field: 'liveCashDividendYield.EOD', min: 5, max: null, exclude: false }] },
  { id: 'p-b', name: '低本益比', filters: [{ field: 'exchangePeRatio.EOD', min: null, max: 12, exclude: false }] },
  { id: 'p-c', name: '成長', filters: [{ field: 'revenueGrowthRate.TTM', min: 20, max: null, exclude: false }] }
]
let presets = structuredClone(START)
// 顯示欄位的管理（複製）也用假的欄位組合
let columnPresets = [
  { id: 'c-a', name: '總覽', isDefault: true, columns: [{ field: 'roe.TTM' }] },
  { id: 'c-b', name: '存股', isDefault: false, columns: [{ field: 'liveCashDividendYield.EOD' }, { field: 'roe.TTM' }] }
]
const calls = []
const mock = async (ctx) => {
  await ctx.route('**/*', async (route) => {
    const req = route.request(); const url = new URL(req.url()); const p = url.pathname; const m = req.method()
    if (p === '/api/core/screener/presets' && m === 'GET') return route.fulfill({ json: { presets } })
    if (p === '/api/core/screener/column-presets' && m === 'GET') return route.fulfill({ json: { columnPresets } })
    if (p === '/api/core/screener/column-presets' && m === 'POST') {
      const body = JSON.parse(req.postData())
      calls.push(`POST COLUMNS ${body.name} ${body.columns.map(column => column.field).join(',')}`)
      columnPresets = [...columnPresets, { id: 'c-new', name: body.name, isDefault: false, columns: body.columns }]
      return route.fulfill({ status: 201, json: { columnPreset: columnPresets.at(-1) } })
    }
    if (p === '/api/core/screener/column-presets/reorder' && m === 'POST') {
      const { ids } = JSON.parse(req.postData()); calls.push(`REORDER COLUMNS ${ids.join(',')}`)
      columnPresets = ids.map(id => columnPresets.find(item => item.id === id))
      return route.fulfill({ status: 204, body: '' })
    }
    if (p === '/api/core/screener/presets' && m === 'POST') {
      const body = JSON.parse(req.postData()); const id = `p-new-${presets.length}`
      calls.push(`POST ${body.filters.map(filter => filter.field).join(',')}`)
      presets = [...presets, { id, name: '未命名', filters: body.filters }]
      return route.fulfill({ status: 201, json: { preset: presets.at(-1) } })
    }
    const run = p.match(/^\/api\/core\/screener\/presets\/([^/]+)\/run$/)
    if (run && m === 'GET') {
      const preset = presets.find(item => item.id === run[1])
      // 跟業務中台一樣回這次套用的欄位組合（帶了 columnPresetId 就是它）：普通股用它對齊目前選的欄位組合
      return route.fulfill({ json: { preset, screener: { count: 1, columns: [], entries: [], page: 1, pageSize: 20, totalPages: 1 }, columnPresetId: url.searchParams.get('columnPresetId') } })
    }
    const one = p.match(/^\/api\/core\/screener\/presets\/([^/]+)$/)
    if (one && m === 'PATCH') {
      const body = JSON.parse(req.postData()); calls.push(`PATCH ${one[1]} ${body.name}`)
      presets = presets.map(item => (item.id === one[1] ? { ...item, ...body } : item))
      return route.fulfill({ json: { preset: presets.find(item => item.id === one[1]) } })
    }
    if (one && m === 'DELETE') {
      calls.push(`DELETE ${one[1]}`)
      await new Promise(resolve => setTimeout(resolve, 600))
      presets = presets.filter(item => item.id !== one[1])
      return route.fulfill({ status: 204, body: '' })
    }
    if (p === '/api/core/screener/presets/reorder' && m === 'POST') {
      const { ids } = JSON.parse(req.postData()); calls.push(`REORDER ${ids.join(',')}`)
      const all = ids.length === presets.length && presets.every(item => ids.includes(item.id))
      if (!all) return route.fulfill({ status: 400, contentType: 'application/problem+json', body: JSON.stringify({ status: 400, title: 'ids must be every preset' }) })
      presets = ids.map(id => presets.find(item => item.id === id))
      return route.fulfill({ status: 204, body: '' })
    }
    if (m === 'GET' || /identitytoolkit|securetoken/.test(url.host + p)) return route.continue()
    if (p === '/api/core/screener' && m === 'POST') return route.continue()
    calls.push(`BLOCKED ${m} ${p}`)
    return route.abort()
  })
}

const storageState = await signedInState(browser, base, mock)

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
await mock(ctx)
const page = await ctx.newPage()
const pageErrors = []
page.on('pageerror', error => pageErrors.push(error.message))
await page.goto(`${base}/screener/common`, { waitUntil: 'networkidle', timeout: 180000 })
await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
const manage = page.getByRole('button', { name: '管理我的篩選' })
await manage.waitFor({ timeout: 60000 })
const dialog = page.getByRole('dialog', { name: '管理我的篩選' })
const names = () => dialog.locator('li').evaluateAll(rows => rows.map(row => row.querySelector('input')?.value ?? row.textContent.trim()))
// 工具列在選到那一組的正下方（2026-12-22，設計待選頁 #preset-below 的甲）：先點那一組的名稱框再按
const pick = name => dialog.getByLabel(`「${name}」的名稱`).click()
const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName)
const options = async () => {
  await page.locator('.screener-preset-select__select').first().click()
  await page.locator('.el-select-dropdown__item:visible').first().waitFor()
  const texts = await page.locator('.el-select-dropdown__item:visible').allTextContents()
  await page.keyboard.press('Escape')
  return texts.map(text => text.trim())
}

console.log('登入（假的篩選組合）')
await manage.click()
await dialog.waitFor()
check((await names()).join('、') === '高股息、低本益比、成長', '彈窗列出全部', (await names()).join('、'))
const tools = await dialog.locator('li').evaluateAll(rows => rows.map(row => row.querySelectorAll('button').length).join('、'))
check(await dialog.locator('li.is-selected input').inputValue() === '高股息' && tools === '4、0、0', '打開時選在第一組、上移下移複製刪除只在它底下', tools)
await page.waitForFunction(() => document.activeElement?.tagName === 'BUTTON', null, { timeout: 3000 }).catch(() => {})
check(await focused() === '把「高股息」下移', '打開時焦點在第一組第一顆能按的鈕', await focused())
for (const side of ['左', '右']) {
  await pick('高股息')
  await page.waitForTimeout(400)
  const box = await dialog.getByLabel('「成長」的名稱').boundingBox()
  const at = [side === '左' ? box.x + 30 : box.x + box.width - 40, box.y + box.height / 2]
  await page.mouse.click(...at)
  await page.waitForTimeout(120)
  await page.mouse.click(...at, { clickCount: 2 })
  await page.waitForTimeout(400)
  check((await names()).join('、') === '高股息、低本益比、成長' && await focused() === 'INPUT', `點兩下名稱${side}邊：只選到那一組、焦點在名稱框`, `${(await names()).join('、')}；${await focused()}`)
}
await dialog.getByLabel('「低本益比」的名稱').fill('低 PE')
await pick('成長')
await dialog.getByRole('button', { name: '把「成長」上移' }).click()
check((await names()).join('、') === '高股息、成長、低 PE', '上移之後順序變了', (await names()).join('、'))
check(await focused() === '把「成長」上移', '上移之後焦點還在那一列', await focused())
await pick('高股息')
await dialog.getByRole('button', { name: '刪除「高股息」' }).click()
check((await dialog.locator('li').first().textContent()).trim().startsWith('高股息儲存後刪除') && await dialog.locator('li').first().locator('s').count() === 1, '刪除的那一列留在原位、畫刪除線')
check(await focused() === '復原「高股息」', '焦點移到「復原」', await focused())
await page.waitForTimeout(11000)
check((await dialog.locator('li').first().textContent()).includes('儲存後刪除') && !calls.some(call => call.startsWith('DELETE')), '沒有倒數：11 秒後還在、沒送刪除')
check(!/\d/.test(await dialog.locator('li').first().textContent()), '「復原」旁邊沒有秒數')
if (process.env.DIR) await page.screenshot({ path: `${process.env.DIR}/screener-manage.png` })
await dialog.getByRole('button', { name: '復原「高股息」' }).click()
check((await names())[0] === '高股息' && await focused() === '刪除「高股息」', '復原之後那一列回來、焦點在它的「刪除」', await focused())
await pick('低本益比')
await dialog.getByRole('button', { name: '刪除「低 PE」' }).click()
await pick('高股息')
await dialog.getByRole('button', { name: '復原「低本益比」' }).click()
check((await names()).join('、') === '高股息、成長、低 PE' && await focused() === '刪除「低 PE」', '工具列在上面那一組時，按下面的「復原」有反應', `${(await names()).join('、')}；${await focused()}`)
const where = []
for (let i = 0; i < 20; i++) {
  await page.keyboard.press('Tab')
  where.push(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')))
}
check(where.every(Boolean), 'Tab 20 次都在彈窗裡', `${where.filter(Boolean).length}/20`)
const violations = (await new AxeBuilder({ page }).include('.el-dialog').analyze()).violations.map(v => `${v.id}(${v.nodes.length})`)
check(!violations.length, '彈窗 axe 0', violations.join(',') || '0')

await dialog.getByRole('button', { name: '取消' }).click()
await dialog.waitFor({ state: 'hidden' })
check(!calls.length, '取消什麼都不送', calls.join(' | '))
check(await focused() === '管理我的篩選', '關掉後焦點回到「管理」', await focused())
await manage.click()
await dialog.waitFor()
check((await names()).join('、') === '高股息、低本益比、成長', '再打開是原本的清單', (await names()).join('、'))

await dialog.getByLabel('「低本益比」的名稱').fill('低 PE')
await pick('成長')
await dialog.getByRole('button', { name: '把「成長」上移' }).click()
await pick('高股息')
await dialog.getByRole('button', { name: '刪除「高股息」' }).click()
await dialog.getByLabel('「成長」的名稱').fill('')
await dialog.getByRole('button', { name: '儲存' }).click()
check(await dialog.isVisible() && await focused() === 'INPUT' && (await dialog.textContent()).includes('名稱要 1 到 20 個字'), '空名稱擋下、焦點在那一格')
// 這次用名稱框的 Enter 存（上面那次點「儲存」）
await dialog.getByLabel('「成長」的名稱').fill('成長')
await dialog.getByLabel('「成長」的名稱').press('Enter')
await dialog.waitFor({ state: 'hidden' })
for (const start = Date.now(); Date.now() - start < 15000 && !calls.some(call => call.startsWith('REORDER')); await page.waitForTimeout(200));
await page.waitForTimeout(800)
check(calls.join(' | ') === 'PATCH p-b 低 PE | DELETE p-a | REORDER p-c,p-b', '儲存照改名 → 刪除 → 排序送出', calls.join(' | '))
check(!(await page.locator('.el-message').allTextContents()).some(text => /失敗/.test(text)), '沒有失敗提示')
const after = await options()
check(after.join('、') === '成長、低 PE', '選單是新的名稱與順序', after.join('、'))

// 複製（2026-11-02，使用者：「管理我的篩選 彈跳視窗 要多一個 複製 按鈕」）：副本是草稿列，按「儲存」才建立，排在原本那一組後面
calls.length = 0
await manage.click()
await dialog.waitFor()
await pick('成長')
await dialog.getByRole('button', { name: '複製「成長」' }).click()
check((await names()).join('、') === '成長、成長 的副本、低 PE', '副本排在原本那一組下面', (await names()).join('、'))
check(await page.evaluate(() => document.activeElement?.tagName) === 'INPUT' && (await dialog.textContent()).includes('儲存後建立'), '焦點在副本的名稱框、寫著儲存後建立')
await pick('低 PE')
await dialog.getByRole('button', { name: '複製「低 PE」' }).click()
await dialog.getByRole('button', { name: '刪除「低 PE 的副本」' }).click()
check((await names()).join('、') === '成長、成長 的副本、低 PE' && await focused() === '複製「低 PE」', '副本的刪除直接拿掉那一列、焦點回到原本那一組的複製', await focused())
check(!calls.length, '還沒儲存什麼都沒送', calls.join(' | '))
await dialog.getByLabel('「成長 的副本」的名稱').fill('成長 2')
await dialog.getByRole('button', { name: '儲存' }).click()
await dialog.waitFor({ state: 'hidden' })
for (const start = Date.now(); Date.now() - start < 15000 && !calls.some(call => call.startsWith('REORDER')); await page.waitForTimeout(200));
await page.waitForTimeout(800)
check(calls.join(' | ') === 'POST revenueGrowthRate.TTM | PATCH p-new-2 成長 2 | REORDER p-c,p-new-2,p-b', '儲存：用原本那一組的條件建立、改名、排在它後面', calls.join(' | '))
const copied = await options()
check(copied.join('、') === '成長、成長 2、低 PE', '選單有副本、在原本那一組後面', copied.join('、'))
// 儲存後切到複製出來的那一組（2026-11-04，使用者：「藉由複製新增 條件組合以後 確認以後 要立刻切換到該條件組合」）
const selectedName = async (index) => (await page.locator('.screener-preset-select__select').nth(index).innerText()).trim()
check((await selectedName(0)) === '成長 2', '儲存後切到複製出來的那一組', await selectedName(0))

// 顯示欄位的管理也有複製：同樣的欄位、彈窗裡的名稱，排在原本那一組後面
calls.length = 0
await page.getByRole('button', { name: '管理顯示欄位' }).click()
const columnDialog = page.getByRole('dialog', { name: '管理顯示欄位' })
await columnDialog.waitFor()
await columnDialog.getByLabel('「總覽」的名稱').click()
await columnDialog.getByRole('button', { name: '複製「總覽」' }).click()
check(await columnDialog.locator('li').evaluateAll(rows => rows.map(row => row.querySelector('input')?.value ?? row.textContent.trim()).join('、')) === '總覽、總覽 的副本、存股', '欄位組合的副本排在原本那一組下面')
await columnDialog.getByRole('button', { name: '儲存' }).click()
await columnDialog.waitFor({ state: 'hidden' })
for (const start = Date.now(); Date.now() - start < 15000 && !calls.some(call => call.startsWith('REORDER COLUMNS')); await page.waitForTimeout(200));
const columnCalls = calls.filter(call => call.includes('COLUMNS'))
check(columnCalls.join(' | ') === 'POST COLUMNS 總覽 的副本 roe.TTM | REORDER COLUMNS c-a,c-new,c-b', '欄位組合儲存：同樣的欄位建立、排在原本那一組後面', calls.join(' | '))
for (const start = Date.now(); Date.now() - start < 10000 && (await selectedName(1)) !== '總覽 的副本'; await page.waitForTimeout(200));
check((await selectedName(1)) === '總覽 的副本', '欄位組合也一樣：儲存後切到副本', await selectedName(1))
check(!pageErrors.length, '沒有 page error', pageErrors.join(' | '))

console.log('手機、14 組')
presets = Array.from({ length: 14 }, (_, i) => ({ ...START[0], id: `p-${i + 1}`, name: `第 ${i + 1} 組` }))
const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState })
await mock(phoneCtx)
const phone = await phoneCtx.newPage()
await phone.goto(`${base}/screener/common`, { waitUntil: 'networkidle', timeout: 180000 })
await phone.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
await phone.getByRole('button', { name: '管理我的篩選' }).tap()
const phoneDialog = phone.getByRole('dialog', { name: '管理我的篩選' })
await phoneDialog.getByLabel('「第 14 組」的名稱').tap()
const phoneTools = phoneDialog.getByRole('group', { name: '對「第 14 組」' })
await phoneTools.waitFor({ timeout: 5000 }).catch(() => {})
await phone.waitForTimeout(300)
const gap = await phoneDialog.evaluate((el) => {
  const tools = el.querySelector('.row-tools')?.getBoundingClientRect()
  return tools ? Math.round(el.querySelector('.el-dialog__footer').getBoundingClientRect().top - tools.bottom) : null
})
check(await phoneTools.count() === 1 && gap !== null && gap >= 0, '點最下面那一組：工具列在它底下、沒被「儲存」那排蓋住', `離底部那排 ${gap}px`)
if (process.env.DIR) await phone.screenshot({ path: `${process.env.DIR}/screener-manage-14.png` })

console.log('訪客')
const guest = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
await guest.goto(`${base}/screener/common?f=livePbRatio.EOD:~1&f=piotroskiFScore.Q:7~&f=market.EOD:sii,otc`, { waitUntil: 'networkidle', timeout: 180000 })
await guest.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
await guest.getByRole('button', { name: '管理我的篩選' }).click()
const guestDialog = guest.getByRole('dialog', { name: '管理我的篩選' })
await guestDialog.waitFor()
check((await guestDialog.textContent()).includes('未儲存，存起來之後才能管理') && !(await guestDialog.locator('input').count()), '未儲存的那一組只寫一句、不能改')
check(await guestDialog.getByRole('button', { name: '關閉', exact: true }).count() === 1 && !(await guestDialog.getByRole('button', { name: '儲存' }).count()), '沒有能改的就只有「關閉」')
// 等打開的淡入跑完再拍（不然彈窗看起來像在頁面後面）
if (process.env.DIR) await guest.waitForTimeout(600).then(() => guest.screenshot({ path: `${process.env.DIR}/screener-manage-guest.png` }))
const overflow = await guest.evaluate(() => document.documentElement.scrollWidth - innerWidth)
check(overflow <= 0, '手機寬度沒有橫向捲動', `${overflow}px`)

await browser.close()
console.log(failures ? `\nFAIL: screener manage（${failures}）` : '\nPASS: screener manage')
process.exit(failures ? 1 : 0)
