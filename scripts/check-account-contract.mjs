// 業務中台 48a1c34 的帳號合約（2026-11-09，資安盤點 M1、H2），網頁這一端：
//   - 個人資料「登入方式」的解除綁定 LINE（2026-11-24 起一個對話框走完，使用者「一個對話框走完」）：對話框寫出解除後的後果；
//     DELETE /auth/line/link 成功對話框關掉、那一列換回「綁定 LINE」；401 reauth_required 在同一個對話框裡寫出要驗證身分、
//     出現密碼欄、按鈕等密碼填了才能按，不再有「再按一次」；「綁定 LINE」也是同一個對話框
//     2026-11-29 起解除綁定也撤銷全部的登入（業務中台，紫隊 M1）：對話框先寫所有裝置都會登出，成功後這一台登出、回首頁
//   - 登出所有裝置（2026-11-29，POST /users/me/sessions/revoke）：同一個對話框；成功送一次、這一台登出回首頁；401 reauth_required 在框裡要密碼
//   - LINE 登入回呼頁的 401 line_link_revoked：說明改用原本的方式登入、再重新綁定，不給「重新用 LINE 登入」
//   - 從失敗畫面登入成功後離開那一頁（2026-12-29，使用者實測停在原畫面）：停用的到帳號頁、直接打開「重新綁定 LINE」，按一次就到 LINE，回來
//     寫綁定好了；在 LINE 按取消，回到帳號頁還看得到重新綁定；登入到沒綁 LINE 的帳號會說；其他失敗回到原本要去的地方。Firebase 登入是真的，
//     LINE 的網頁與業務中台的 LINE 端點是假的
//   - LINE 登入回呼頁接不上（2026-12-02，手機上 LINE App 自動登入）：說明之後的重試帶 disable_auto_login=true；新分頁讀得到這次的 state
//   - 改密碼、刪除帳號前下載交易紀錄（2026-12-29）：沒下載、沒有紀錄、下載失敗都照樣刪得掉
//   - 記一筆交易被 409 transaction_limit_reached 擋下：寫出上限與目前筆數（延伸欄位 limit／used）
// 業務中台全部模擬，其他寫入一律擋下（測試帳號不會被寫入）。
//
// Run: 本機 dev（:3000）開著，node --env-file=.env scripts/check-account-contract.mjs（要 A11Y_TEST_EMAIL／A11Y_TEST_PASSWORD）
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { signedInState, signInWithEmail } from './sign-in.mjs'
const base = process.env.BASE ?? 'http://localhost:3000'
let failures = 0
const check = (ok, label) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) failures++ }
const problem = (status, code, extra = {}) => ({ status, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: 'x', status, detail: 'english detail', code, ...extra }) })
// 帳號頁讀的 LINE 綁定狀態（GET /auth/line/link）
const lineState = (lineLinked, lineLinkRevoked = false) => ({ 'GET /api/core/auth/line/link': route => route.fulfill({ json: { lineLinked, lineLinkRevoked } }) })
const routeWith = (ctx, handlers) => ctx.route('**/*', (route) => {
  const req = route.request(); const url = new URL(req.url()); const key = `${req.method()} ${url.pathname}`
  if (handlers[key]) return handlers[key](route)
  if (req.method() === 'GET' || /identitytoolkit|securetoken/.test(url.host + url.pathname) || url.pathname === '/api/core/screener/values') return route.continue()
  return route.abort()
})
const browser = await chromium.launch()
const storageState = await signedInState(browser, base, context => routeWith(context, {}))

