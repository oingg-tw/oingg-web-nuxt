// 登入版的檢查：登入、收藏、記住條件整個走一遍。登入（Firebase）與業務中台都是假的，不連外面。用法：node estate/build.mjs && node estate/build.mjs login && node estate/check-login.mjs
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import worker from './worker.js'
const at = f => new URL(f, import.meta.url), read = f => readFileSync(at(f), 'utf8'), SHOTS = process.env.SHOTS

// 1. 公開的那一份沒有任何登入的東西
for (const f of ['member.js', 'member.css', 'firebase-app.js', 'firebase-auth.js', 'auth/line.html']) assert(!existsSync(at('dist/home/' + f)) && !existsSync(at('dist/rent/' + f)), `公開版不該有 ${f}`)
for (const f of ['home/index.html', 'rent/index.html', 'home/new-taipei/banqiao.html']) assert(!/member|登入之後|class="mine"/.test(read('dist/' + f)) && read('dist/' + f).includes('不用登入，也沒有 Cookie'), f)
assert(read('dist/home/app.js').includes('const member = null') && !read('dist/home/_headers').includes('google'))

// 2. 轉接的程式：只收會員那幾支，太大的不收，標頭只帶該帶的，回應不快取
{ const real = globalThis.fetch, sent = []; let next = () => new Response('{"a":1}', { status: 200, headers: { 'set-cookie': 'x=1' } }); globalThis.fetch = async (u, o) => { sent.push([u, o]); return next() }
  const env = { BUSINESS_BASE: 'https://b.test', NUXT_BUSINESS_NITRO_KEY: 'k' }, ask = (method, path, body, headers = {}) => worker.fetch(new Request('https://e.test' + path, { method, body, headers: { authorization: 'Bearer t', cookie: 'c=1', 'cf-connecting-ip': '192.0.2.1', ...headers } }), env)
  for (const [m, p] of [['GET', '/api/users/me'], ['GET', '/api/holdings'], ['DELETE', '/api/users/me/saved-home-clusters'], ['GET', '/api/auth/line'], ['DELETE', '/api/users/me/saved-home-clusters/a%2Fb'], ['GET', '/api/users/me/saved-home-clusters/../../../holdings'], ['PATCH', '/api/users/me/home-search-preferences']]) assert.equal((await ask(m, p)).status, 404, `${m} ${p}`)
  assert.equal((await ask('PUT', '/api/users/me/home-search-preferences', 'x'.repeat(10_241))).status, 413); assert.equal(sent.length, 0)
  const r = await ask('PUT', '/api/users/me/home-search-preferences', '{"criteria":{}}'), [u, o] = sent.pop(); assert.equal(u, 'https://b.test/users/me/home-search-preferences')
  assert.deepEqual(o.headers, { 'x-oingg-nitro-key': 'k', authorization: 'Bearer t', 'content-type': 'application/json', 'x-oingg-client-ip': '192.0.2.1' }); assert.equal(r.headers.get('cache-control'), 'private, no-store'); assert.equal(r.headers.get('set-cookie'), null)
  next = () => new Response(null, { status: 204 }); assert.equal((await ask('DELETE', '/api/users/me/saved-home-clusters/abc-1')).status, 204)
  const quiet = console.error; console.error = () => {}; next = () => { throw new DOMException('', 'TimeoutError') }; assert.equal((await ask('GET', '/api/users/me/saved-home-clusters')).status, 504); console.error = quiet; globalThis.fetch = real }

// 3. 本機預覽
const HEAD = read('dist-login/home/_headers').split('\n').filter(l => /^ {2}\S/.test(l)).slice(0, 4).map(l => l.trim().split(/:\s*(.*)/s)), TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', ico: 'image/x-icon', bin: 'text/plain; charset=utf-8' }
const server = createServer((q, r) => { const path = q.url.split('?')[0], f = ['', '.html'].map(x => `dist-login/home${path === '/' ? '/index' : path}${x}`).find(x => /\.\w+$/.test(x) && existsSync(at(x))) ?? 'dist-login/home/404.html'; for (const [k, v] of HEAD) r.setHeader(k, v); r.setHeader('content-type', TYPE[f.split('.').at(-1)]); r.end(readFileSync(at(f))) })
await new Promise(s => server.listen(0, '127.0.0.1', s)); const BASE = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch()

