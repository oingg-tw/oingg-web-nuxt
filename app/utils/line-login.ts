// LINE 登入（2026-10-18，使用者：「避免 webview 的坑是主要目的」）。不走 Firebase 的 popup／redirect——那兩條在 LINE 內建瀏覽器
// 會失敗（Google 擋嵌入式 WebView、redirect 跨網域的 sessionStorage 讀不到）。改成一般的網頁跳轉：LINE Login 導回我們自己網域的
// /auth/line，業務中台用 channel secret 換 token、驗過之後發 Firebase custom token，前端 signInWithCustomToken（只是一次 API 呼叫）。
// LINE 內建瀏覽器打開登入網址會自動登入，不必輸入帳密。
//
// state／nonce 存在 localStorage（2026-12-02，使用者在手機上：「點選重新改用LINE登入，會直接跳回LOGIN Successful但是還是回到這次登入
// 已失效」）：手機瀏覽器裝了 LINE App 時，LINE 切到 App 自動登入，再用新分頁打開 /auth/line。原本存在 sessionStorage（一個分頁一份），
// 新分頁讀不到就當失效；重試又走一次 App，一直循環。localStorage 同一個瀏覽器的分頁共用；換了瀏覽器（例如 iOS 從 Chrome 開始、
// 回到預設的 Safari，或回到 LINE 的內建瀏覽器）還是讀不到。自動登入本身也會失敗：LINE 說那時一樣帶 code 與 state 回來，但 state
// 對不上、code 不能用，重試要加 disable_auto_login=true，不然會一直失敗
//（https://developers.line.biz/en/docs/line-login/how-to-handle-auto-login-failure/）。所以回呼頁「接不上」那一種的重試關掉自動登入：
// 留在同一個分頁、在 LINE 的網頁登入（這個瀏覽器登入過 LINE 就按一下繼續，沒有就輸入 LINE 的帳號密碼）。
const STORAGE_KEY = 'line-login'

export const lineRedirectUri = () => `${location.origin}/auth/line`

// LINE 的內建瀏覽器（使用者代理有「Line/版本」）：Google 登入在這裡一定失敗
export const isLineInAppBrowser = () => import.meta.client && / Line\//.test(navigator.userAgent)

// intent（2026-10-20 帳號綁定）：login＝登入；link＝已登入 Google／email 的人把這個 LINE 綁到目前的帳號（回來時不重新登入，
// 改打 POST /auth/line/link）。跟 state 存在一起，回呼頁照它分流——redirect_uri 不變，LINE 後台不用多登記網址。
// 不拿 email（使用者 2026-10-20 聽完風險後決定不做 email 自動對應：LINE 不保證 email 驗證過，有人在自己的 LINE 填別人的 Gmail
// 就能進到對方帳號）。連到既有帳號只靠主動綁定
export type LineIntent = 'login' | 'link'

// state／nonce 不用 crypto.randomUUID（2026-12-13）：它要 iOS 15.4 起，LINE 內建瀏覽器用的是系統的 WebKit，更舊的 iPhone 按 LINE
// 登入會丟錯、什麼都沒發生。16 bytes 寫成 32 個十六進位字（業務中台要 nonce 至少 16 字）
const randomToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')

// retry：回呼頁「接不上」之後的重試，關掉 LINE 的自動登入（見上）
export function startLineLogin(returnTo: string, intent: LineIntent = 'login', retry = false) {
  const state = randomToken()
  const nonce = randomToken()
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, nonce, returnTo, intent }))
  const url = new URL('https://access.line.me/oauth2/v2.1/authorize')
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: useRuntimeConfig().public.lineLoginChannelId,
    redirect_uri: lineRedirectUri(),
    state,
    nonce,
    scope: 'openid profile',
    ...(retry ? { disable_auto_login: 'true' } : {})
  }).toString()
  location.assign(url.href)
}

// 讀出並刪掉（一次用）。回來的 state 對不上就當沒有、也不刪：分頁共用一份，別的分頁的舊回呼不能清掉這一次進行中的登入。
// returnTo 只接受站內路徑（不接受 //別的網域）
export function takeLineLogin(state: unknown): { nonce: string; returnTo: string; intent: LineIntent } | null {
  let pending: { state?: string; nonce?: string; returnTo?: string; intent?: string } | null = null
  try {
    pending = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
  } catch {
    return null
  }
  if (!pending?.nonce || !pending.state || pending.state !== state) return null
  localStorage.removeItem(STORAGE_KEY)
  const returnTo = pending.returnTo?.startsWith('/') && !pending.returnTo.startsWith('//') && !pending.returnTo.startsWith('/auth/') ? pending.returnTo : '/'
  // 舊格式（沒有 intent）與不認得的值一律當登入
  return { nonce: pending.nonce, returnTo, intent: pending.intent === 'link' ? 'link' : 'login' }
}
