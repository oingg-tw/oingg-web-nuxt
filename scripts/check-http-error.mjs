// The one runnable check for server/utils/http-error.ts: the 5xx reason codes and route templates the
// http_errors log-based metric groups by, and how long the server layer waits for 業務中台 (businessTimeoutFor). Pure, no network.
//
// Run: node scripts/check-http-error.mjs
import { blockedRecord, failureDetail, isServiceGone, isUpstreamFetchFailure, maskIp, partialFailureRecord, routeTemplate, serviceGoneError, upstreamFailureReason } from '../server/utils/http-error.ts'
import { businessTimeoutFor } from '../server/utils/business.ts'

let failures = 0
const assert = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }

assert(routeTemplate('/share/fi6Sdh1VguMLrRQQpa14WA') === '/share/:id', '分享連結的 token 換成 :id')
assert(routeTemplate('/stock/2330/pe-ratio') === '/stock/:id/pe-ratio', '股票代號換成 :id，固定的段留著')
assert(routeTemplate('/api/core/stocks/ex-dividend-calendar?month=2026-10') === '/api/core/stocks/ex-dividend-calendar', '查詢字串拿掉')
assert(routeTemplate('/') === '/', '首頁')
assert(routeTemplate('/share/AbcdefghIjklmnopQrstuv') === '/share/:id', '沒有數字的 token（大小寫混合的長亂碼）也換')
assert(routeTemplate('/etf/00679b/expenses') === '/etf/:id/expenses', 'ETF 代號（帶字母）也換')

assert(upstreamFailureReason({ name: 'FetchError', message: '[GET] "/x": <no response> The operation was aborted due to timeout' }) === 'upstream_timeout', '我們等不到＝逾時')
assert(upstreamFailureReason({ name: 'FetchError', statusCode: 504 }) === 'upstream_timeout', '上游自己回 504 也是逾時')
assert(upstreamFailureReason({ name: 'FetchError', statusCode: 500 }) === 'upstream_error', '上游回其他 5xx')
assert(upstreamFailureReason({ name: 'FetchError', statusCode: 400 }) === 'upstream_rejected', '上游回 4xx：網站問錯，不是上游壞了')
assert(upstreamFailureReason({ name: 'FetchError', message: 'fetch failed' }) === 'upstream_unreachable', '沒有回應、不是逾時＝連不上')

assert(isUpstreamFetchFailure({ name: 'TypeError', message: 'fetch failed' }), 'h3 包裝後留下的 fetch failed 認得出來')
assert(isUpstreamFetchFailure({ name: 'TimeoutError', message: 'The operation was aborted due to timeout' }), '逾時的 TimeoutError 認得出來')
assert(upstreamFailureReason({ name: 'TimeoutError', message: 'The operation was aborted due to timeout' }) === 'upstream_timeout', 'TimeoutError 算逾時')
assert(!isUpstreamFetchFailure({ name: 'TypeError', message: "Cannot read properties of null (reading 'x')" }), '程式自己的 TypeError 不算上游')

// 服務停掉時的空 404（2026-12-22 停機演練）不是「沒有資料」
assert(isServiceGone(404, null) && isServiceGone(404, 'text/html; charset=UTF-8'), '沒有 problem+json 的 404＝服務停了')
assert(!isServiceGone(404, 'application/problem+json; charset=utf-8') && !isServiceGone(200, 'application/json') && !isServiceGone(204, null), '業務中台自己的 404 與正常回應不算')
const gone = serviceGoneError('/stocks/2330/holders')
assert(upstreamFailureReason(gone) === 'upstream_unreachable' && isUpstreamFetchFailure(gone), '服務停了記成連不上')
assert(partialFailureRecord('/api/stock/2330/holders', gone)?.upstream === '/stocks/:id/holders', '被吞掉時照樣留下紀錄，不會當成沒有資料')

