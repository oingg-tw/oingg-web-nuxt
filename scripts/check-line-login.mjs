// The one runnable check for app/utils/line-login.ts. takeLineLogin: the state must match, it is single-use, a stale
// callback doesn't clear a login in progress, and returnTo never leaves the site (open redirect). startLineLogin: the
// retry after a callback that didn't match turns LINE's auto login off, and it works without crypto.randomUUID (iOS < 15.4).
// Pure, no network, no browser.
//
// Run: node scripts/check-line-login.mjs
const store = new Map()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) }
})
let assigned = null
Object.defineProperty(globalThis, 'location', { configurable: true, value: { origin: 'https://site.example', assign: (url) => { assigned = new URL(url) } } })
globalThis.useRuntimeConfig = () => ({ public: { lineLoginChannelId: 'channel-1' } })
const { takeLineLogin, startLineLogin } = await import('../app/utils/line-login.ts')

let failures = 0
const assert = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }
const pending = returnTo => store.set('line-login', JSON.stringify({ state: 's1', nonce: 'n'.repeat(36), returnTo }))

pending('/stock/2330?tab=1')
assert(takeLineLogin('s1')?.returnTo === '/stock/2330?tab=1', '站內路徑原樣回去')
assert(takeLineLogin('s1') === null, '只能用一次')
pending('/x')
assert(takeLineLogin('other') === null, 'state 不符就不算')
assert(takeLineLogin('s1')?.returnTo === '/x', 'state 不符不清掉：分頁共用一份，別的分頁的舊回呼不能清掉進行中的登入')
for (const evil of ['//evil.example', 'https://evil.example', '/auth/line?code=x', '', undefined]) {
  pending(evil)
  assert(takeLineLogin('s1')?.returnTo === '/', `不接受 ${JSON.stringify(evil)}，改回首頁`)
}
// 綁定（2026-10-20）：intent 原樣帶回；舊格式（沒有 intent）與不認得的值當成登入
store.set('line-login', JSON.stringify({ state: 's1', nonce: 'n'.repeat(36), returnTo: '/account', intent: 'link' }))
assert(takeLineLogin('s1')?.intent === 'link', 'intent link 原樣帶回')
pending('/x')
assert(takeLineLogin('s1')?.intent === 'login', '舊格式沒有 intent，當成登入')
store.set('line-login', JSON.stringify({ state: 's1', nonce: 'n'.repeat(36), returnTo: '/x', intent: 'admin' }))
assert(takeLineLogin('s1')?.intent === 'login', '不認得的 intent 當成登入')
store.set('line-login', '{broken')
assert(takeLineLogin('s1') === null, '存的內容壞掉不丟錯')
// 重試關掉 LINE 的自動登入（2026-12-02，手機上 LINE App 自動登入接不上，重試又走 App、一直循環）：第一次照舊自動登入，
// 回呼頁「接不上」之後的重試帶 disable_auto_login=true
startLineLogin('/account', 'link')
const first = assigned
assert(`${first.origin}${first.pathname}` === 'https://access.line.me/oauth2/v2.1/authorize' && !first.searchParams.has('disable_auto_login'), '第一次照舊用 LINE 的自動登入')
assert(first.searchParams.get('redirect_uri') === 'https://site.example/auth/line' && first.searchParams.get('scope') === 'openid profile', 'redirect_uri 與 scope 不變')
const taken = takeLineLogin(first.searchParams.get('state'))
assert(taken?.intent === 'link' && taken.returnTo === '/account' && taken.nonce === first.searchParams.get('nonce'), '回來的 state 對得上：intent、returnTo、nonce 原樣帶回')
startLineLogin('/', 'login', true)
assert(assigned.searchParams.get('disable_auto_login') === 'true', '重試帶 disable_auto_login=true')
// 舊 iPhone（2026-12-13，有人在 LINE 裡掃 QR 碼登入失敗）：iOS 15.4 以前沒有 crypto.randomUUID，LINE 內建瀏覽器用的是系統的 WebKit
const webcrypto = globalThis.crypto
Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues: array => webcrypto.getRandomValues(array) } })
assigned = null
let threw = null
try { startLineLogin('/stock/2330') } catch (error) { threw = error }
const [oldState, oldNonce] = ['state', 'nonce'].map(key => assigned?.searchParams.get(key) ?? '')
assert(!threw && /^[0-9a-f]{32}$/.test(oldState) && /^[0-9a-f]{32}$/.test(oldNonce) && oldState !== oldNonce, `沒有 crypto.randomUUID 也跳得到 LINE：state、nonce 各 32 個十六進位字（業務中台要 nonce 至少 16 字）${threw ? `；丟錯 ${threw.message}` : ''}`)

if (failures) {
  console.log(`\n${failures} 項失敗`)
  process.exit(1)
}
console.log('\n全部通過')
