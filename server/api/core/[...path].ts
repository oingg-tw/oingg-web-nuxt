// /api/core/<業務中台的路徑> — 瀏覽器呼叫業務中台的唯一入口（2026-10-08，使用者要求瀏覽器的每一個
// 請求都改由 web-nuxt 伺服器層轉發）。原本瀏覽器有 81 處、36 個檔案直接打業務中台；部署後會被 CORS 與 Cloud Run IAM 擋住，業務中台的網址也
// 寫在 HTML 裡。現在瀏覽器只跟同網域的 Nitro 說話，業務中台的網址只在伺服器設定（runtimeConfig.businessBase）。
//
// 這條路由會經手個資（持股、交易、觀察清單、方案）。照 conductor〈Nuxt Nitro 全端架構下的個人資料保護〉：
//   - 不快取：不用 defineCachedFunction；帶登入的回應一律 Cache-Control: private, no-store
//   - 不記錄：不 log 任何標頭與 body（錯誤也只回狀態，不印請求內容）。例外是這裡自己擋下的請求：業務中台看不到它們，
//     所以記一行方法、路徑樣板與遮罩過的 IP（blocked，server/utils/http-error.ts 的 blockedRecord）
//   - 不留狀態：模組頂層沒有任何變數，每個請求自己的東西都在函式裡
//
// 刻意不套 server/utils/business.ts 的「最多 12 個並行」：那是為了 SSR 爬蟲一次展開很多請求設計的，套在使用者請求上會
// 讓全站排同一條隊。公開、可快取的少數 GET 仍走 /api/cached（有白名單與快取），兩者用途不同。
//
// 回應原樣轉回（狀態碼、problem+json 內容不改），前端 classifyApiError／businessErrorCode 照舊能讀；
// X-Request-Id、Retry-After、RateLimit-* 也轉回。逾時 12 秒：瀏覽器 15＞這裡 12＞業務中台等上游 10。

import type { H3Event } from 'h3'

const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
const PASSED_BACK = ['content-type', 'x-request-id', 'retry-after', 'ratelimit-limit', 'ratelimit-remaining', 'ratelimit-reset', 'ratelimit-policy', 'cache-control']

function problem(event: H3Event, status: number, title: string, code: string | null, detail: string) {
  setResponseStatus(event, status)
  setResponseHeader(event, 'content-type', 'application/problem+json')
  setResponseHeader(event, 'cache-control', 'no-store')
  const type = code ? `tag:oingg.com,2026:${code.toLowerCase().replace(/_/g, '-')}` : 'about:blank'
  return { type, title, status, detail, ...(code ? { code } : {}) }
}

// 使用者的 IP。Cloudflare Workers 上（2026-10-27）讀 cf-connecting-ip：Cloudflare 邊緣填的，使用者送來的同名標頭會被蓋掉。只在 Workers 上讀——
// 其他地方使用者自己就能填這個標頭；本機沒有代理，用連線的 IP
const clientIpOf = (event: H3Event) => (onWorkers ? getRequestHeader(event, 'cf-connecting-ip') : getRequestIP(event))

function blocked(event: H3Event, status: number, title: string, detail: string, reason: BlockedReason) {
  console.log(JSON.stringify(blockedRecord(event.method, event.path, status, reason, clientIpOf(event))))
  return problem(event, status, title, null, detail)
}

export default defineEventHandler(async (event) => {
  const method = event.method.toUpperCase()
  if (!METHODS.has(method)) return blocked(event, 405, 'Method Not Allowed', `不接受 ${method}`, 'method_not_allowed')

  // 只轉到業務中台根網址下：路徑只允許這些字元，任何 .. 與 . 都拒絕（. 到了上游會被 URL 正規化吃掉，下面的封鎖就被繞過）
  const path = getRouterParam(event, 'path') ?? ''
  const segments = path.split('/').filter(Boolean)
  if (!/^[A-Za-z0-9/_.-]+$/.test(path) || segments.some(segment => segment === '..' || segment === '.')) return blocked(event, 400, 'Bad Request', '不接受的路徑', 'path_invalid')
  // 業務中台只給 Nitro 的兩類（2026-11-09，資安盤點 M6）：這裡每個請求都帶 Nitro 金鑰，轉過去等於公開。openapi.json 列出全部端點
  //（含 /admin 與機器端點的標頭名稱），cold-starts/ 是冷啟動報告；網頁伺服器自己送冷啟動報告走 businessFetch，不經這裡。
  // /admin/* 也擋（同一天，使用者同意）：網頁從來不經這裡打 /admin，管理站有自己的代理；公開網站萬一有 XSS，也拿不到管理員的 token 去打
  if (['openapi.json', 'cold-starts', 'admin'].includes(segments[0] ?? '')) return blocked(event, 404, 'Not Found', '不接受的路徑', 'path_blocked')

  const authorization = getRequestHeader(event, 'authorization')
  const contentType = getRequestHeader(event, 'content-type')
  // 使用者的 IP，給業務中台第二階段「依 IP 限流未登入請求」用——它只在確認請求來自 Nitro 之後才採用這個標頭
  const clientIp = clientIpOf(event)

  const headers: Record<string, string> = {}
  if (authorization) headers.authorization = authorization
  if (contentType) headers['content-type'] = contentType
  if (clientIp) headers['x-oingg-client-ip'] = clientIp
  // 共享金鑰（業務中台只在金鑰相符時才相信上面那個 IP）與 Cloud Run IAM 的身分——見 server/utils/business.ts 的 businessAuthHeaders
  Object.assign(headers, await businessAuthHeaders())

  try {
    const body = method === 'GET' ? undefined : await readRawBody(event, false)
    // 冷啟動等待從真正送出才開始算（同 businessFetch），不含讀瀏覽器送來的內容
    const startedAt = performance.now()
    const response = await $fetch.raw<string>(`/${path}`, {
      baseURL: useRuntimeConfig(event).businessBase,
      method: method as 'GET',
      query: getQuery(event),
      headers,
      body,
      // 同 businessFetch：篩選的執行 23 秒，其他 12 秒
      timeout: businessTimeoutFor(path),
      retry: 0,
      ignoreResponseError: true,
      responseType: 'text'
    })
    noteBusinessCall(event, response.headers.get('server-timing'), startedAt, performance.now(), response._data ?? '')
    if (isServiceGone(response.status, response.headers.get('content-type'))) throw serviceGoneError(`/${path}`)
    setResponseStatus(event, response.status, response.statusText)
    // 上游的 5xx 原樣轉回；原因給 server/plugins/http-errors.ts 記
    if (response.status >= 500) event.context.httpErrorReason = response.status === 504 ? 'upstream_timeout' : 'upstream_error'
    for (const name of PASSED_BACK) {
      const value = response.headers.get(name)
      if (value) setResponseHeader(event, name, value)
    }
    if (authorization) setResponseHeader(event, 'cache-control', 'private, no-store')
    return response._data ?? null
  } catch (error) {
    // 沒拿到回應：逾時或連不上。用跟業務中台相同的代碼，前端的分類照常
    const reason = upstreamFailureReason(error)
    event.context.httpErrorReason = reason
    event.context.httpErrorDetail = failureDetail(error)
    return reason === 'upstream_timeout'
      ? problem(event, 504, 'Gateway Timeout', 'UPSTREAM_TIMEOUT', '很抱歉，我們的系統暫時沒有回應，請稍後再試')
      : problem(event, 502, 'Bad Gateway', 'UPSTREAM_UNAVAILABLE', '很抱歉，我們的系統暫時有狀況，請稍後再試')
  }
})
