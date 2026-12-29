// 部署好的網站登入檢查（2026-10-28，使用者：「以後就跑一行指令就可以」）。搬到 Cloudflare Workers 時，登入要在新網域重設
// Firebase 授權網域、API 金鑰的網站限制、LINE 的 Callback URL，這支一次驗完：
//   Google：彈出視窗到得了 Google 帳號選擇（網域在 Firebase 授權清單；不在的話 FirebaseUI 報 unauthorized-domain）
//   LINE：網站的按鈕跳到 LINE 登入頁（Callback URL 有登記；沒登記是 400 Invalid redirect_uri）
//   Email：建一個臨時帳號、從畫面登入、開 /watchlist 讀會員資料（Firebase token 經 /api/core 到業務中台），跑完刪掉
//   註冊、忘記密碼、密碼打錯、改密碼、登入失效（業務中台回 401）：都從畫面走。信件的請求在瀏覽器裡擋下，不會真的寄出
// 「既有帳號從畫面登入」與「註冊」分開驗：Firebase 開著信箱列舉保護時，舊的 FirebaseUI 把既有帳號帶去註冊（2026-12-28）
// Google、LINE 只走到輸入帳密為止（不碰任何人的帳密）；登入後的流程三種都一樣，Email 那條走完了。
// 會寫進那個網站的 Firebase 與業務中台（臨時帳號 check-login-<時間>@example.com），跑完用 DELETE /users/me 刪，刪不掉的會列出來。
// 臨時帳號要標成已驗證信箱（否則 UserEmailVerificationGate 擋住整站），用 gcloud 目前登入的身分呼叫 Firebase 管理 API。
//
// Run: pnpm login:check（BASE= 換伺服器，預設 Workers DEV）
import { chromium } from 'playwright'
import { execSync } from 'node:child_process'
import { signInWithEmail } from './sign-in.mjs'

const base = (process.env.BASE ?? 'https://oingg-web-nuxt-dev.oingg-web-nuxt.workers.dev').replace(/\/$/, '')
let failures = 0
const check = (ok, label, detail = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `（${detail}）` : ''}`); if (!ok) failures++ }

// 網站自己用的 Firebase 設定（跟著部署走，不另外設定）
const html = await (await fetch(base)).text()
const apiKey = html.match(/apiKey:"(AIza[^"]+)"/)?.[1]
const projectId = html.match(/projectId:"([^"]+)"/)?.[1]
if (!apiKey || !projectId) throw new Error(`${base} 的頁面裡找不到 Firebase 設定`)
// API 金鑰有網站限制：從 Node 呼叫要帶這個網站的 Referer
const firebase = async (path, body, init = {}) => {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/${path}${init.admin ? '' : `?key=${apiKey}`}`, {
    method: 'POST', headers: { 'content-type': 'application/json', referer: `${base}/`, ...init.headers }, body: JSON.stringify(body)
  })
  return { ok: response.ok, body: await response.json().catch(() => null) }
}

const account = { email: `check-login-${Date.now()}@example.com`, password: `Chk!${crypto.randomUUID()}` }
const signedUp = { email: `check-signup-${Date.now()}@example.com`, password: `Chk!${crypto.randomUUID()}` }
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const mails = []
await context.route(/accounts:sendOobCode/, (route) => {
  mails.push(route.request().postDataJSON())
  return route.fulfill({ json: { email: 'x@example.com' } })
})
const dialogOf = page => page.locator('.login-dialog')
const provider = (page, name) => dialogOf(page).getByRole('button', { name })
const signedInOn = page => page.locator('.user-menu-button__trigger').first().waitFor({ state: 'attached', timeout: 60000 }).then(() => true, () => false)
const signInButton = page => page.locator('button[title="登入"]:visible').first()
async function openLogin() {
  const page = await context.newPage()
  await page.goto(base, { waitUntil: 'networkidle', timeout: 120000 })
  // SSR 的按鈕在 hydration 之前點了沒反應
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
  await signInButton(page).click()
  await provider(page, '使用電子郵件登入').waitFor({ timeout: 30000 })
  return page
}
let created = false
// 送出失敗後：焦點回到要改的那一欄，那一欄標成無效、連著錯誤那句話（處理中的按鈕是停用的，焦點原本掉到頁面外）
const fieldState = page => page.evaluate(() => {
  const active = document.activeElement
  return { focus: active?.id, invalid: active?.getAttribute('aria-invalid'), says: document.getElementById(active?.getAttribute('aria-describedby') ?? '')?.textContent?.trim() ?? '' }
})