console.log('個人資料：解除綁定 LINE')
for (const scenario of ['ok', 'reauth']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  const calls = []
  await routeWith(ctx, {
    ...lineState(true),
    'DELETE /api/core/auth/line/link': (route) => { calls.push('DELETE'); return scenario === 'ok' ? route.fulfill({ json: { lineLinked: false } }) : route.fulfill(problem(401, 'reauth_required')) }
  })
  const page = await ctx.newPage()
  await page.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 180000 })
  const unlink = page.getByRole('button', { name: '解除綁定 LINE' })
  await unlink.waitFor({ timeout: 30000 })
  await unlink.click()
  const dialog = page.getByRole('dialog', { name: '解除綁定 LINE' })
  await dialog.waitFor({ timeout: 5000 })
  const before = await dialog.innerText()
  check(before.includes('用 LINE 登入會變成另一個新帳號') && before.includes('所有裝置（包括這一台）都會登出'), `${scenario}：對話框寫出解除後的後果，包括所有裝置都會登出`)
  await dialog.getByRole('button', { name: '解除綁定' }).click()
  await page.waitForTimeout(2500)
  if (scenario === 'ok') {
    check(calls.length === 1 && new URL(page.url()).pathname === '/' && await page.locator('button[title="登入"]:visible').count() > 0, 'ok：送一次 DELETE，這一台登出、回到首頁')
    check((await page.locator('.el-message').first().innerText()).includes('已解除綁定 LINE，所有裝置都已登出'), 'ok：提示已解除綁定、所有裝置都已登出')
  } else {
    const text = await dialog.innerText()
    check(text.includes('為了安全，請再驗證一次身分。') && !text.includes('再按一次'), 'reauth：在同一個對話框裡寫出要驗證身分，沒有「再按一次」')
    check(await dialog.getByLabel('為了安全，請輸入密碼').isVisible(), 'reauth：密碼欄就在對話框裡')
    check(await dialog.getByRole('button', { name: '解除綁定' }).isDisabled(), 'reauth：密碼沒填之前「解除綁定」不能按')
  }
  await ctx.close()
}

console.log('帳號：綁定 LINE 的對話框')
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await routeWith(ctx, lineState(false))
  const page = await ctx.newPage()
  await page.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: '綁定 LINE' }).click()
  const link = page.getByRole('dialog', { name: '綁定 LINE' })
  await link.waitFor({ timeout: 5000 })
  check((await link.innerText()).includes('用 LINE 登入（例如在 LINE 裡打開網站）就是這個帳號'), '「綁定 LINE」也是同一種對話框，先寫綁定之後會怎樣')
  await ctx.close()
}

console.log('帳號：LINE 登入停用中，平常打開帳號頁就看得到')
for (const [name, handlers, expected] of [
  ['停用中', lineState(true, true), '已停用'],
  ['正常', lineState(true), '已綁定'],
  ['業務中台還沒有這一支（404）', { 'GET /api/core/auth/line/link': route => route.fulfill(problem(404)), 'GET /api/core/users/me': route => route.fulfill({ json: { user: { lineLinked: true } } }) }, '已綁定']
]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await routeWith(ctx, handlers)
  const page = await ctx.newPage()
  await page.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 180000 })
  const line = page.locator('.account-page__rows > li', { hasText: 'LINE' }).first()
  await line.getByRole('button', { name: '解除綁定' }).waitFor({ timeout: 30000 })
  const relink = await line.getByRole('button', { name: '重新綁定' }).count()
  check((await line.innerText()).includes(expected) && relink === (expected === '已停用' ? 1 : 0) && await page.getByRole('dialog', { name: '重新綁定 LINE' }).count() === 0, `${name}：寫「${expected}」，${relink ? '有' : '沒有'}「重新綁定」，不自己跳視窗`)
  await ctx.close()
}

