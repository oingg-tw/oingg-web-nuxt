// 會員：登入、收藏的社區、記住的條件。只有登入版（node estate/build.mjs login）有這個檔，公開的那一份沒有，等公司登記後跟安盈選股一起開放
// 存在業務中台，跟安盈選股同一個帳號；瀏覽器只打自己網域的 /api/，由 worker.ts 轉過去。條件每人一份、改了自動存；收藏一張清單
import { TYPES, WAYS, fmt, int, loose, state } from './ways.js'
import { YEAR, med, ym } from './blocks.js'
// 測試用的登入專案。正式開放時換成正式的登入專案、LINE 頻道與安盈選股的網址
const FIREBASE = { apiKey: 'AIzaSyAlWd6R7DPcSjmbgRqPxSBJ-2AoMkDLsus', authDomain: 'oingg-auth-dev.firebaseapp.com', projectId: 'oingg-auth-dev', appId: '1:794462247534:web:5df20af2f9e2979d71247f' }
const LINE = '2012073650', MAIN = 'https://oingg-web-nuxt-dev.oingg-web-nuxt.workers.dev'
const $ = (s, root = document) => root.querySelector(s), all = (s, root = document) => [...root.querySelectorAll(s)]
const safe = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`) // 名稱與門牌繞了伺服器一圈才回來，當成外面來的字
// 瀏覽器不給存就當沒有存過
const keep = { get(k) { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }, set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)) } catch { /* 同上 */ } } }
const IN = 'estate-in', MINE = 'estate-mine', TODO = 'estate-todo', LINING = 'estate-line' // 登入過、條件的那一份、登入前按的星號、進行中的 LINE 登入
const STAR = (on) => `<svg class="star${on ? ' on' : ''}" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z"/></svg>`