// 失敗的原文（2026-12-02）：取錯誤鏈最裡面那一環；網址（可能帶查詢字串）與夾數字的長亂碼不進紀錄
const lost = new TypeError('Network connection lost.')
assert(failureDetail({ name: 'FetchError', message: '[GET] "https://run.example/stocks/2330/daily-price-history?from=2016-12-01": <no response> Network connection lost.', cause: lost }) === 'TypeError: Network connection lost.', 'ofetch 包著的斷線：記最裡面那一環')
const bare = failureDetail({ name: 'FetchError', message: '[POST] "https://run.example/portfolios?portfolioId=p-9": <no response> fetch failed' })
assert(bare === 'FetchError: <no response> fetch failed' && !bare.includes('portfolioId'), `沒有 cause 的 ofetch 錯誤：網址與查詢字串拿掉（${bare}）`)
assert(failureDetail(new Error('share fi6Sdh1VguMLrRQQpa14WAxyz not found at https://x.example/a?b=1')) === 'Error: share <id> not found at <url>', '分享 token 與網址遮掉')
assert(failureDetail(new Error('ERR_STREAM_PREMATURE_CLOSE')) === 'Error: ERR_STREAM_PREMATURE_CLOSE', '沒有數字的錯誤代碼留著')
assert(failureDetail(new Error('x'.repeat(400))).length === 160, '最多 160 字')
const loop = { name: 'Error', message: 'loop' }
loop.cause = loop
assert(failureDetail(loop) === 'Error: loop', '循環的 cause 不會卡住')
assert(failureDetail(null) === null && failureDetail({}) === null, '沒有錯誤就沒有原文')

// /api/core 自己擋下的請求（http_blocked）。遮罩的案例照抄業務中台 mask_ip 的測試，兩邊寫出來要一樣
assert(maskIp('1.2.3.4') === '1.2.3.0', 'IPv4 抹掉最後一段')
assert(maskIp('::ffff:1.2.3.4') === '::ffff:1.2.3.0', 'IPv4 對映的 IPv6 也只抹最後一段')
assert(maskIp('2001:db8::1') === '2001:db8:0:0::', 'IPv6 縮寫展開後留前 64 位元')
assert(maskIp('2001:db8:1:2:3:4:5:6') === '2001:db8:1:2::', 'IPv6 完整寫法留前 64 位元')
assert(maskIp('unknown') === '?', '不是 IP 就是 ?')
const blockedLine = JSON.stringify(blockedRecord('GET', '/api/core/admin/users?token=abc123', 404, 'path_blocked', '203.0.113.45'))
const blockedRow = JSON.parse(blockedLine)
assert(blockedRow.event === 'http_blocked' && blockedRow.reason === 'path_blocked' && blockedRow.httpRequest.status === 404, '擋下的紀錄：event、原因、狀態碼')
assert(blockedRow.route === '/api/core/admin/users' && !blockedLine.includes('abc123'), '只記路徑樣板，查詢字串不進紀錄')
assert(blockedRow.httpRequest.remoteIp === '203.0.113.0' && !blockedLine.includes('113.45'), 'IP 遮罩過才進紀錄')
assert(blockedRecord('TRACE', '/api/core/x', 405, 'method_not_allowed', undefined).httpRequest.remoteIp === null, '拿不到 IP 記 null')
assert(blockedRecord('GET', `/api/core/${'a'.repeat(500)}`, 400, 'path_invalid', null).route.length === 200, '超長路徑截到 200 字')

// server/plugins/http-errors.ts 哪些錯誤算回給使用者的 5xx：Nitro 快取的背景更新失敗也會呼叫 error hook（tags ['cache']），
// 那時使用者拿到的是舊值的 200
const hooks = {}
Object.assign(globalThis, { defineNitroPlugin: setup => setup, getResponseStatus: () => 200, routeTemplate, isUpstreamFetchFailure, upstreamFailureReason, failureDetail })
;(await import('../server/plugins/http-errors.ts')).default({ hooks: { hook: (name, handler) => { hooks[name] = handler } } })
const written = []
const realLog = console.log
console.log = line => written.push(line)
const request = () => ({ path: '/api/cached/stocks/preferred-stocks', method: 'GET', context: {} })
hooks.error({ name: 'FetchError', statusCode: 504 }, { event: request(), tags: ['cache'] })
const afterCache = written.length
hooks.error({ name: 'FetchError', statusCode: 504 }, { event: request(), tags: ['request'] })
// 路由記的原文與等業務中台的時間（/api/cached 丟的 createError 沒帶原本的錯誤，原文是路由自己記在請求上的）
const routed = { ...request(), context: { httpErrorReason: 'upstream_unreachable', httpErrorDetail: 'TypeError: Network connection lost.', businessWaits: [[100, 2500.4], [3000, 3100]] } }
hooks.error({ name: 'H3Error', statusCode: 502, message: '業務中台 request failed' }, { event: routed, tags: ['request'] })
const routedRow = JSON.parse(written.at(-1))
// 沒打到業務中台（例如換 Google 身分就失敗）：沒有等待時間，原文從錯誤鏈拿
hooks.error({ statusCode: 502, unhandled: true, cause: new TypeError('fetch failed') }, { event: request(), tags: ['request'] })
const chainRow = JSON.parse(written.at(-1))
console.log = realLog
assert(afterCache === 0, '快取背景更新失敗（舊值照樣回了 200）不記')
assert(written.length === afterCache + 3 && JSON.parse(written[afterCache]).reason === 'upstream_timeout', '處理器丟出來的上游 504 照記')
assert(routedRow.detail === 'TypeError: Network connection lost.' && routedRow.upstreamWaitMs === 2400, `路由記的原文，等最久的一支 2400 ms（${routedRow.detail}／${routedRow.upstreamWaitMs}）`)
assert(chainRow.reason === 'upstream_unreachable' && chainRow.detail === 'TypeError: fetch failed' && !('upstreamWaitMs' in chainRow), '沒打到業務中台：沒有 upstreamWaitMs，原文從錯誤鏈拿')

