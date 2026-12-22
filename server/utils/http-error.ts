// 5xx 的原因代碼與路徑樣板（2026-10-21，管理站「排程與服務」頁要依原因、路徑列出 web-nuxt 的 5xx；使用者：「503 x 3」看不出原因）。
// 寫紀錄的是 server/plugins/http-errors.ts，GCP 的 log-based metric http_errors 從那一行數。零 import：scripts/check-http-error.mjs 直接載入。
//
// 原因代碼（管理站照這幾個字分組，改了要通知它）：
//   upstream_timeout     業務中台逾時：我們等不到（12 秒），或它自己回 504
//   upstream_unreachable 連不上業務中台（沒有回應）
//   upstream_error       業務中台回了 504 以外的 5xx
//   upstream_rejected    業務中台回了 4xx：它沒壞，是網站問了它不接受的東西（多半是網站的請求寫錯；2026-12-20 起，之前算 upstream_error）
//   upstream_failed      讀上游失敗，但細節在中途被吞掉了（hub 的快取函式讀不到就回 null，路由再丟 503）
//   app_error            我們自己的程式沒接住的例外
// Cloud Run 平台自己回的（例如縮到 0 後「no available instance」）不會進到程式，指標裡那幾筆沒有 reason。
export type HttpErrorReason = 'upstream_timeout' | 'upstream_unreachable' | 'upstream_error' | 'upstream_rejected' | 'upstream_failed' | 'app_error'

// 打業務中台失敗時的原因：ofetch 的 FetchError（逾時沒有狀態碼、上游回錯有狀態碼）
export function upstreamFailureReason(error: unknown): 'upstream_timeout' | 'upstream_unreachable' | 'upstream_error' | 'upstream_rejected' {
  const e = (error ?? {}) as { name?: string; message?: string; statusCode?: number; status?: number }
  const status = e.statusCode ?? e.status
  if (status === 504 || /timeout|timed out|aborted/i.test(`${e.name ?? ''} ${e.message ?? ''}`)) return 'upstream_timeout'
  if (status && status < 500) return 'upstream_rejected'
  return status ? 'upstream_error' : 'upstream_unreachable'
}

// 業務中台的服務被停掉時，Google 的前端直接回一個空的 404（2026-12-22 停機演練），看起來跟「沒有這份資料」一樣。業務中台自己的
// 404 一定是 application/problem+json，所以不是這個格式的 404 當成連不上
export const isServiceGone = (status: number, contentType: string | null) => status === 404 && !contentType?.startsWith('application/problem+json')

// 丟的錯誤跟真的連不上長一樣（FetchError、沒有狀態碼），原因代碼、快取、讀取失敗的處理都走同一條路
export const serviceGoneError = (request: string) => Object.assign(new Error('404 without problem+json: service stopped'), { name: 'FetchError', request })

