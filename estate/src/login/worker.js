// 登入版的 /api/：轉給業務中台（它不收瀏覽器直接打）。只收會員這幾支；內容、標頭都不記，也不快取。公開的那一份沒有這個程式
import { GOOGLE_TOKEN_URL, idTokenNeedsRefresh, jwtExpiry, serviceAccountAssertion } from '../../../shared/utils/id-token.ts'
const ALLOWED = [['POST', /^auth\/line$/], ['GET POST', /^users\/me\/saved-home-clusters$/], ['DELETE', /^users\/me\/saved-home-clusters\/[\w-]{1,64}$/], ['GET PUT DELETE', /^users\/me\/home-search-preferences$/]]
const MOST = 10_240 // 業務中台一份條件最多 8 KB
const answer = (status, body, more) => new Response(body, { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', ...more } })
const problem = (status, code) => answer(status, JSON.stringify({ status, code }))

// 業務中台在 Cloud Run 上，要先有 Google 的身分才進得去（同 server/utils/business.ts）。只留值，不共用進行中的請求
let identity = ''
async function identityFor(env) {
  if (identity && !idTokenNeedsRefresh(jwtExpiry(identity), Date.now() / 1000)) return identity
  const assertion = await serviceAccountAssertion(JSON.parse(env.NUXT_GOOGLE_SERVICE_ACCOUNT_KEY), { target_audience: env.BUSINESS_AUDIENCE }, Date.now() / 1000)
  const r = await fetch(GOOGLE_TOKEN_URL, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }), signal: AbortSignal.timeout(5000) })
  if (!r.ok) throw new Error(`Google 的身分換不到：${r.status}`)
  return identity = (await r.json()).id_token
}
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname.replace(/^\/api\//, '')
    if (!ALLOWED.some(([methods, p]) => methods.split(' ').includes(request.method) && p.test(path))) return problem(404, 'not_found')
    if (+request.headers.get('content-length') > MOST) return problem(413, 'too_large')
    const body = ['POST', 'PUT'].includes(request.method) ? await request.arrayBuffer() : undefined; if (body?.byteLength > MOST) return problem(413, 'too_large')
    try {
      const headers = { 'x-oingg-nitro-key': env.NUXT_BUSINESS_NITRO_KEY }, pass = (to, value) => { if (value) headers[to] = value }
      pass('authorization', request.headers.get('authorization')); pass('content-type', body && 'application/json'); pass('x-oingg-client-ip', request.headers.get('cf-connecting-ip'))
      if (env.BUSINESS_AUDIENCE) headers['x-serverless-authorization'] = `Bearer ${await identityFor(env)}`
      const r = await fetch(`${env.BUSINESS_BASE}/${path}`, { method: request.method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(12_000) })
      return answer(r.status, [204, 304].includes(r.status) ? null : await r.text(), r.headers.has('retry-after') ? { 'retry-after': r.headers.get('retry-after') } : {})
    } catch (e) { console.error(`業務中台 ${e.name}`); return problem(e.name === 'TimeoutError' ? 504 : 502, 'upstream_unavailable') }
  }
}