// 篩選的執行等 23 秒，比業務中台等數據中台的 20 秒長（2026-12-03，作法 2）；其他照舊 12 秒。/api/core 的路徑沒有開頭的斜線
assert(['/screener', 'screener', 'screener/presets/abc-123/run', '/screener/templates/t1/run'].every(path => businessTimeoutFor(path) === 23_000), '篩選的執行（POST /screener、篩選組合與範本的 run）等 23 秒')
assert(['/screener/templates', 'screener/presets/abc', 'screener/presets/abc/run/x', '/screener/filters', '/stocks/2330', '/etf-screener'].every(path => businessTimeoutFor(path) === 12_000), '其他請求照舊 12 秒')

// 吞掉的失敗（settle）：404 不記；上游回錯記下業務中台的路徑樣板（沒有查詢字串）；逾時沒有狀態碼；程式自己的例外是 app_error
assert(partialFailureRecord('/api/etf/0050', { statusCode: 404, request: '/etfs/0050/distributions' }) === null, '404 是沒有這份資料，不記')
const upstream503 = partialFailureRecord('/api/stock/2330/metric?slug=roe', Object.assign(new Error('[GET] "/stocks/2330/cyclicality-breakdown?x=1": 503 Service Unavailable'), { name: 'FetchError', statusCode: 503, request: '/stocks/2330/cyclicality-breakdown?x=1' }))
assert(upstream503?.event === 'partial_failure' && upstream503.route === '/api/stock/:id/metric' && upstream503.upstream === '/stocks/:id/cyclicality-breakdown' && upstream503.reason === 'upstream_error' && upstream503.status === 503, '上游 503：route、upstream 是樣板，reason upstream_error')
assert(upstream503?.message.startsWith('[partialFailure] /api/stock/:id/metric：') && !upstream503.detail.includes('?x=1'), 'message 固定開頭，detail 不帶網址與查詢字串')
const rejected = partialFailureRecord('/api/stock/2482/metric?slug=pe-ratio', Object.assign(new Error('[GET] "/stocks/2482/metrics-history?metricCodes=peRatio&timeframe=Q": 400 Bad Request'), { name: 'FetchError', statusCode: 400, request: '/stocks/2482/metrics-history?metricCodes=peRatio&timeframe=Q' }))
assert(rejected?.reason === 'upstream_rejected' && rejected.status === 400, '吞掉的上游 400：upstream_rejected')
const timeout = partialFailureRecord('/api/etf/0050', Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }))
assert(timeout?.reason === 'upstream_timeout' && !('status' in timeout), '逾時：upstream_timeout，沒有 status')
assert(partialFailureRecord('/api/stock/2330/logo', { statusCode: 503, request: 'https://storage.example.com/logos/manifest.json' })?.upstream === '/logos/manifest.json', '完整網址只留路徑，不記主機')
assert(partialFailureRecord('/api/etf/0050', new TypeError("Cannot read properties of undefined (reading 'entries')"))?.reason === 'app_error', '程式自己的例外：app_error')

console.log(failures ? `\n${failures} 項失敗` : '\n全部通過')
process.exitCode = failures ? 1 : 0