// 失敗的原文（2026-12-02，管理站問 12-01 20:55 那 5 筆 502 upstream_unreachable 是什麼，紀錄只有原因代碼，分不出斷線、讀內文時斷掉
// 還是別的）：錯誤鏈最裡面那一環的「名稱: 訊息」。ofetch 的訊息開頭是「[GET] "網址": 」，網址可能帶查詢字串（/api/core 經手個資），
// 一律拿掉；夾著數字的長亂碼（分享 token、id）也遮掉；最多 160 字
export function failureDetail(error: unknown): string | null {
  let e = error as { name?: string; message?: string; cause?: unknown } | null | undefined
  for (let depth = 0; e?.cause && depth < 8; depth++) e = e.cause as typeof e
  if (!e || (!e.name && !e.message)) return null
  return `${e.name ?? 'Error'}${e.message ? `: ${e.message}` : ''}`
    .replace(/\[[A-Z]+\]\s*"[^"]*":\s*/g, '')
    .replace(/https?:\/\/\S+/g, '<url>')
    .replace(/(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{24,}/g, '<id>')
    .slice(0, 160)
}

// 錯誤鏈上的這一環是不是「打上游失敗」。h3 把沒接住的例外包成 H3Error 時，cause 會跳過 FetchError 本身、直接接到它底下的
// TypeError('fetch failed')（連不上）或 TimeoutError（逾時）——2026-10-21 實測；上游回了錯誤狀態的 FetchError 沒有 cause，會留在鏈上
export function isUpstreamFetchFailure(error: unknown): boolean {
  const e = (error ?? {}) as { name?: string; message?: string }
  return e.name === 'FetchError' || e.name === 'TimeoutError' || e.name === 'AbortError' || (e.name === 'TypeError' && e.message === 'fetch failed')
}

// /api/core 自己擋下、不會到業務中台的請求（2026-11-15 紫隊演練招 4：打 /api/core/admin… 的 30 筆業務中台一筆都沒有，只有 web 這層
// 看得到；使用者：「兩個都按照建議」）。server/api/core/[...path].ts 每擋一筆寫一行 event: http_blocked，不算進 5xx 的 http_error。
// 原因代碼（管理站照這幾個字分組，改了要通知它）：
//   method_not_allowed  不是 GET／POST／PUT／PATCH／DELETE（405）
//   path_invalid        路徑有不接受的字元，或有 . 與 .. 段（400）
//   path_blocked        只給 Nitro 的 openapi.json、cold-starts/、admin/（404）
// 網站頁面的 404（/.env、/wp-login.php 這類掃描）不記：使用者只要 API 轉送自己擋下的，頁面 404 量大，一般打錯網址也會進來。
export type BlockedReason = 'method_not_allowed' | 'path_invalid' | 'path_blocked'

export function blockedRecord(method: string, path: string, status: number, reason: BlockedReason, ip: string | null | undefined) {
  // 截到 200 字：路徑是請求的人自己寫的，不讓一個超長路徑塞爆一行
  const route = routeTemplate(path).slice(0, 200)
  return { severity: 'WARNING', message: `http_blocked ${status} ${route} ${reason}`, event: 'http_blocked', route, reason, httpRequest: { requestMethod: method, status, remoteIp: ip ? maskIp(ip) : null } }
}

// 讀不到、但回應照樣是 200 的那一段（2026-12-19，管理站轉來、使用者同意的「安靜錯誤」盤點；公開觀測站 be560e4e 的做法）：
// settle() 把失敗換成 null，頁面那一塊變空白，不會有 5xx，原本也不留紀錄。每次寫一行 event: partial_failure，message 用固定開頭
// [partialFailure]；upstream 是讀失敗的那支業務中台路徑（樣板，沒有主機與查詢字串）。404 是「沒有這份資料」的正常答案，不記。
// 欄位名稱是管理站讀的（event、route、upstream、reason），改之前先告訴 oingg-admin-vue
export function partialFailureRecord(path: string, error: unknown) {
  const e = (error ?? {}) as { statusCode?: number; status?: number; request?: unknown }
  const status = e.statusCode ?? e.status
  if (status === 404) return null
  const route = routeTemplate(path).slice(0, 200)
  const upstream = typeof e.request === 'string' ? routeTemplate(e.request.replace(/^https?:\/\/[^/]+/, '')).slice(0, 200) : null
  const reason = status || isUpstreamFetchFailure(error) ? upstreamFailureReason(error) : 'app_error'
  const detail = failureDetail(error)
  return { severity: 'WARNING', message: `[partialFailure] ${route}：${upstream ?? '讀取'} ${reason}`, event: 'partial_failure', route, ...(upstream ? { upstream } : {}), reason, ...(status ? { status } : {}), ...(detail ? { detail } : {}) }
}

// IP 去識別化，跟業務中台的 mask_ip 一樣（oingg-business-rust crates/http/src/client_identity.rs）：IPv4 抹掉最後一段、
// IPv6 只留前 64 位元，同一個來源在兩邊的紀錄對得起來；完整 IP 不寫進紀錄
export function maskIp(ip: string): string {
  const v4Prefix = (s: string) => (/^\d{1,3}(\.\d{1,3}){3}$/.test(s) ? s.slice(0, s.lastIndexOf('.')) : null)
  const v4 = v4Prefix(ip)
  if (v4) return `${v4}.0`
  const lastColon = ip.lastIndexOf(':')
  if (lastColon < 0) return '?'
  const mapped = v4Prefix(ip.slice(lastColon + 1))
  if (mapped) return `${ip.slice(0, lastColon + 1)}${mapped}.0`
  const [left = '', right] = ip.split('::')
  const groups = left ? left.split(':') : []
  if (right !== undefined) {
    const tail = right ? right.split(':') : []
    groups.push(...Array.from({ length: Math.max(0, 8 - groups.length - tail.length) }, () => '0'), ...tail)
  }
  return `${groups.slice(0, 4).join(':')}::`
}

// 路徑樣板：去掉查詢字串，帶數字或大小寫混合的長亂碼（分享 token）換成 :id（/stock/2330/pe-ratio → /stock/:id/pe-ratio、/share/<token> → /share/:id），
// 免得每個代號各自成一條時間序列。
// ponytail: 靠「有沒有數字」猜參數；哪天有固定的路徑段本身帶數字（例如 top10），它也會變 :id——那時改成讀 router 的路由樣板。
export function routeTemplate(path: string): string {
  const pathname = path.split('?')[0] || '/'
  return pathname.split('/').map(segment => (/\d/.test(segment) || (segment.length >= 16 && /[A-Z]/.test(segment) && /[a-z]/.test(segment)) ? ':id' : segment)).join('/')
}