console.log('帳號：登出所有裝置')
for (const scenario of ['ok', 'reauth']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  const calls = []
  await routeWith(ctx, {
    ...lineState(true),
    'POST /api/core/users/me/sessions/revoke': (route) => { calls.push('POST'); return scenario === 'ok' ? route.fulfill({ status: 204, body: '' }) : route.fulfill(problem(401, 'reauth_required')) }
  })
  const page = await ctx.newPage()
  await page.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: '全部登出' }).click()
  const dialog = page.getByRole('dialog', { name: '登出所有裝置' })
  await dialog.waitFor({ timeout: 5000 })
  const text = await dialog.innerText()
  check(text.includes('包括這一台') && text.includes('綁定的 LINE 也要重新綁定'), `${scenario}：對話框寫出所有裝置都會登出，綁了 LINE 的也寫要重新綁定`)
  await dialog.getByRole('button', { name: '登出所有裝置' }).click()
  await page.waitForTimeout(2500)
  if (scenario === 'ok') {
    check(calls.length === 1 && new URL(page.url()).pathname === '/' && await page.locator('button[title="登入"]:visible').count() > 0, 'ok：送一次 POST，這一台登出、回到首頁')
    check((await page.locator('.el-message').first().innerText()).includes('已登出所有裝置'), 'ok：提示已登出所有裝置')
  } else {
    check((await dialog.innerText()).includes('為了安全，請再驗證一次身分。') && await dialog.getByLabel('為了安全，請輸入密碼').isVisible(), 'reauth：在同一個對話框裡要密碼')
    check(await dialog.getByRole('button', { name: '登出所有裝置' }).isDisabled(), 'reauth：密碼沒填之前不能按')
  }
  await ctx.close()
}

// 失敗畫面的共用起點：LINE 帶著這次的 state 回來，換登入時業務中台回 failure
async function failedLineLogin({ viewport, failure, linked = true, query = 'code=c-1&state=s-1' }) {
  const ctx = await browser.newContext({ viewport })
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('line-login', JSON.stringify({ state: 's-1', nonce: 'n-1', returnTo: '/calendar', intent: 'login' })) } })
  const seen = { authorize: [], links: [], unlinks: 0 }
  await routeWith(ctx, {
    'POST /api/core/auth/line': route => route.fulfill(failure),
    'GET /api/core/auth/line/link': route => route.fulfill({ json: { lineLinked: linked, lineLinkRevoked: linked && !seen.links.length } }),
    'GET /oauth2/v2.1/authorize': (route) => { seen.authorize.push(new URL(route.request().url())); return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>LINE</title>' }) },
    'POST /api/core/auth/line/link': (route) => { seen.links.push(route.request().postDataJSON()); return route.fulfill({ json: { lineLinked: true } }) },
    'DELETE /api/core/auth/line/link': (route) => { seen.unlinks++; return route.fulfill({ json: { lineLinked: false } }) }
  })
  const page = await ctx.newPage()
  await page.goto(`${base}/auth/line?${query}`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.locator('.line-login-page__title').waitFor({ timeout: 20000 })
  return { ctx, page, seen, shot: name => process.env.SHOTS ? page.waitForTimeout(400).then(() => page.screenshot({ path: `${process.env.SHOTS}/${name}-${viewport.width}.png` })) : undefined }
}
const pathOf = page => { const url = new URL(page.url()); return url.pathname + url.search }

console.log('LINE 登入停用（綁定後撤銷過登入）')
for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const { ctx, page, seen, shot } = await failedLineLogin({ viewport, failure: problem(401, 'line_link_revoked') })
  const at = `${viewport.width}：`
  const detail = await page.locator('.line-login-page__detail').innerText()
  check((await page.locator('.line-login-page__title').innerText()).trim() === '這次沒辦法用 LINE 登入' && detail.includes('先用 Google 或電子郵件登入') && detail.includes('重新綁定 LINE'), at + '說明先用原本的方式登入、再重新綁定')
  check(await page.getByRole('button', { name: '重新用 LINE 登入' }).count() === 0, at + '不給「重新用 LINE 登入」')
  await shot('1-line-paused')
  await page.getByRole('button', { name: '用 Google 或電子郵件登入' }).click()
  await signInWithEmail(page)
  const relink = page.getByRole('dialog', { name: '重新綁定 LINE' })
  check(await relink.waitFor({ timeout: 30000 }).then(() => true, () => false) && pathOf(page) === '/account', at + `登入成功後到帳號頁，「重新綁定 LINE」已經打開（${pathOf(page)}）`)
  check((await relink.innerText()).includes('LINE 登入先停用') && await relink.locator('input').count() === 0, at + '寫出 LINE 登入停用中；剛登入過，不用再驗證')
  await shot('2-relink-dialog')
  await relink.getByRole('button', { name: '取消' }).click()
  await relink.waitFor({ state: 'hidden' })
  const line = page.locator('.account-page__rows > li', { hasText: 'LINE' }).first()
  check((await line.innerText()).includes('已停用') && await line.getByRole('button', { name: '重新綁定' }).isVisible(), at + '關掉對話框，那一列寫已停用、有「重新綁定」')
  await shot('3-account-row')
  // 在 LINE 按取消：回到帳號頁還看得到重新綁定
  await line.getByRole('button', { name: '重新綁定' }).click()
  await relink.getByRole('button', { name: '重新綁定 LINE' }).click()
  await page.waitForURL(/access\.line\.me/, { timeout: 15000 })
  await page.goto(`${base}/auth/line?error=access_denied&state=${seen.authorize.at(-1).searchParams.get('state')}`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: '回到帳號' }).click()
  check(await relink.waitFor({ timeout: 30000 }).then(() => true, () => false), at + '在 LINE 按取消，回到帳號頁還是「重新綁定 LINE」')
  // 綁成功：一個動作，沒有先解除
  await relink.getByRole('button', { name: '重新綁定 LINE' }).click()
  await page.waitForURL(/access\.line\.me/, { timeout: 15000 })
  await page.goto(`${base}/auth/line?code=c-9&state=${seen.authorize.at(-1).searchParams.get('state')}`, { waitUntil: 'networkidle', timeout: 180000 })
  const told = page.locator('.el-message', { hasText: '之後可以用 LINE 登入這個帳號' })
  check(await told.waitFor({ timeout: 30000 }).then(() => true, () => false) && pathOf(page) === '/account' && await relink.count() === 0, at + '綁好後回到帳號頁，寫之後可以用 LINE 登入這個帳號')
  check(seen.links.length === 1 && seen.links[0].code === 'c-9' && seen.unlinks === 0, at + '只送一次綁定、帶新的授權碼，沒有先解除')
  check((await line.innerText()).includes('已綁定') && !(await line.innerText()).includes('已停用'), at + '那一列換回已綁定')
  await shot('4-relinked')
  await ctx.close()
}