/* ---------- 登入 ---------- */
let user = null, loading = null
// 登入的程式 60 KB，登入過或按了登入才載
function firebase() {
  return loading ??= Promise.all([import('./firebase-app.js'), import('./firebase-auth.js')]).then(([app, auth]) => { const a = auth.getAuth(app.initializeApp(FIREBASE)); a.languageCode = 'zh-TW'; return { ...auth, a } }).catch((e) => { loading = null; throw e })
}
async function api(method, path, body, fresh = false) {
  const headers = { ...user && { authorization: `Bearer ${await user.getIdToken(fresh)}` }, ...body && { 'content-type': 'application/json' } }
  const r = await fetch(`/api/${path}`, { method, headers, body: body && JSON.stringify(body), cache: 'no-store', keepalive: method !== 'GET', signal: AbortSignal.timeout?.(15e3) })
  const data = await r.json().catch(() => null); if (r.ok) return data
  // 登入失效（在別的地方登出所有裝置）：換一張新的憑證再試一次，還是不收就請人重新登入
  if (r.status === 401 && !data?.code && user) { if (!fresh) return api(method, path, body, true); await leave(); login('登入已經失效，請重新登入。') }
  throw Object.assign(new Error(`${path} ${r.status}`), { code: data?.code, status: r.status })
}
const ERRORS = [
  [/popup-closed|cancelled-popup|user-cancelled/, ''],
  [/popup-blocked/, '瀏覽器擋住了 Google 的登入視窗，請允許彈出視窗後再按一次。'],
  [/invalid-credential|invalid-login-credentials|wrong-password|user-not-found/, '電子郵件或密碼不對。當初用 Google 或 LINE 註冊的，請用原本的方式登入。'],
  [/email-already-in-use/, '這個電子郵件已經註冊過，請改按「登入」。當初用 Google 註冊的，請用 Google 登入。'],
  [/account-exists-with-different-credential/, '這個電子郵件已經用別的方式註冊過，請用原本的方式登入。'],
  [/weak-password|password-does-not-meet/, '密碼太簡單，請換一個至少 6 個字元的密碼。'],
  [/invalid-email|missing-email/, '電子郵件的格式不對，請再看一次。'],
  [/too-many-requests/, '試了太多次，請過幾分鐘再試，或重設密碼。'],
  [/user-disabled/, '這個帳號已經停用，請來信跟我們聯絡。'],
  [/line_link_revoked/, '這個帳號綁定 LINE 之後改過密碼或登出了所有裝置，請改用原本的方式登入，再到安盈選股重新綁定 LINE。'],
  [/network-request-failed/, '連不上登入服務，請確認網路連線後再試一次。']
]
const why = (e) => ERRORS.find(([p]) => p.test(e.code ?? ''))?.[1] ?? '沒有成功，請稍後再試一次。'
const TITLE = { list: '登入', in: '登入', up: '註冊', reset: '重設密碼' }, SUBMIT = { in: '登入', up: '註冊', reset: '寄重設密碼的信' }
const inLine = / Line\//.test(navigator.userAgent) // Google 不給 LINE 的內建瀏覽器登入
const box = document.createElement('dialog'); box.className = 'login'; box.setAttribute('aria-labelledby', 'login-title')
let mode = 'list', email = '', signed = false
function login(message = '') { document.body.append(box); show('list', message); if (!box.open) box.showModal(); watch() }
box.onclose = () => { if (!signed) keep.set(TODO, null); signed = false } // 沒登入就關掉：剛才按的星號不算
box.onclick = (e) => { if (e.target === box) box.close() } // 點旁邊的暗處
// Esc 只關最上面那一層：登入開著的時候，地圖上選到的不能跟著關
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (box.open) e.stopImmediatePropagation(); else if (state.mine) { e.stopImmediatePropagation(); close() } }, true)
function show(next, message = '') {
  mode = next; const link = (to, text) => `<button type="button" data-to="${to}">${text}</button>`
  box.innerHTML = `<header><h2 id="login-title">${mode === 'list' && keep.get(TODO) ? '登入後收藏' : TITLE[mode]}</h2><button type="button" class="x" data-to="" aria-label="關閉">×</button></header>${mode === 'list'
    ? `<p>收藏的社區和你調的條件會存在帳號裡，換手機也看得到。</p>${inLine ? '<p>在 LINE 裡沒辦法用 Google 登入，請用 LINE 或電子郵件。</p>' : '<button type="button" class="by" data-by="google"><img src="/google-icon.svg" alt="">使用 Google 帳號登入</button>'}<button type="button" class="by" data-by="line"><img src="/line-icon.svg" alt="">使用 LINE 帳號登入</button><button type="button" class="by" data-to="in"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/></svg>使用電子郵件登入</button>`
    : `<form><label for="l-email">電子郵件</label><input id="l-email" type="email" autocomplete="username" maxlength="254" required placeholder="name@example.com" value="${safe(email)}">${mode === 'reset' ? '' : `<label for="l-pass">密碼</label><input id="l-pass" type="password" autocomplete="${mode === 'up' ? 'new' : 'current'}-password" required ${mode === 'up' ? 'minlength="6" placeholder="至少 6 個字元"' : 'placeholder="輸入密碼"'}>`}<button class="do">${SUBMIT[mode]}</button></form><p class="links">${mode === 'in' ? link('up', '註冊新帳號') + link('reset', '忘記密碼') : link('in', mode === 'up' ? '已經有帳號，登入' : '回到登入')}${link('list', '其他登入方式')}</p>`}<p class="wrong" role="alert">${message}</p>${mode === 'list' || mode === 'up' ? `<p class="fine">跟安盈選股是同一個帳號。${mode === 'list' ? '第一次登入就會註冊，' : ''}註冊即表示你同意${[['terms', '使用條款'], ['privacy', '隱私權政策'], ['disclaimer', '免責聲明']].map(([p, n], i) => `${['', '、', '與'][i]}<a href="${MAIN}/${p}" target="_blank" rel="noopener">${n}<span class="vh">（另開新視窗）</span></a>`).join('')}。</p>` : ''}`
  for (const b of all('[data-to]', box)) b.onclick = () => { email = $('#l-email', box)?.value ?? email; if (b.dataset.to) { show(b.dataset.to); $(email && mode !== 'reset' && mode !== 'list' ? '#l-pass' : mode === 'list' ? '.by' : '#l-email', box).focus() } else box.close() }
  for (const b of all('[data-by]', box)) b.onclick = () => b.dataset.by === 'line' ? line() : run(async (f) => { await f.signInWithPopup(f.a, new f.GoogleAuthProvider()) })
  if ($('form', box)) $('form', box).onsubmit = (e) => { e.preventDefault(); email = $('#l-email', box).value.trim(); const pass = $('#l-pass', box)?.value; run(async (f) => {
    if (mode === 'reset') { await f.sendPasswordResetEmail(f.a, email); return `如果 ${email} 註冊過，重設密碼的信已經寄出，請點信裡的連結換新密碼。沒收到的話，看看垃圾郵件匣。` }
    if (mode === 'in') { await f.signInWithEmailAndPassword(f.a, email, pass); return }
    const { user: u } = await f.createUserWithEmailAndPassword(f.a, email, pass); f.sendEmailVerification(u).catch(() => {}) // 安盈選股要驗證過信箱才能用；這裡不擋
  }) }
}
async function run(act) {
  const busy = all('button:not(.x)', box); for (const b of busy) b.disabled = true; $('.wrong', box).textContent = ''
  let text = ''; try { text = await act(await firebase()); if (!text) { signed = true; box.close() } } catch (e) { text = why(e) }
  for (const b of busy) b.disabled = false; if (box.open) $('.wrong', box).textContent = text ?? ''
}
// LINE 登入是整頁跳去 LINE 再回到 /auth/line（跟安盈選股的 app/utils/line-login.ts 同一種做法；存在 localStorage，因為 LINE App 會開新分頁回來）
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
function line(retry) {
  const go = { state: random(), nonce: random(), back: retry ?? location.pathname + location.search }; keep.set(LINING, go)
  location.assign(`https://access.line.me/oauth2/v2.1/authorize?${new URLSearchParams({ response_type: 'code', client_id: LINE, redirect_uri: `${location.origin}/auth/line`, state: go.state, nonce: go.nonce, scope: 'openid profile', ...retry && { disable_auto_login: 'true' } })}`)
}
async function lineBack() {
  const q = new URLSearchParams(location.search), was = keep.get(LINING), ok = was?.nonce && was.state === q.get('state'), back = ok && /^\/(?!\/|auth\/)/.test(was.back) ? was.back : '/'; history.replaceState(null, '', '/auth/line') // 網址裡的代碼用完就拿掉
  let text = q.get('error') === 'access_denied' ? '已取消 LINE 登入。' : 'LINE App 的自動登入有時會失敗，請再試一次，這次改在 LINE 的網頁登入。'
  if (ok) keep.set(LINING, null)
  if (ok && q.get('code')) try {
    const { customToken } = await api('POST', 'auth/line', { code: q.get('code'), redirectUri: `${location.origin}/auth/line`, nonce: was.nonce }), f = await firebase()
    await f.signInWithCustomToken(f.a, customToken); keep.set(IN, true); return location.replace(back)
  } catch (e) { if (e.status !== 401 || e.code) text = why(e) }
  $('main').innerHTML = `<h1>沒有登入</h1><p role="alert">${text}</p><button type="button" class="do">重新用 LINE 登入</button><p><a href="${back}">回到剛才的頁面</a></p>`; $('.do').onclick = () => line(back)
}
if (document.body.dataset.way === 'line') lineBack()