try {
  console.log(`登入檢查：${base}（Firebase ${projectId}）`)

  // Google：只看彈出視窗到哪裡
  {
    const page = await openLogin()
    const [popup] = await Promise.all([
      context.waitForEvent('page', { timeout: 20000 }).catch(() => null),
      provider(page, '使用 Google 帳號登入').click()
    ])
    await popup?.waitForURL(/accounts\.google\.com/, { timeout: 20000 }).catch(() => {})
    // 彈出視窗還沒跳轉時網址是空字串，new URL 會丟錯、後面的檢查就跑不到
    const reached = popup && URL.canParse(popup.url()) ? new URL(popup.url()).host : ''
    const uiError = (await dialogOf(page).getByRole('alert').allInnerTexts()).join(' ')
    check(reached === 'accounts.google.com', 'Google：彈出視窗到 Google 帳號選擇', reached || uiError || '沒有彈出視窗')
    await popup?.close()
    await page.close()
  }

  // LINE：網站的按鈕跳到 LINE，LINE 接受這個 callback 才會到登入頁
  {
    const page = await openLogin()
    await provider(page, '使用 LINE 帳號登入').click()
    await page.waitForURL(/access\.line\.me/, { timeout: 30000 }).catch(() => {})
    await page.waitForLoadState('networkidle')
    const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 80)
    check(page.url().startsWith('https://access.line.me/') && !/Bad Request/.test(text), 'LINE：到 LINE 登入頁', text)
    await page.close()
  }

  // Email：臨時帳號從畫面登入，再讀會員頁
  const signUp = await firebase('accounts:signUp', { ...account, returnSecureToken: true })
  if (!signUp.ok) throw new Error(`建立臨時帳號失敗：${signUp.body?.error?.message}`)
  created = true
  const adminToken = execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim()
  const verified = await firebase(`projects/${projectId}/accounts:update`, { localId: signUp.body.localId, emailVerified: true }, {
    admin: true, headers: { authorization: `Bearer ${adminToken}`, 'x-goog-user-project': projectId }
  })
  if (!verified.ok) throw new Error(`把臨時帳號標成已驗證失敗：${verified.body?.error?.message}`)

  const page = await openLogin()
  // 帶使用者 token 的 /api/core 回應（會員資料）
  const authed = []
  page.on('response', (response) => {
    if (response.url().startsWith(`${base}/api/core/`) && response.request().headers().authorization) authed.push(`${response.status()} ${new URL(response.url()).pathname}`)
  })
  const dialog = dialogOf(page)
  await provider(page, '使用電子郵件登入').click()
  await dialog.locator('input[name="email"]').fill(account.email)
  await dialog.locator('input[name="password"]').fill('wrong-password')
  await provider(page, /^登入$/).click()
  const wrong = await dialog.getByRole('alert').innerText({ timeout: 20000 }).catch(() => '')
  check(wrong.startsWith('電子郵件或密碼不對'), 'Email：密碼打錯說得出來', wrong)
  const back = await fieldState(page)
  check(back.focus === 'login-password' && back.invalid === 'true' && back.says === wrong, 'Email：密碼打錯後焦點回到密碼欄，錯誤連著那一欄', JSON.stringify(back))
  await provider(page, '忘記密碼').click()
  check(await dialog.locator('input[name="email"]').inputValue() === account.email, 'Email：忘記密碼帶著剛才的信箱')
  await provider(page, '寄重設密碼的信').click()
  await dialog.getByText('重設密碼的信已經寄出').waitFor({ timeout: 20000 }).catch(() => {})
  check(mails.at(-1)?.requestType === 'PASSWORD_RESET' && mails.at(-1).email === account.email, 'Email：忘記密碼有請 Firebase 寄信')
  await provider(page, '回到登入').click()
  await provider(page, '其他登入方式').click()
  await signInWithEmail(page, account.email, account.password).catch(() => {})
  const signedIn = await signedInOn(page)
  check(signedIn, 'Email：既有帳號從畫面登入後是登入狀態')
  await page.goto(`${base}/watchlist`, { waitUntil: 'networkidle', timeout: 120000 })
  const failed = authed.filter(line => !line.startsWith('2'))
  check(authed.length > 0 && failed.length === 0, 'Email：/watchlist 用登入的 token 讀到會員資料', failed.join('、') || `${authed.length} 次呼叫`)
  check(signedIn && await signInButton(page).count() === 0, 'Email：換頁後還是登入狀態')

  // 業務中台自己出問題（502、503）不是登入失效：不登出、不請人重新登入，只說系統暫時沒辦法（2026-12-28）
  for (const status of [502, 503]) {
    await page.route('**/api/core/**', route => route.request().headers().authorization
      ? route.fulfill({ status, contentType: 'application/problem+json', body: `{"status":${status},"title":"上游暫時無法使用","code":"upstream_unavailable"}` })
      : route.continue())
    await page.goto(`${base}/watchlist`, { waitUntil: 'networkidle', timeout: 120000 })
    const sorry = await page.getByText('我們的系統暫時').first().waitFor({ timeout: 30000 }).then(() => true, () => false)
    check(sorry && await page.getByRole('dialog', { name: '請重新登入' }).count() === 0 && await signInButton(page).count() === 0, `業務中台回 ${status}：說系統暫時沒辦法，還是登入狀態`)
    await page.unroute('**/api/core/**')
  }

  // 改密碼（2026-12-29 帳號頁才有）：另一台也登入著。改完這一台照樣能用，另一台重新整理就登出，舊密碼不能再登入
  {
    const other = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const otherPage = await other.newPage()
    await otherPage.goto(base, { waitUntil: 'networkidle', timeout: 120000 })
    await otherPage.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
    await signInButton(otherPage).click()
    await signInWithEmail(otherPage, account.email, account.password)
    await page.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 120000 })
    await page.getByRole('button', { name: '改密碼' }).click()
    const change = page.getByRole('dialog', { name: '改密碼' })
    const next = `Chk!${crypto.randomUUID()}`
    await change.getByLabel('目前的密碼').fill(account.password)
    await change.getByLabel('新密碼').fill(next)
    await change.getByRole('button', { name: '改密碼' }).click()
    const changed = await page.locator('.el-message', { hasText: '密碼改好了' }).waitFor({ timeout: 20000 }).then(() => true, () => false)
    const old = await firebase('accounts:signInWithPassword', { ...account, returnSecureToken: true })
    if (changed) account.password = next
    const renewed = await firebase('accounts:signInWithPassword', { ...account, returnSecureToken: true })
    check(changed && !old.ok && renewed.ok, '改密碼：從帳號頁改好，舊密碼不能登入、新密碼可以')
    authed.length = 0
    await page.goto(`${base}/watchlist`, { waitUntil: 'networkidle', timeout: 120000 })
    check(authed.length > 0 && authed.every(line => line.startsWith('2')) && await signInButton(page).count() === 0, '改密碼：這一台還是登入中，讀得到會員資料', `${authed.length} 次呼叫`)
    await otherPage.goto(`${base}/account`, { waitUntil: 'networkidle', timeout: 120000 })
    check(await signInButton(otherPage).waitFor({ timeout: 30000 }).then(() => true, () => false), '改密碼：另一台重新整理就登出')
    await other.close()
  }

  // 登入失效：業務中台不收這張憑證（撤銷過、換了 Firebase 專案）→ 說一聲、登出、重載後打開登入視窗
  const rejected = []
  await page.route('**/api/core/**', (route) => {
    if (!route.request().headers().authorization) return route.continue()
    rejected.push(route.request().url())
    return route.fulfill({ status: 401, contentType: 'application/problem+json', body: '{"status":401,"title":"憑證無效"}' })
  })
  await page.goto(`${base}/watchlist`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  const notice = page.getByRole('dialog', { name: '請重新登入' })
  const told = await notice.waitFor({ timeout: 30000 }).then(() => true, () => false)
  check(told && await notice.count() === 1, '登入失效：說「請重新登入」，好幾個請求只問一次', `${rejected.length} 次 401`)
  if (told) await notice.getByRole('button', { name: '重新登入' }).click()
  const reopened = await provider(page, '使用電子郵件登入').waitFor({ timeout: 60000 }).then(() => true, () => false)
  check(reopened && await signInButton(page).count() === 1, '登入失效：按下去之後是登出狀態，登入視窗開著')
  await page.unroute('**/api/core/**')
  await page.close()

  // 註冊：從畫面建立帳號，寄出驗證信；同一個信箱再註冊一次要說已經註冊過
  const signUpPage = await openLogin()
  const form = dialogOf(signUpPage)
  await provider(signUpPage, '使用電子郵件登入').click()
  await provider(signUpPage, /^註冊$/).click()
  await form.locator('input[name="email"]').fill(account.email)
  await form.locator('input[name="password"]').fill(signedUp.password)
  await provider(signUpPage, /^註冊$/).click()
  const taken = await form.getByRole('alert').innerText({ timeout: 20000 }).catch(() => '')
  check(taken.startsWith('這個電子郵件已經註冊過'), '註冊：用過的信箱說得出來', taken)
  check((await fieldState(signUpPage)).focus === 'login-email', '註冊：用過的信箱，焦點回到信箱那一欄')
  await form.locator('input[name="email"]').fill(signedUp.email)
  await provider(signUpPage, /^註冊$/).click()
  check(await signedInOn(signUpPage), '註冊：新帳號建立後是登入狀態')
  await signUpPage.waitForTimeout(1500)
  check(mails.at(-1)?.requestType === 'VERIFY_EMAIL', '註冊：有請 Firebase 寄驗證信')
  await signUpPage.close()
} finally {
  if (created) {
    // 刪掉臨時帳號：業務中台的資料與 Firebase 帳號（業務中台刪過 Firebase 的話，第二步回 USER_NOT_FOUND，不算錯）
    const signIn = await firebase('accounts:signInWithPassword', { ...account, returnSecureToken: true })
    const idToken = signIn.body?.idToken
    const removed = idToken && await fetch(`${base}/api/core/users/me`, { method: 'DELETE', headers: { authorization: `Bearer ${idToken}` } })
    if (idToken) await firebase('accounts:delete', { idToken })
    const gone = !(await firebase('accounts:signInWithPassword', { ...account, returnSecureToken: true })).ok
    // 從畫面註冊的那一個
    const second = await firebase('accounts:signInWithPassword', { ...signedUp, returnSecureToken: true })
    if (second.ok) {
      await fetch(`${base}/api/core/users/me`, { method: 'DELETE', headers: { authorization: `Bearer ${second.body.idToken}` } })
      await firebase('accounts:delete', { idToken: second.body.idToken })
      if ((await firebase('accounts:signInWithPassword', { ...signedUp, returnSecureToken: true })).ok) check(false, `清理：Firebase 還有 ${signedUp.email}`)
    }
    check(removed?.ok && gone, '清理：臨時帳號已刪除', removed?.ok ? (gone ? '' : `Firebase 還有 ${account.email}`) : `DELETE /users/me ${removed?.status ?? '沒有 token'}；${account.email}`)
  }
  await browser.close()
}
console.log(failures ? `${failures} FAILED` : 'ALL PASS')
process.exit(failures ? 1 : 0)