console.log('用 LINE 重新登入同一個帳號（刪除帳號、登出所有裝置前的重新驗證）')
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  // LINE 換來的憑證用測試帳號真的再登入一次的那一份代替（拿不到真的 custom token）
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('line-login', JSON.stringify({ state: 's-1', nonce: 'n-1', returnTo: '/account?line=revoke', intent: 'login' })) } })
  await routeWith(ctx, {
    ...lineState(true),
    'POST /api/core/auth/line': route => route.fulfill({ json: { customToken: 'fake' } }),
    'POST /v1/accounts:signInWithCustomToken': async (route) => {
      const url = route.request().url().replace('signInWithCustomToken', 'signInWithPassword')
      const response = await ctx.request.post(url, { headers: { referer: `${base}/` }, data: { email: process.env.A11Y_TEST_EMAIL, password: process.env.A11Y_TEST_PASSWORD, returnSecureToken: true } })
      return route.fulfill({ response })
    }
  })
  const page = await ctx.newPage()
  const signedInAt = () => page.evaluate(async () => Date.parse((await window.useNuxtApp().payload.state['$sfirebase-current-user'].getIdTokenResult()).authTime))
  await page.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: '全部登出' }).waitFor({ timeout: 30000 })
  const before = await signedInAt()
  await page.goto(`${base}/auth/line?code=c-1&state=s-1`, { waitUntil: 'networkidle', timeout: 180000 })
  const dialog = page.getByRole('dialog', { name: '登出所有裝置' })
  check(await dialog.waitFor({ timeout: 30000 }).then(() => true, () => false) && pathOf(page) === '/account', '回到帳號頁，「登出所有裝置」已經打開')
  const after = await signedInAt()
  check(after > before, `畫面用的是新的登入時間（晚了 ${(after - before) / 1000} 秒）`)
  check(await dialog.getByRole('button', { name: '登出所有裝置' }).isEnabled(), '「登出所有裝置」按得下去')
  await ctx.close()
}

