// 在 LINE 裡掃 QR 碼打開網站、用 LINE 登入（2026-12-13，使用者：「我有用戶用line掃了qr code，但是無法從line登入，會顯示錯誤，
// 請找出根因，並增加測試環節」）。個股頁的 QR 碼是那一頁的網址（StockSummaryCard），LINE 掃了用它的內建瀏覽器打開。這支照那個
// 情境走到 LINE 為止：
//   1. iPhone 上的 LINE 內建瀏覽器（使用者代理有「Line/」），而且沒有 crypto.randomUUID（iOS 15.4 以前；LINE 用系統的 WebKit）
//   2. 選單 → 登入：沒有 Google（Google 擋嵌入式瀏覽器），寫出那句說明，有 LINE 與電子郵件
//   3. 按 LINE：跳到 LINE 的授權網址，redirect_uri 是這個網站的 /auth/line，第一次用 LINE 的自動登入
//   4. LINE 帶 code 回來：回呼頁讀得到這次的 state，拿同一組 redirect_uri 與 nonce 去換登入（業務中台模擬成 401，什麼都不寫），
//      回到剛才的頁面是掃到的那一頁
//   5. LINE 收不收：用網站送出的那個授權網址匿名打一次 LINE。LINE 在登入前就核對 client_id 與 redirect_uri，沒登記回 400，
//      有登記轉到它的登入頁
// 驗不到的：頻道是不是「已發布」。開發中的頻道只有頻道管理員與測試人員的 LINE 帳號登得進去，別人在 LINE 那一端就被擋下、看到
// LINE 的錯誤頁，網站收不到回呼。要用一個不是管理員或測試人員的 LINE 帳號，在 LINE 裡掃 QR 碼登入一次才驗得到
//（docs/cloudflare-migration-plan.md 的上線清單）。「接不上」之後的重試（disable_auto_login）在 check-account-contract.mjs。
//
// Run: node scripts/check-line-inapp.mjs（BASE= 換伺服器，預設本機 :3000；DEV 也可以：LINE 與業務中台的換登入都在瀏覽器裡模擬，其他寫入擋下）
import { chromium } from 'playwright'

const base = (process.env.BASE ?? 'http://localhost:3000').replace(/\/$/, '')
const scanned = '/stock/2330'
let failures = 0
const check = (ok, label) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) failures++ }

const browser = await chromium.launch()
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari/604.1 Line/14.10.0'
})
await ctx.addInitScript(() => { delete Crypto.prototype.randomUUID })
const authorize = []
const logins = []
await ctx.route('**/*', (route) => {
  const request = route.request()
  const url = new URL(request.url())
  if (url.origin === 'https://access.line.me') {
    authorize.push(url)
    // 當成 LINE 自動登入完成：帶 code 與同一個 state 回到網站
    return route.fulfill({ status: 302, headers: { location: `${base}/auth/line?code=c-1&state=${url.searchParams.get('state')}` } })
  }
  if (request.method() === 'POST' && url.pathname === '/api/core/auth/line') {
    logins.push(request.postDataJSON())
    return route.fulfill({ status: 401, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: 'x', status: 401, detail: 'x' }) })
  }
  return request.method() === 'GET' ? route.continue() : route.abort()
})

try {
  console.log(`LINE 內建瀏覽器掃 QR 碼登入：${scanned}`)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${base}${scanned}`, { waitUntil: 'networkidle', timeout: 180000 })
  await page.waitForFunction(() => !window.useNuxtApp || window.useNuxtApp().isHydrating === false, null, { timeout: 60000 })
  await page.addStyleTag({ content: '#nuxt-devtools-container{display:none!important}' })
  await page.getByRole('button', { name: '選單' }).click()
  await page.locator('.user-menu-button__login:visible').click({ timeout: 30000 })
  const ui = page.locator('.login-dialog')
  await ui.getByRole('button', { name: '使用 LINE 帳號登入' }).waitFor({ timeout: 30000 })
  check(await ui.getByRole('button', { name: '使用 Google 帳號登入' }).count() === 0, '登入框沒有 Google（Google 擋 LINE 這種嵌入式瀏覽器）')
  check(await page.getByText('在 LINE 裡無法用 Google 登入，請用 LINE 或電子郵件。').count() === 1, '寫出在 LINE 裡改用 LINE 或電子郵件')
  check(await ui.getByRole('button', { name: '使用電子郵件登入' }).count() === 1, '有電子郵件')

  await ui.getByRole('button', { name: '使用 LINE 帳號登入' }).click()
  await page.locator('.line-login-page__title').waitFor({ timeout: 30000 }).catch(() => {})
  const sent = authorize[0]
  check(sent && `${sent.origin}${sent.pathname}` === 'https://access.line.me/oauth2/v2.1/authorize', `按 LINE 跳到 LINE 的授權網址（沒有 crypto.randomUUID 也一樣）${sent ? '' : `；沒有跳轉${errors.length ? `，頁面丟錯：${errors.join('；')}` : ''}`}`)
  check(sent?.searchParams.get('redirect_uri') === `${base}/auth/line`, 'redirect_uri 是這個網站的 /auth/line')
  check(sent?.searchParams.get('response_type') === 'code' && sent.searchParams.get('scope') === 'openid profile' && !sent.searchParams.has('disable_auto_login'), 'response_type、scope 照舊，第一次用 LINE 的自動登入')
  check(logins.length === 1 && logins[0].code === 'c-1' && logins[0].redirectUri === sent?.searchParams.get('redirect_uri') && logins[0].nonce === sent?.searchParams.get('nonce'), 'LINE 帶 code 回來：讀得到這次的 state，拿同一組 redirect_uri 與 nonce 去換登入')
  check(await page.locator('.line-login-page__back').getAttribute('href', { timeout: 5000 }).catch(() => null) === scanned, '回到剛才的頁面是掃到的那一頁')

  if (sent) {
    const answer = await fetch(sent.href, { redirect: 'manual' })
    check(answer.status === 302 && (answer.headers.get('location') ?? '').startsWith('https://access.line.me/oauth2/v2.1/login'), `LINE 收這個頻道與這個網站的回呼網址（LINE 回 ${answer.status}；沒登記是 400）`)
  }
} finally {
  await browser.close()
}
console.log(failures ? `${failures} FAILED` : 'ALL PASS')
process.exit(failures ? 1 : 0)