/* ---------- 記住的條件 ---------- */
// 存起來的只有條件：每一頁拉到哪裡、哪種房子。位置、打開哪一格、試算填的數字不存
const NOTED = ['sub'], pack = () => JSON.stringify({ version: 1, on: state.on, block: { type: state.block.type, beds: state.block.beds, span: state.block.span, reg: state.block.reg }, ...Object.fromEntries(NOTED.map((k) => [k, state[k]])) })
// 存的時候是舊版的條件，現在可能已經沒有了：認得的才放回來。房子的種類先放，拉桿的範圍跟著它變
function unpack(c) {
  for (const [o, was] of [...NOTED.map((k) => [state[k], c[k]]), [state.block, { type: c.block?.type in TYPES ? c.block.type : '', beds: c.block?.beds, span: c.block?.span, reg: c.block?.reg }]]) for (const k in o) if (typeof was?.[k] === typeof o[k]) o[k] = was[k]
  for (const [way, w] of Object.entries(WAYS)) if (c.on?.[way]) state.on[way] = Object.fromEntries(Object.entries(c.on[way]).filter(([k, v]) => w.conds[k]?.range && Number.isFinite(v)).map(([k, v]) => { const [lo, hi] = w.conds[k].range; return [k, Math.min(hi, Math.max(lo, v))] }))
}
// 登入過的這台裝置，打開就先用上次那一份，地圖才不會先畫一次不限的
export function kept() { const s = keep.get(IN) && keep.get(MINE); if (s) unpack(JSON.parse(s)) }
const some = () => Object.entries(state.on).some(([way, o]) => Object.entries(o).some(([k, v]) => WAYS[way].conds[k] && v !== loose(WAYS[way].conds[k]))) || !!state.block.type || state.block.beds > 0 || state.block.span !== 3
let wait = 0, ready = false
async function store() {
  clearTimeout(wait); wait = 0; const now = pack(), was = keep.get(MINE); if (!user || !ready || now === was) return
  keep.set(MINE, now); try { await (some() ? api('PUT', 'users/me/home-search-preferences', { criteria: JSON.parse(now) }) : api('DELETE', 'users/me/home-search-preferences')) } catch { if (keep.get(MINE) === now) keep.set(MINE, was) } // 沒存到，下次改的時候再存
}
// 條件每變一次就叫一次：停手兩秒才存；「清掉」只在有條件的時候出現
export function changed() {
  const none = app?.free() ?? true
  for (const b of all('.wipe')) { if (b.hidden === none) continue; const w = b.offsetWidth; b.hidden = none; if (b.classList.contains('tile')) b.parentElement.scrollLeft += (b.offsetWidth || -w) + (none ? -6 : 6) } // 手機那排前面多一格，其他格不能跟著跳
  if (ready && pack() !== keep.get(MINE)) { clearTimeout(wait); wait = setTimeout(store, 2000) }
}
const wipe = (cls, html) => { const b = document.createElement('button'); Object.assign(b, { type: 'button', className: `${cls} wipe`, innerHTML: html, hidden: app?.free() ?? true, onclick: () => app.clear() }); return b }
export const tile = (row) => row.prepend(wipe('tile', '<span>條件</span><b>清掉</b>'))