console.log('改密碼（登入服務的修改密碼是假的，測試帳號的密碼不會變）')
for (const scenario of ['ok', 'wrong', 'weak']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  const updates = []
  await routeWith(ctx, {
    ...lineState(true),
    'POST /v1/accounts:update': (route) => {
      updates.push(route.request().postDataJSON())
      return scenario === 'weak' ? route.fulfill({ status: 400, json: { error: { code: 400, message: 'WEAK_PASSWORD : Password should be at least 6 characters' } } }) : route.fulfill({ json: { localId: 'x' } })
    }
  })
  const page = await ctx.newPage()
  await page.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: '改密碼' }).click()
  const dialog = page.getByRole('dialog', { name: '改密碼' })
  const submit = dialog.getByRole('button', { name: '改密碼' })
  await dialog.getByLabel('目前的密碼').fill(scenario === 'wrong' ? 'not-the-password' : process.env.A11Y_TEST_PASSWORD)
  await dialog.getByLabel('新密碼').fill('12345')
  const tooShort = await submit.isDisabled()
  await dialog.getByLabel('新密碼').fill('a-new-password-1')
  if (scenario === 'ok') check(tooShort && (await dialog.innerText()).includes('綁定的 LINE 也要重新綁定'), 'ok：少於 6 個字元不能按；綁了 LINE 的先寫要重新綁定')
  await submit.click()
  if (scenario === 'ok') {
    check(await dialog.waitFor({ state: 'hidden', timeout: 20000 }).then(() => true, () => false) && (await page.locator('.el-message').first().innerText()).includes('密碼改好了'), 'ok：關掉對話框，寫密碼改好了')
    check(updates.length === 1 && updates[0].password === 'a-new-password-1', 'ok：只送一次，是新的密碼')
    check((await page.locator('.account-page__rows > li', { hasText: 'LINE' }).first().innerText()).includes('已停用') && pathOf(page) === '/account', 'ok：留在帳號頁、還是登入中，LINE 那一列寫已停用')
  } else {
    const alert = await dialog.getByRole('alert').innerText({ timeout: 20000 }).catch(() => '')
    await page.waitForTimeout(300)
    const focused = await page.evaluate(() => document.activeElement?.id)
    check(alert.startsWith(scenario === 'wrong' ? '密碼不正確' : '新密碼太簡單') && updates.length === (scenario === 'wrong' ? 0 : 1), `${scenario}：${alert}`)
    check(focused === 'line-dialog-password' && await dialog.getByLabel('新密碼').inputValue() === 'a-new-password-1', `${scenario}：焦點回到密碼欄，新密碼還在`)
  }
  await ctx.close()
}

