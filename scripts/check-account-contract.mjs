// 業務中台 48a1c34 的帳號合約（2026-11-09，資安盤點 M1、H2），網頁這一端：
//   - 個人資料「登入方式」的解除綁定 LINE（2026-11-24 起一個對話框走完，使用者「一個對話框走完」）：對話框寫出解除後的後果；
//     DELETE /auth/line/link 成功對話框關掉、那一列換回「綁定 LINE」；401 reauth_required 在同一個對話框裡寫出要驗證身分、
//     出現密碼欄、按鈕等密碼填了才能按，不再有「再按一次」；「綁定 LINE」也是同一個對話框
//     2026-11-29 起解除綁定也撤銷全部的登入（業務中台，紫隊 M1）：對話框先寫所有裝置都會登出，成功後這一台登出、回首頁
//   - 登出所有裝置（2026-11-29，POST /users/me/sessions/revoke）：同一個對話框；成功送一次、這一台登出回首頁；401 reauth_required 在框裡要密碼
//   - LINE 登入回呼頁的 401 line_link_revoked：說明改用原本的方式登入、再重新綁定，不給「重新用 LINE 登入」
//   - LINE 登入回呼頁接不上（2026-12-02，手機上 LINE App 自動登入）：說明之後的重試帶 disable_auto_login=true；新分頁讀得到這次的 state
//   - 記一筆交易被 409 transaction_limit_reached 擋下：寫出上限與目前筆數（延伸欄位 limit／used）
// 業務中台全部模擬，其他寫入一律擋下（測試帳號不會被寫入）。
//
// Run: 本機 dev（:3000）開著，node --env-file=.env scripts/check-account-contract.mjs（要 A11Y_TEST_EMAIL／A11Y_TEST_PASSWORD）
import { chromium } from 'playwright'
const base = 'http://localhost:3000'
let failures = 0
const check = (ok, label) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) failures++ }
const problem = (status, code, extra = {}) => ({ status, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: 'x', status, detail: 'english detail', code, ...extra }) })
const routeWith = (ctx, handlers) => ctx.route('**/*', (route) => {
  const req = route.request(); const url = new URL(req.url()); const key = `${req.method()} ${url.pathname}`
  if (handlers[key]) return handlers[key](route)
  if (req.method() === 'GET' || /identitytoolkit|securetoken/.test(url.host + url.pathname) || url.pathname === '/api/core/screener/values') return route.continue()
  return route.abort()
})
const browser = await chromium.launch()
// 登入一次
const login = await browser.newContext({ viewport: { width: 1440, height: 900 } })
await routeWith(login, {})
const lp = await login.newPage()
await lp.goto(`${base}/calendar`, { waitUntil: 'networkidle', timeout: 180000 })
await lp.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 }); await lp.waitForTimeout(500)
await lp.locator('button[title="登入"]:visible').first().click()
const ui = lp.locator('#firebaseui-auth-container')
await ui.locator('.firebaseui-idp-password').click({ timeout: 30000 })
await ui.locator('input[name="email"]').fill(process.env.A11Y_TEST_EMAIL); await ui.locator('.firebaseui-id-submit').click()
await ui.locator('input[name="password"]').fill(process.env.A11Y_TEST_PASSWORD); await ui.locator('.firebaseui-id-submit').click()
await lp.locator('.user-menu-button__trigger').first().waitFor({ state: 'attached', timeout: 60000 })
await login.addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
const storageState = await login.storageState({ indexedDB: true }); await login.close()

console.log('個人資料：解除綁定 LINE')
for (const scenario of ['ok', 'reauth']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  const calls = []
  await routeWith(ctx, {
    'GET /api/core/users/me': route => route.fulfill({ json: { user: { lineLinked: true } } }),
    'DELETE /api/core/auth/line/link': (route) => { calls.push('DELETE'); return scenario === 'ok' ? route.fulfill({ json: { lineLinked: false } }) : route.fulfill(problem(401, 'reauth_required')) }
  })
  const page = await ctx.newPage()
  await page.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 180000 })
  const unlink = page.getByRole('button', { name: '解除綁定' })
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
  await routeWith(ctx, { 'GET /api/core/users/me': route => route.fulfill({ json: { user: { lineLinked: false } } }) })
  const page = await ctx.newPage()
  await page.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: '綁定 LINE' }).click()
  const link = page.getByRole('dialog', { name: '綁定 LINE' })
  await link.waitFor({ timeout: 5000 })
  check((await link.innerText()).includes('用 LINE 登入（例如在 LINE 裡打開網站）就是這個帳號'), '「綁定 LINE」也是同一種對話框，先寫綁定之後會怎樣')
  await ctx.close()
}

console.log('帳號：登出所有裝置')
for (const scenario of ['ok', 'reauth']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState })
  const calls = []
  await routeWith(ctx, {
    'GET /api/core/users/me': route => route.fulfill({ json: { user: { lineLinked: true } } }),
    'POST /api/core/users/me/sessions/revoke': (route) => { calls.push('POST'); return scenario === 'ok' ? route.fulfill({ status: 204, body: '' }) : route.fulfill(problem(401, 'reauth_required')) }
  })
  const page = await ctx.newPage()
  await page.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: '登出所有裝置…' }).click()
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

console.log('LINE 登入：綁定後撤銷過登入')
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addInitScript(() => localStorage.setItem('line-login', JSON.stringify({ state: 's-1', nonce: 'n-1', returnTo: '/', intent: 'login' })))
  await routeWith(ctx, { 'POST /api/core/auth/line': route => route.fulfill(problem(401, 'line_link_revoked')) })
  const page = await ctx.newPage()
  await page.goto(`${base}/auth/line?code=c-1&state=s-1`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.locator('.line-login-page__title').waitFor({ timeout: 20000 })
  check((await page.locator('.line-login-page__title').innerText()).trim() === '這次沒辦法用 LINE 登入', '標題寫沒辦法用 LINE 登入')
  check((await page.locator('.line-login-page__detail').innerText()).includes('到「帳號」重新綁定 LINE'), '說明寫改用原本的方式登入、再重新綁定')
  check(await page.getByRole('button', { name: '重新用 LINE 登入' }).count() === 0 && await page.getByRole('button', { name: '改用其他方式登入' }).count() === 1, '不給「重新用 LINE 登入」，只給「改用其他方式登入」')
  await ctx.close()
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