/* ---------- 收藏的社區 ---------- */
// 收藏記的是門牌、完工年月、房屋類型和經緯度。社區檔每月重做，門牌和中心點會小幅變動，用這幾樣對回來
const KIND = { e: 'elevator_building', p: 'apartment', h: 'townhouse' }, K = 1113.2, COS = Math.cos(23.8 * Math.PI / 180), FAR = 60 // 投影跟 data/make-blocks.mjs 同一個，一單位 100 公尺；FAR 是對回來最遠幾公尺
const six = (v) => Math.round(v * 1e6) / 1e6
const spot = (s) => ({ a: s.representativeDoorPlate, y: s.completionYearMonth, k: Object.keys(KIND).find((k) => KIND[k] === s.buildingGroup), x: (s.longitude - 119.3) * K * COS, z: (25.4 - s.latitude) * K })
const pin = (g, t) => ({ townshipCode: t.code, representativeDoorPlate: g.a, apartmentCommunityName: g.nm ?? null, completionYearMonth: g.y ?? null, buildingGroup: KIND[g.k], longitude: six(g.x / (K * COS) + 119.3), latitude: six(25.4 - g.z / K) })
// 門牌一樣的先；透天和沒有完工年月的，隔壁就是別戶，門牌一定要一樣。其他的找同一個月完工、最近的，太遠就是找不到，不拿隔壁棟來代替
export function find(list, s) {
  const p = spot(s), house = p.k === 'h', far = (g) => Math.hypot(g.x - p.x, g.z - p.z) * 100, door = (g) => g.a === p.a
  return list.filter((g) => (g.y ?? null) === (p.y ?? null) && (g.k === 'h') === house && far(g) <= FAR && (door(g) || !(house || !g.y)))
    .sort((a, b) => door(b) - door(a) || (b.k === p.k) - (a.k === p.k) || far(a) - far(b))[0] ?? null
}
let app = null, list = null // list：帳號裡的清單，null 是還沒讀到
const town = (s) => app.towns().find((t) => t.code === s.townshipCode), here = (s) => !!list?.includes(s)
export function mark(place) { for (const g of place.list) g.saved = null; for (const s of list ?? []) if (s.townshipCode === place.town.code) { const g = find(place.list, s); if (g) g.saved = s } }
function count() {
  const n = list?.length ?? 0; $('.mine').innerHTML = `${STAR(n > 0)}<span class="w">收藏</span>${n ? ` <b>${n}</b><span class="vh"> 個社區</span>` : ''}`
  if (app.place()) { mark(app.place()); app.show() }
  for (const f of all('.fav[data-star]')) paint(f, !!app.sel()?.saved)
}
function paint(b, on) { b.innerHTML = STAR(on); b.setAttribute('aria-label', on ? '取消收藏' : '收藏') }
// 手機底下那條放在名稱左邊，細節那張放在關閉的左邊
export function star(header, t) {
  const b = document.createElement('button'); Object.assign(b, { type: 'button', className: 'fav', onclick: () => toggle(t) }); b.dataset.star = ''; paint(b, !!t.saved)
  if (!header.parentElement.classList.contains('spot')) return $('.x', header).before(b)
  const who = document.createElement('div'); who.className = 'who'; who.append($('h2', header), $('small', header)); header.prepend(b, who)
}
async function toggle(t) {
  const s = pin(t, app.place().town); if (!user) { keep.set(TODO, { s, at: Date.now() }); return login() }
  if (!list) return say('還在讀你的收藏，請再按一次'); if (t.saved) await drop(t.saved); else await add(s)
}
// 畫面先變，再照按的順序一個一個送（連按兩下，拿掉不能跑到收藏前面）；沒成功就變回來
let turn = Promise.resolve()
const send = (act) => { const who = user; return turn = turn.then(() => who === user ? act() : undefined) }
function add(s) {
  if (list.some((o) => o.townshipCode === s.townshipCode && find([spot(s)], o))) return
  list.unshift(s); count(); return send(async () => {
    try { Object.assign(s, (await api('POST', 'users/me/saved-home-clusters', s)).savedHomeCluster); status('已收藏') } catch (e) { if (!list) return; list = list.filter((o) => o !== s); count(); say(e.code === 'saved_home_cluster_limit_reached' ? '最多收藏 100 個社區，先拿掉不要的再加' : '沒有收藏成功，請再按一次') }
  })
}
function drop(s) {
  const i = list.indexOf(s); list.splice(i, 1); count(); return send(async () => {
    if (s.id) try { await api('DELETE', `users/me/saved-home-clusters/${s.id}`); delete s.id; delete s.createdAt; status('已取消收藏') } catch (e) { if (e.status !== 404 && list) { list.splice(i, 0, s); count(); say('沒有取消成功，請再按一次') } }
  })
}
const status = (text) => { const e = $('[role=status]'); if (e) e.textContent = text }
let hush = 0; function say(text) { const e = $('.toast') ?? document.body.appendChild(Object.assign(document.createElement('p'), { className: 'toast' })); e.setAttribute('role', 'alert'); e.textContent = text; e.hidden = false; clearTimeout(hush); hush = setTimeout(() => { e.hidden = true }, 5000) }