console.log('刪除帳號前下載交易紀錄（刪除是假的）')
for (const scenario of ['ok', 'none', 'failed']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, storageState })
  let deletes = 0
  const entry = { portfolioId: 'p1', symbol: '2330', action: 'buy', quantity: 1000, price: 500.5, fee: 20, tax: 0, tradeDate: '2026-03-02', note: '第一筆, 試買', source: 'yuanta-csv', externalRef: '2026-03-02|A123', importId: null, costUnknown: false }
  await routeWith(ctx, {
    ...lineState(false),
    'GET /api/core/portfolios': route => route.fulfill({ json: { portfolios: [{ id: 'p1', name: '元大' }] } }),
    'GET /api/core/transactions': route => scenario === 'failed' ? route.fulfill(problem(503, 'upstream_unavailable')) : route.fulfill({ json: { transactions: scenario === 'none' ? [] : [{ ...entry, id: 's', action: 'buy', quantity: 25, price: 0, fee: 0, tradeDate: '2026-08-14', note: null, source: 'stock-dividend', externalRef: null }, { ...entry, id: 'a' }] } }),
    'DELETE /api/core/users/me': (route) => { deletes++; return route.fulfill({ status: 204, body: '' }) }
  })
  const page = await ctx.newPage()
  await page.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: '刪除帳號' }).click()
  const dialog = page.getByRole('dialog', { name: '永久刪除帳號' })
  await dialog.waitFor({ timeout: 10000 })
  const file = page.waitForEvent('download', { timeout: 15000 }).catch(() => null)
  await dialog.getByRole('button', { name: '下載交易紀錄' }).click()
  if (scenario === 'ok') {
    const text = await readFile(await (await file).path(), 'utf8')
    const [head, ...rows] = text.replace('\uFEFF', '').split('\r\n')
    check(head.startsWith('成交日,帳戶,代號,名稱,項目,股數') && rows.length === 2 && rows[1] === '2026-03-02,元大,2330,台積電,買進,1000,500.5,20,0,"第一筆, 試買",A123' && rows[0] === '2026-08-14,元大,2330,台積電,配股,25,,,,,', `ok：檔案一筆一列，配股沒有價格（${rows[1]}）`)
    check((await dialog.getByRole('status').innerText()).includes('已下載 2 筆'), 'ok：寫下載了幾筆')
  } else {
    const said = dialog.getByRole('status').filter({ hasText: scenario === 'none' ? '沒有交易紀錄' : '沒有下載成功' })
    check(await said.waitFor({ timeout: 20000 }).then(() => true, () => false), `${scenario}：說${scenario === 'none' ? '沒有交易紀錄' : '沒有下載成功、不下載也可以刪除'}`)
  }
  // 有沒有下載都能刪
  const dead = page.getByRole('dialog', { name: '很抱歉' })
  if (await dead.count()) await page.keyboard.press('Escape')
  await dialog.getByLabel('請輸入你的電子郵件').fill(process.env.A11Y_TEST_EMAIL)
  if (await dialog.getByLabel('密碼', { exact: true }).count()) await dialog.getByLabel('密碼', { exact: true }).fill(process.env.A11Y_TEST_PASSWORD)
  await dialog.getByRole('button', { name: '永久刪除' }).click()
  await page.waitForTimeout(3000)
  check(deletes === 1 && pathOf(page) === '/', `${scenario}：照樣刪得掉`)
  await ctx.close()
}

console.log('從失敗畫面登入成功後，離開那一頁')
{
  const desktop = { width: 1440, height: 900 }
  const { ctx, page } = await failedLineLogin({ viewport: desktop, failure: problem(401, 'line_link_revoked'), linked: false })
  await page.getByRole('button', { name: '用 Google 或電子郵件登入' }).click()
  await signInWithEmail(page)
  const other = page.locator('.el-message', { hasText: '這個帳號沒有綁定 LINE' })
  check(await other.waitFor({ timeout: 30000 }).then(() => true, () => false) && pathOf(page) === '/account' && await page.getByRole('dialog', { name: '重新綁定 LINE' }).count() === 0, '登入到沒綁 LINE 的帳號：說 LINE 綁在另一個帳號上，不打開重新綁定')
  await ctx.close()
  const cases = [['暫時失敗', { failure: problem(503, 'upstream_unavailable') }], ['過期', { failure: problem(401) }], ['取消', { failure: problem(401), query: 'error=access_denied&state=s-1' }]]
  for (const [name, options] of cases) {
    const started = await failedLineLogin({ viewport: desktop, ...options })
    // 一半從頁首的「登入」進來：停在失敗畫面的人不一定按頁面上的按鈕
    if (name === '取消') await started.page.locator('button[title="登入"]:visible').first().click()
    else await started.page.getByRole('button', { name: '改用其他方式登入' }).click()
    await signInWithEmail(started.page)
    check(await started.page.waitForURL(`${base}/calendar`, { timeout: 30000 }).then(() => true, () => false), `${name}：登入成功後回到原本要去的 /calendar（${pathOf(started.page)}）`)
    await started.ctx.close()
  }
}