// 假的登入：帳號存在 localStorage，重新整理還在
const AUTH = `let subs = [], user = null
const make = (u) => u && { ...u, getIdToken: async (fresh) => { globalThis.fresh = (globalThis.fresh ?? 0) + (fresh ? 1 : 0); return fresh ? 'fresh' : 'token' } }, set = (u) => { user = make(u); if (u) localStorage.setItem('fake', JSON.stringify(u)); else localStorage.removeItem('fake'); for (const f of subs) queueMicrotask(() => f(user)) }
user = make(JSON.parse(localStorage.getItem('fake'))); const fail = (code) => { throw Object.assign(new Error(code), { code }) }
export const getAuth = () => ({}), onAuthStateChanged = (a, f) => { subs.push(f); setTimeout(() => f(user), 50) }, signOut = async () => set(null)
export class GoogleAuthProvider {}
export const signInWithPopup = async () => globalThis.shut ? fail('auth/popup-closed-by-user') : set({ uid: 'g', providerData: [{ providerId: 'google.com' }] })
export const signInWithCustomToken = async (a, t) => t === 'custom' ? set({ uid: 'l', providerData: [] }) : fail('auth/invalid-custom-token')
export const signInWithEmailAndPassword = async (a, e, p) => p === 'right-one' ? set({ uid: 'e', providerData: [{ providerId: 'password' }] }) : fail('auth/invalid-credential')
export const createUserWithEmailAndPassword = async () => { set({ uid: 'n', providerData: [{ providerId: 'password' }] }); return { user } }, sendEmailVerification = async () => { globalThis.mailed = true }, sendPasswordResetEmail = async () => {}`
const PHONE = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true }, DESK = { viewport: { width: 1440, height: 860 } }, SMALL = { ...PHONE, viewport: { width: 320, height: 568 } }, PATH = '/new-taipei/banqiao', open = []
const account = () => ({ entries: [], criteria: null, log: [], deny: 0, full: false, down: false, n: 0 })
async function visitor(o, me, path = PATH, before) {
  const c = await browser.newContext(o), p = await c.newPage(); p.wrong = []; p.outside = []; open.push(p)
  p.on('pageerror', e => p.wrong.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) p.wrong.push(m.text()) }); p.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) p.outside.push(r.url()) })
  await c.route('**/firebase-app.js', r => { p.sdk = true; return r.fulfill({ contentType: 'text/javascript', body: 'export const initializeApp = (c) => c' }) }); await c.route('**/firebase-auth.js', r => r.fulfill({ contentType: 'text/javascript', body: AUTH }))
  await c.route('https://access.line.me/**', r => r.fulfill({ contentType: 'text/html', body: '<title>LINE</title>' }))
  await c.route('**/api/**', async r => {
    const q = r.request(), way = `${q.method()} ${new URL(q.url()).pathname.slice(5)}`, body = q.postDataJSON(), say = (status, b) => r.fulfill({ status, contentType: 'application/json', body: b ? JSON.stringify(b) : '' }); me.log.push([way, body])
    if (me.down) return say(502, { code: 'upstream_unavailable' })
    if (way === 'POST auth/line') return body.code === 'ok' && body.nonce && body.redirectUri === BASE + '/auth/line' ? say(200, { customToken: 'custom' }) : say(401, { code: 'line_link_revoked' })
    assert.match(q.headers().authorization, /^Bearer (token|fresh)$/, way); if (me.deny > 0) { me.deny--; return say(401) }
    if (way === 'GET users/me/saved-home-clusters') return say(200, { entries: me.entries })
    if (way === 'GET users/me/home-search-preferences') return say(200, { homeSearchPreferences: { criteria: me.criteria, updatedAt: null } })
    if (way === 'PUT users/me/home-search-preferences') { me.criteria = body.criteria; return say(200, { homeSearchPreferences: { criteria: me.criteria, updatedAt: '2026-12-28T00:00:00Z' } }) }
    if (way === 'DELETE users/me/home-search-preferences') { me.criteria = null; return say(204) }
    if (way === 'POST users/me/saved-home-clusters') { if (me.full) return say(409, { code: 'saved_home_cluster_limit_reached' }); const o = { ...body, id: `id-${++me.n}`, createdAt: '2026-12-28T00:00:00Z' }; me.entries.unshift(o); return say(201, { savedHomeCluster: o }) }
    const i = me.entries.findIndex(e => way === `DELETE users/me/saved-home-clusters/${e.id}`); if (i < 0) return say(404, { code: 'not_found' }); me.entries.splice(i, 1); return say(204)
  })
  if (before) await p.addInitScript(before); await p.goto(BASE + path); await ready(p); return p
}
const ready = p => p.waitForFunction(() => !document.body.classList.contains('arriving') && !document.querySelector('.go').disabled)
const until = async (f, what) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise(s => setTimeout(s, 50)) } assert.fail('等不到：' + what) }
const count = p => p.locator('.mine').textContent(), wrote = (me, way) => me.log.filter(([w]) => w.startsWith(way))
const pick = async (p, i) => { if (await p.locator('.go').isVisible()) await p.locator('.go').click(); await p.locator('.panel tbody button').nth(i).click(); await p.waitForTimeout(500) }
const fav = p => p.locator(p.viewportSize().width < 900 ? '.spot .fav' : '.card .fav'), named = p => p.locator(p.viewportSize().width < 900 ? '.spot h2' : '.card h2').innerText()
const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: `${SHOTS}/${name}.png` }) } }
const axe = async (p, name) => { await p.waitForTimeout(300); const r = await new AxeBuilder({ page: p }).analyze(); assert.deepEqual(r.violations.map(v => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 200)}`), [], name); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), name + ' 整頁不用捲') }
const list = JSON.parse(read('dist-login/home/blocks/new-taipei-banqiao.json')).list, med = l => { const a = l.filter(v => v !== null).sort((x, y) => x - y), m = a.length >> 1; return a.length ? a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2 : null }

for (const [size, o] of Object.entries({ 手機: PHONE, 電腦: DESK })) {
  const phone = size === '手機', me = account(), p = await visitor(o, me)
  // 4. 沒登入：不載登入的程式、不打後端；按星號才跳登入，關掉就當沒按
  assert(!p.sdk && !me.log.length, '沒登入不該連後端'); assert.equal(await count(p), '收藏'); await pick(p, 2); const name = await named(p); assert.equal(await fav(p).getAttribute('aria-label'), '收藏'); await shot(p, size + '1-選到')
  await fav(p).click(); assert(await p.locator('.login').isVisible()); assert.equal(await p.locator('.login h2').innerText(), '登入後收藏'); await axe(p, size + ' 登入'); await shot(p, size + '2-登入')
  await p.keyboard.press('Escape'); assert(!await p.locator('.login').isVisible()); await until(() => p.evaluate(() => localStorage.getItem('estate-todo') === null), '沒登入就關掉，按的星號不算'); assert(await fav(p).evaluate(e => e === document.activeElement), '關掉登入，焦點回到星號')
  // 關掉 Google 的視窗：停在原地，不寫錯誤
  await fav(p).click(); await p.evaluate(() => { globalThis.shut = true }); await p.locator('[data-by=google]').click(); await p.waitForTimeout(150); assert.equal(await p.locator('.login .wrong').innerText(), ''); assert(await p.locator('.login').isVisible())
  await p.evaluate(() => { globalThis.shut = false }); await p.locator('[data-by=google]').click(); await until(() => me.entries.length === 1, '登入後把剛才那顆星號存起來'); await until(() => p.getByRole('button', { name: '收藏 1 個社區', exact: true }).isVisible(), '頁首的數字')
  assert.deepEqual(Object.keys(wrote(me, 'POST users')[0][1]).sort(), ['apartmentCommunityName', 'buildingGroup', 'completionYearMonth', 'latitude', 'longitude', 'representativeDoorPlate', 'townshipCode']); assert.equal(me.entries[0].townshipCode, '65000010'); assert.equal(me.entries[0].apartmentCommunityName ?? me.entries[0].representativeDoorPlate, name)
  assert(!await p.locator('.login').isVisible()); assert.equal(await fav(p).getAttribute('aria-label'), '取消收藏'); await shot(p, size + '3-收藏了')
  // 5. 收藏清單：數字是那個社區三年全部成交的中位數，跟條件無關
  await pick(p, 4).catch(() => {}); if (phone) { await p.locator('.spot .x').click(); await pick(p, 4) } if (await fav(p).getAttribute('aria-label') === '收藏') await fav(p).click(); await until(() => me.entries.length === 2, '收藏第二個')
  await p.locator('.mine').click(); await p.waitForFunction(() => document.querySelectorAll('.saved tbody tr').length === 2 && !document.querySelector('.saved tbody').textContent.includes('…')); assert.equal(await p.locator('.saved h2').innerText(), '2 個收藏的社區')
  for (const [i, s] of me.entries.entries()) { const g = list.find(g => g.a === s.representativeDoorPlate && (g.y ?? null) === s.completionYearMonth), row = p.locator('.saved tbody tr').nth(i), unit = med(g.s.map(d => d[5])), total = med(g.s.map(d => d[4])); assert.deepEqual(await row.locator('td').allInnerTexts(), [unit === null ? '－' : String(Math.round(unit * 10) / 10), Math.round(total).toLocaleString('en-US'), g.y ? String(2026 - +g.y.slice(0, 4)) : '－'], s.representativeDoorPlate) }
  await axe(p, size + ' 收藏清單'); await shot(p, size + '4-清單')
  // 按掉再按回來：那一列留著
  const star = p.locator('.saved .fav').first(); await star.click(); await until(() => me.entries.length === 1, '拿掉一個'); assert.equal(await p.locator('.saved tbody tr').count(), 2); assert.match(await star.getAttribute('aria-label'), /^收藏/); await star.click(); await until(() => me.entries.length === 2, '按回來'); await star.dblclick(); await p.waitForTimeout(300); assert.equal(me.entries.length, 2, '連按兩下：拿掉又收回來'); assert.match(await star.getAttribute('aria-label'), /^取消收藏/); assert.equal(await count(p), '收藏 2 個社區')
  // 點名稱就走到那個社區；手機按返回回到清單
  await p.locator('.saved tbody button:not(.fav)').nth(1).click(); await p.waitForTimeout(600); assert.equal(await named(p), name); if (phone) { assert(!await p.locator('.saved').isVisible()); await p.goBack(); await p.waitForTimeout(300); assert(await p.locator('.saved').isVisible(), '返回鍵回到清單'); await p.goBack(); await p.waitForTimeout(300); assert(!await p.locator('.saved').isVisible()) } else await p.locator('.saved .x').click()
  assert(!await p.locator('.saved').isVisible())
  // 6. 條件自動記住：停手才存、只存一次；換一台裝置打開就是那一份
  if (phone) { if (await p.locator('.spot').isVisible()) await p.locator('.spot .x').click(); await p.locator('#t-age').click(); for (const v of ['30', '25', '20']) await p.locator('.edit input[type=range]').fill(v) } else for (const v of ['30', '25', '20']) await p.locator('.conds input[type=range]').nth(1).fill(v)
  await until(async () => await p.locator('.wipe:visible').count() === 1, '有條件就有「清掉」'); await until(() => me.criteria, '條件存起來'); assert.equal(wrote(me, 'PUT').length, 1); assert.equal(me.criteria.on.blocks.age, 20); await shot(p, size + '5-條件')
  const other = await visitor(o, me, PATH); await other.locator('.mine').click(); await other.locator('[data-by=google]').click(); await until(async () => /2 個/.test(await count(other)), '另一台登入'); await other.waitForTimeout(200)
  assert.equal(await other.evaluate(async () => (await import('/ways.js')).state.on.blocks.age), 20, '另一台的條件'); assert(await other.locator('.wipe:visible').count() === 1)
  // 重新整理：地圖第一次畫就帶著條件，不等登入
  await other.evaluate(() => sessionStorage.clear()); const fresh = await other.context().newPage(); await fresh.route('**/firebase-auth.js', () => {}); await fresh.goto(BASE + PATH); await ready(fresh); assert.equal(await fresh.evaluate(async () => (await import('/ways.js')).state.on.blocks.age), 20, '登入還沒好，條件就在了'); await fresh.close()
  // 清掉：全部回到不限，帳號裡也清掉
  await p.locator('.wipe:visible').click(); assert.equal(await p.locator('.wipe:visible').count(), 0); await until(() => me.criteria === null, '帳號裡的條件清掉')
  // 7. 登入前調好的條件，不會被帳號裡舊的那一份蓋掉
  me.criteria = { version: 1, on: { blocks: { age: 5 } } }; const third = await visitor(o, me); if (phone) { await third.locator('#t-age').click(); await third.locator('.edit input[type=range]').fill('15') } else await third.locator('.conds input[type=range]').nth(1).fill('15')
  await third.locator('.mine').click(); await third.locator('[data-by=google]').click(); await until(() => me.criteria?.on.blocks.age === 15, '照現在的存回去')
  // 8. 滿了、後端沒回應：變回來，說一聲
  await pick(third, 6); me.full = true; await fav(third).click(); await until(async () => /最多收藏 100 個/.test(await third.locator('.toast').innerText().catch(() => '')), '滿了'); assert.equal(await fav(third).getAttribute('aria-label'), '收藏'); await shot(third, size + '6-滿了'); me.full = false; me.down = true; await fav(third).click(); await until(async () => /沒有收藏成功/.test(await third.locator('.toast').innerText()), '沒存到'); assert.equal(await count(third), '收藏 2 個社區'); me.down = false
  // 9. 登入過期：先換一張憑證再試，還是不收才請人重新登入
  me.deny = 1; await fav(third).click(); await until(() => me.entries.length === 3, '換一張憑證就成功'); assert(!await third.locator('.login').isVisible()); me.deny = 2; await fav(third).click(); await until(async () => /登入已經失效/.test(await third.locator('.login .wrong').innerText().catch(() => '')), '請人重新登入'); assert.equal(await count(third), '收藏'); assert.equal(await third.evaluate(() => localStorage.getItem('estate-in') ?? localStorage.getItem('estate-mine')), null)
  // 10. 登出：這台裝置不留
  if (!phone) await p.locator('.mine').click(); else { if (await p.locator('.spot').isVisible()) await p.locator('.spot .x').click(); await p.locator('.mine').click() } await p.locator('.out').click(); await until(async () => await count(p) === '收藏', '登出'); await p.waitForTimeout(300); assert(!await p.locator('.saved').isVisible()); assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), [])
  // 11. 電子郵件：錯了寫清楚，註冊會寄驗證信
  await p.locator('.mine').click(); await p.locator('.login [data-to=in]').click(); await p.locator('#l-email').fill('a@example.com'); await p.locator('#l-pass').fill('nope-nope'); await p.locator('.login .do').click(); await until(async () => /電子郵件或密碼不對/.test(await p.locator('.login .wrong').innerText()), '密碼不對'); await axe(p, size + ' 電子郵件'); await shot(p, size + '7-電子郵件')
  await p.locator('.login [data-to=reset]').click(); assert.equal(await p.locator('#l-email').inputValue(), 'a@example.com'); await p.locator('.login .do').click(); await until(async () => /重設密碼的信已經寄出/.test(await p.locator('.login .wrong').innerText()), '重設'); await p.locator('.login [data-to=in]').click(); await p.locator('.login [data-to=up]').click(); await p.locator('#l-pass').fill('right-one'); await p.locator('.login .do').click(); await until(() => p.evaluate(() => globalThis.mailed), '驗證信')
}

// 12. LINE：跳過去、帶著代碼回來、回到原本那一頁；state 不對就不收
{ const me = account(), p = await visitor(PHONE, me, '/new-taipei/xindian'); await pick(p, 0); await fav(p).click(); await p.locator('[data-by=line]').click(); await p.waitForURL('https://access.line.me/**'); const q = new URL(p.url()).searchParams; assert.equal(q.get('redirect_uri'), BASE + '/auth/line')
  await p.goto(`${BASE}/auth/line?code=ok&state=${q.get('state')}`); await p.waitForURL(BASE + '/new-taipei/xindian'); await ready(p); await until(() => me.entries.length === 1, 'LINE 登入後把星號存起來')
  await p.goto(`${BASE}/auth/line?code=ok&state=wrong`); await until(async () => await p.locator('h1').innerText() === '沒有登入', 'state 不對'); assert.equal(new URL(p.url()).search, '', '代碼不留在網址裡'); assert.equal(wrote(me, 'POST auth/line').length, 1); await axe(p, 'LINE 沒有登入') }

// 13. 門牌和位置小幅變動也對得回來；隔壁棟、隔壁戶不拿來代替；名稱是外面來的字
{ const me = account(), p = await visitor(DESK, me); const r = await p.evaluate(async (list) => {
    const { find } = await import('/member.js'), K = 1113.2, C = Math.cos(23.8 * Math.PI / 180), KIND = { e: 'elevator_building', p: 'apartment', h: 'townhouse' }, pin = (g, dx = 0, a = g.a) => ({ representativeDoorPlate: a, completionYearMonth: g.y ?? null, buildingGroup: KIND[g.k], longitude: (g.x + dx) / (K * C) + 119.3, latitude: 25.4 - g.z / K })
    const same = list.filter(g => find(list, pin(g)) !== g).length, big = list.find(g => g.k === 'e' && g.y && !list.some(o => o !== g && o.y === g.y && Math.hypot(o.x - g.x, o.z - g.z) < 2)), house = list.find(g => g.k === 'h')
    return { same, moved: find(list, pin(big, .3, '改過的門牌')) === big, far: find(list, pin(big, .9, '改過的門牌')), house: find(list, pin(house, .1, '隔壁')) } }, list)
  assert(r.same <= 5, `同一份資料對不回自己的有 ${r.same} 個`); assert(r.moved); assert.equal(r.far, null); assert.equal(r.house, null)
  me.entries = [{ id: 'x', townshipCode: '65000010', representativeDoorPlate: '不在的路1號', apartmentCommunityName: '<img src=x onerror=alert(1)>', completionYearMonth: '1999-01', buildingGroup: 'apartment', longitude: 121.4, latitude: 25, createdAt: '' }, { id: 'y', townshipCode: '00000000', representativeDoorPlate: '沒有這一區', apartmentCommunityName: null, completionYearMonth: null, buildingGroup: 'apartment', longitude: 121.4, latitude: 25, createdAt: '' }]
  await p.locator('.mine').click(); await p.locator('[data-by=google]').click(); await until(async () => /2 個/.test(await count(p)), '讀到收藏'); await p.locator('.mine').click(); await until(async () => /找不到這個社區/.test(await p.locator('.saved tbody').innerText()), '找不到的寫清楚'); assert.equal(await p.locator('.saved tbody img').count(), 0) }

// 14. 窄螢幕與深色
for (const [name, o] of Object.entries({ '320': SMALL, 深色: { ...PHONE, colorScheme: 'dark' }, 電腦深色: { ...DESK, colorScheme: 'dark' }, 橫放: { ...PHONE, viewport: { width: 740, height: 360 } } })) {
  const me = account(), p = await visitor(o, me); await pick(p, 1); if (o.viewport.width === 740) await p.locator('.spot .fav').click(); else await fav(p).click(); await axe(p, name + ' 登入'); await shot(p, name + '1'); await p.locator('[data-by=google]').click(); await until(() => p.getByRole('button', { name: '收藏 1 個社區', exact: true }).isVisible(), name); await axe(p, name + ' 選到'); await shot(p, name + '2'); await p.locator('.mine').click(); await p.waitForFunction(() => document.querySelector('.saved tbody tr') && !document.querySelector('.saved tbody').textContent.includes('…')); await axe(p, name + ' 清單'); await shot(p, name + '3')
}
for (const p of open) { assert.deepEqual(p.wrong, [], '頁面有錯誤'); assert.deepEqual(p.outside.filter(u => !u.startsWith('https://access.line.me/')), [], '連到外面') }
console.log('登入版：登入、收藏、記住條件、登出都對；公開版沒有登入的東西'); await browser.close(); server.close()