/* ---------- 收藏清單 ---------- */
const page = document.createElement('section'); page.className = 'saved'; page.setAttribute('aria-label', '收藏的社區')
const files = new Map()
// 清單上的數字要讀那一區的檔（平均 0.2 MB），一區讀一次、一次讀一個。shortcut: 收藏散在很多區時要讀很多檔，超過十幾區再請伺服器算好
const blocks = (t) => { const p = app.place(); if (p?.town === t) return p.list; if (!files.has(t)) files.set(t, app.get(`/blocks/${t.s[0].replace('/', '-')}.json`).then((d) => d.list).catch(() => { files.delete(t); return null })); return files.get(t) }
let round = 0
async function draw() {
  const now = ++round, rows = [...list ?? []]
  page.innerHTML = `<div class="head gut"><h2 tabindex="-1" aria-level="1">${!user ? '收藏的社區' : !list ? '讀取中' : rows.length ? `<b>${rows.length}</b> 個收藏的社區` : '還沒有收藏的社區'}</h2><button type="button" class="x" aria-label="關閉">×</button></div><div class="scroll gut">${rows.length ? `<p class="small top">近三年全部成交的中位數。</p><table><thead><tr><th scope="col">社區</th><th scope="col">每坪<br>（萬元）</th><th scope="col">總價<br>（萬元）</th><th scope="col">屋齡<br>（年）</th></tr></thead><tbody></tbody></table>` : list ? '<p class="small top">走進一區，選一個社區，按名稱旁邊的星號就會收在這裡。</p>' : ''}<div class="account"><span>${user ? `用 ${safe({ 'google.com': 'Google 帳號', password: '電子郵件' }[user.providerData[0]?.providerId] ?? 'LINE 帳號')}登入中` : ''}</span><a href="${MAIN}/account" target="_blank" rel="noopener">管理帳號<span class="vh">（另開新視窗）</span></a><button type="button" class="out">登出</button></div></div>`
  $('.x', page).onclick = () => close(); $('.out', page).onclick = () => leave()
  const wait = rows.map((s) => {
    const r = document.createElement('tr'), t = town(s), name = s.apartmentCommunityName ?? s.representativeDoorPlate
    r.innerHTML = `<th scope="row"><div class="cell"><button type="button" class="fav"></button><button type="button">${safe(name)}<small>${safe(t?.t ?? '')}</small></button></div></th><td>…</td><td>…</td><td>…</td>`; $('tbody', page).append(r)
    const [f, open] = all('button', r), look = () => { paint(f, here(s)); f.setAttribute('aria-label', `${here(s) ? '取消收藏' : '收藏'}${name}`) }; look()
    // 按掉的那一列留著，按錯可以馬上按回來
    f.onclick = async () => { const done = here(s) ? drop(s) : add(s); look(); await done; look() }
    open.onclick = () => visit(s, t); return { s, t, r, open }
  })
  for (const { s, t, r, open } of wait) {
    const l = t?.s?.[1] ? await blocks(t) : []; if (now !== round) return
    const g = l && find(l, s), cells = all('td', r), put = (v) => cells.forEach((c, i) => { c.textContent = v[i] ?? '－' })
    if (!g) { put([]); $('small', open).textContent = `${t?.t ?? ''}・${l ? '這一期找不到這個社區' : '沒有載入'}`; continue }
    const unit = med(g.s.map((d) => d[5])), total = med(g.s.map((d) => d[4])); put([unit && fmt(Math.round(unit * 10) / 10), total && int(Math.round(total)), g.y && int(Math.max(0, YEAR - +g.y.slice(0, 4)))])
    $('small', open).innerHTML = `${safe(t.t)}・<span>${ym(g.s[0][0])} 成交</span>`
  }
}
async function visit(s, t) {
  if (!t?.s?.[1]) return say('這一期找不到這個社區'); const far = app.place()?.town !== t; if (far && !await app.enterPlace(t)) return say('那一區沒有載入，請再按一次')
  mark(app.place()); const g = find(app.place().list, s); if (!g) return say('這一期找不到這個社區')
  app.open(g, far)
}
function close() { if (app.phone()) history.back(); else { state.mine = false; app.screen(); $('.mine').focus() } }
// 手機是蓋上來的整頁，電腦換掉左邊那一欄
export function screen(where) {
  const open = app && (app.phone() ? where === 'saved' : !!state.mine); if (!app) return
  if (open && !page.classList.contains('open')) draw(); page.classList.toggle('open', open); $('.mine').toggleAttribute('aria-current', open)
  if (!app.phone()) for (const s of ['.ask', '.panel']) $(s).inert = open
}
async function read() {
  const who = user, [a, b] = await Promise.all(['saved-home-clusters', 'home-search-preferences'].map((p) => api('GET', `users/me/${p}`))); if (who !== user) return
  list = a.entries; const c = b.homeSearchPreferences.criteria, mine = pack(), last = keep.get(MINE)
  // 這台沒有動過（或都是不限）就用帳號裡的；登入前才剛調好的，照現在的存回去
  if (mine === last || !some()) { if (c) unpack(c); else if (mine === last) app.clear(true); const next = pack(); keep.set(MINE, next); if (next !== mine) app.redo() }
  ready = true; changed(); count(); if (page.classList.contains('open')) draw()
  const todo = keep.get(TODO); keep.set(TODO, null); if (todo && Date.now() - todo.at < 6e5) await add(todo.s) // 登入前按的那顆星號
}
async function leave() {
  if (wait) await store(); user = null; list = null; ready = false; for (const k of [IN, MINE, TODO]) keep.set(k, null)
  if (page.classList.contains('open')) close(); count(); await firebase().then((f) => f.signOut(f.a)).catch(() => {})
}
let watching = false
function watch() {
  if (watching) return; watching = true
  firebase().then((f) => f.onAuthStateChanged(f.a, (u) => {
    if (u?.uid === user?.uid) { if (!u) keep.set(IN, null); return }
    if (!u) return leave(); user = u; keep.set(IN, true); read().catch(() => { if (user) say('收藏和條件沒有讀到，請重新整理這一頁') })
  })).catch(() => { watching = false; if (keep.get(IN)) say('登入服務沒有載入，請重新整理這一頁') })
}
export function start(o) {
  app = o; $('.body').append(page); $('.head').append(wipe('', '清掉條件'))
  $('.mine').onclick = () => { if (!user) return keep.get(IN) ? say('還在登入，請等一下再按') : login(); if (app.phone()) app.enter('saved'); else { state.mine = !state.mine; app.screen(); if (state.mine) $('h2', page).focus() } }
  document.addEventListener('visibilitychange', () => { if (document.hidden && wait) store() })
  app.loaded.then(() => { if (keep.get(IN)) watch() }) // 地圖先畫好再載登入的程式
}