console.log('LINE 登入：接不上（2026-12-02，手機上 LINE App 自動登入失敗，或用新分頁回來）')
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const authorize = []
  const logins = []
  await routeWith(ctx, {
    'GET /oauth2/v2.1/authorize': (route) => { authorize.push(new URL(route.request().url())); return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>LINE</title>' }) },
    'POST /api/core/auth/line': (route) => { logins.push(route.request().postDataJSON()); return route.fulfill(problem(401)) }
  })
  const page = await ctx.newPage()
  // 這個瀏覽器沒有 LINE 帶回來的這個 state
  await page.goto(`${base}/auth/line?code=c-1&state=from-line-app`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.locator('.line-login-page__title').waitFor({ timeout: 20000 })
  check((await page.locator('.line-login-page__title').innerText()).trim() === '這次沒有完成 LINE 登入' && (await page.locator('.line-login-page__detail').innerText()).includes('改在 LINE 的網頁登入'), '接不上：說 LINE App 的自動登入失敗、這次改在網頁登入')
  check(logins.length === 0, '接不上：沒有拿 code 去換登入')
  await page.getByRole('button', { name: '重新用 LINE 登入' }).click()
  await page.waitForURL(/access\.line\.me/, { timeout: 15000 })
  const retry = authorize.at(-1)
  check(retry?.searchParams.get('disable_auto_login') === 'true', `重試關掉 LINE 的自動登入（disable_auto_login=${retry?.searchParams.get('disable_auto_login')}）`)
  // LINE 用新分頁回來：同一個瀏覽器的分頁讀得到這次的 state
  const tab = await ctx.newPage()
  await tab.goto(`${base}/auth/line?code=c-2&state=${retry?.searchParams.get('state')}`, { waitUntil: 'networkidle', timeout: 180000 })
  await tab.locator('.line-login-page__title').waitFor({ timeout: 20000 })
  check(logins.length === 1 && logins[0].code === 'c-2' && logins[0].nonce === retry?.searchParams.get('nonce'), '新分頁回來：讀得到這次的 state，拿 code 與 nonce 去換登入')
  await ctx.close()
}

console.log('交易筆數上限')
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  await routeWith(ctx, {
    'GET /api/core/portfolios': route => route.fulfill({ json: { portfolios: [{ id: 'p-a', name: '元大', brokerCode: null, position: 0, createdAt: '2026-10-01T00:00:00Z' }] } }),
    'GET /api/core/holdings': route => route.fulfill({ json: { holdings: [] } }),
    'POST /api/core/transactions': route => route.fulfill(problem(409, 'transaction_limit_reached', { limit: 50000, used: 50000 }))
  })
  const page = await ctx.newPage()
  await page.goto(`${base}/holdings`, { waitUntil: 'networkidle', timeout: 180000 }); await page.waitForTimeout(1500)
  await page.getByRole('button', { name: '記一筆交易' }).first().click()
  const dialog = page.getByRole('dialog', { name: '記一筆交易' })
  await dialog.getByPlaceholder('代號或名稱，例如 2330').fill('2330')
  await page.locator('.el-autocomplete-suggestion li:visible').first().click()
  await dialog.getByLabel('股數（股）').fill('1000')
  await dialog.getByLabel('成交價（元／股）').fill('100')
  await dialog.getByRole('button', { name: '儲存' }).click()
  await page.waitForTimeout(1500)
  const toast = (await page.locator('.el-message').allInnerTexts()).join(' ')
  check(toast.includes('交易紀錄最多 50,000 筆，現在已經有 50,000 筆。請先刪掉不需要的紀錄，再新增。'), `新增被 409 擋下：寫出上限與目前筆數（${toast.trim().slice(0, 60)}）`)
  await ctx.close()
}
await browser.close()
console.log(failures ? `\n${failures} 項沒過` : '\n全部通過')
process.exitCode = failures ? 1 : 0
