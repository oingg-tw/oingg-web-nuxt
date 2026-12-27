// 安盈選房的檢查：清單與試算另外重算一次，再走一遍操作、無障礙與窄螢幕。用法：node estate/build.mjs && node estate/check.mjs
// 上線後看真的那一份：BASE=https://estate.oingg.com node estate/check.mjs。data/in/ 的原始檔不在版控裡，沒有的話清單跟 towns.json 比
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { WAYS } from './src/ways.js'

const at = f => new URL(f, import.meta.url), read = f => readFileSync(at(f), 'utf8').replace(/^\uFEFF/, '')
const n = s => s.replaceAll('臺', '台'), num = s => Number(String(s).replaceAll(',', '')), one = v => Math.round(v * 10) / 10, two = v => Math.round(v * 100) / 100
const { towns } = JSON.parse(read('data/towns.json'))

/* 本機預覽：網址對應與標頭跟 Cloudflare 的靜態檔一樣（/airbnb 是 airbnb.html，找不到給 404.html） */
let { BASE } = process.env, server
if (!BASE) {
  const headers = read('dist/_headers').split('\n').filter(l => /^ {2}\S/.test(l)).map(l => l.trim().split(/:\s*(.*)/s)), TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain; charset=utf-8', ico: 'image/x-icon' }
  server = createServer((q, r) => {
    const path = q.url.split('?')[0], f = ['', '.html'].map(x => `dist${path === '/' ? '/index' : path}${x}`).find(x => /\.\w+$/.test(x) && existsSync(at(x))) ?? 'dist/404.html'
    for (const [k, v] of headers) r.setHeader(k, v)
    r.statusCode = f.endsWith('404.html') ? 404 : 200; r.setHeader('content-type', TYPE[f.split('.').at(-1)]); r.end(readFileSync(at(f)))
  }); await new Promise(s => server.listen(0, '127.0.0.1', s)); BASE = `http://127.0.0.1:${server.address().port}`
}

/* 每一頁第一次打開時符合的地方 */
const want = {
  home: t => !t.w && t.e[0] >= 10 && one(t.e[1] * 30 / (t.i / 10)) <= 20 && t.n >= t.a[0] * .9995,
  'buy-day': t => t.b[0] >= 30 && t.b[4] >= 20 && t.h[0] >= 10 && t.h[2] <= 1200,
  'buy-month': t => t.e[0] >= 10 && t.e[3] >= 10 && one(t.e[4] * 20 * 12 / Math.round(t.e[1] * 20) / 100) >= 3 && t.e[1] * 20 <= 800 && t.e[4] * 20 >= 10000,
  'rent-day': t => t.b[0] >= 10 && t.b[4] >= 20 && t.y[0] >= 10 && t.y[1] <= 30000,
  'rent-month': t => t.q.p[1][0] >= 10 && t.r[0] >= 10 && two(3 * t.r[1] / t.q.p[1][1]) >= 1.2 && t.q.p[1][1] <= 40000 && t.r[1] >= 5000
}
// 0. towns.json 跟原始檔對得起來（有原始檔的電腦才跑）；公開的檔不帶不到 10 家、10 筆的數字
if (existsSync(at('data/in/map.json'))) {
  const csv = f => read(`data/in/${f}.csv`).trim().split(/\r?\n/).slice(1).map(l => l.split(',')), raw = new Map(JSON.parse(read('data/in/map.json')).towns.map(t => [t.c + t.t, t]))
  const rent = new Map(csv('rent-12m').map(r => [n(r[0] + r[1]) + r[2], r])), rooms = new Map(csv('rent-rooms-12m').map(r => [n(r[0] + r[1]) + r[2] + r[3], r])), whole = new Map(csv('rent-house-36m').map(r => [n(r[0] + r[1]), r]))
  const inns = new Map(); { let c, span; for (const line of read('data/in/occupancy-2025.txt').split(/\r?\n/)) { const h = line.match(/^\f?\s*(\S+)\s+各鄉鎮民宿\s+營運報表/); if (h) { c = n(h[1]); continue } if (/各縣市民宿營運報表/.test(line)) c = null; const p = line.match(/資料期間：\s*\d+\s*年\s*(\d+)\s*月\s*至\s*\d+\s*年\s*(\d+)\s*月/); if (p) span = `${p[1]}-${p[2]}`; const r = line.match(/^\f?\s*[\d.]+%\s+(\S+)\s+([\d,]+)\s+([\d,]+)\s+([\d.]+)%\s+[\d,]+\s+([\d,]+)\s+([\d,]+)/); if (r && c && span === '1-12') inns.set(c + n(r[1]), r) } }
  for (const t of towns) {
    const m = raw.get(t.c + t.t), k = t.w ? t.c + t.c : t.c + t.t
    assert.deepEqual([t.n, ...t.a, t.i], [m.n, m.n5, m.y, m.m, m.o, m.i], t.t)
    for (const [a, b, name] of [['e', 'e', '電梯大樓'], ['p', 'p', '公寓'], ['h', 't', '透天']]) {
      const h = m.h?.[b], r = rent.get(k + name); assert.deepEqual(t[a], [...h?.[0] >= 10 ? [h[0], h[2], h[4]] : [h?.[0] ?? 0, 0, 0], ...+r?.[8] >= 10 ? [+r[8], +r[10], +r[9]] : [+(r?.[8] ?? 0), 0, 0]], t.t + name)
      ;['2房', '3房', '4房以上'].forEach((q, i) => { const x = rooms.get(k + name + q); assert.deepEqual(t.q[a][i], +x?.[4] >= 10 ? [+x[4], +x[5]] : [+(x?.[4] ?? 0)], t.t + name + q) })
    }
    const y = whole.get(k); assert.deepEqual(t.y, +y?.[2] >= 10 ? [+y[2], +y[3]] : [+(y?.[2] ?? 0)])
    const s = inns.get(t.c + t.t); if (t.b[0] >= 10 && num(s?.[2] ?? 0)) assert.deepEqual(t.b.slice(2), [+s[4], num(s[5]), Math.round(num(s[6]) / (num(s[2]) / 365) / 1e3) / 10], t.t); else assert.equal(t.b.length, 2, t.t)
  }
  console.log('towns.json 跟原始檔一樣，不到 10 家、10 筆的都沒有數字')
}

const browser = await chromium.launch()
async function open(way = 'home', o = {}) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o }), p = await c.newPage(); p.bad = []
  p.on('pageerror', e => p.bad.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/cloudflareinsights/.test(m.text())) p.bad.push(m.text()) })
  await p.goto(BASE + WAYS[way].path); await p.waitForFunction(() => document.querySelectorAll('.t').length > 300 && document.querySelector('.head h2 b')); await p.waitForTimeout(200); return p
}
const text = (p, s) => p.locator(s).innerText(), set = (p, name, value) => p.locator(`[name=${name}][value=${value}]`).check({ force: true }), path = p => new URL(p.url()).pathname
const done = async p => { assert.deepEqual(p.bad, []); await p.context().close() }

// 1. 五頁的標題、符合的清單
for (const [way, f] of Object.entries(want)) {
  const p = await open(way), rows = await p.locator('tbody button').evaluateAll(l => l.map(x => x.querySelector('small').textContent + x.firstChild.textContent)), hits = towns.filter(f).map(t => t.c + t.t)
  assert.deepEqual([...rows].sort(), hits.sort(), way); assert.equal(num((await text(p, '.head h2')).match(/\d+/)[0]), hits.length); assert.equal(await p.locator('.t.hit').count(), hits.length)
  assert.equal(await p.title(), WAYS[way].title); assert.equal(await text(p, 'h1'), WAYS[way].h1); assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), 'https://estate.oingg.com' + WAYS[way].path)
  console.log(way, hits.length, '區'); await done(p)
}
// 2. 試算：等額本息用逐月攤還另外算一次
{ const p = await open('buy-day'), fill = async o => { for (const [k, v] of Object.entries(o)) await p.locator('#f-' + k).fill(String(v)) }
  await set(p, 'tab', 'sum'); await fill({ price: '1,000', down: 30, rate: 2.4, years: 30, fit: 200, rooms: 4, adr: 2500, cost: 500, fix: 10000 })
  let lo = 0, hi = 1e6; for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; let left = 7e6; for (let i = 0; i < 360; i++) left = left * 1.002 - m; if (left > 0) lo = m; else hi = m }
  const nights = Math.ceil((12 * (lo + 10000) + 2e5) / (4 * 2000)); assert.match(await text(p, '.ans strong'), new RegExp(`住滿 ${nights} 晚`)); assert.match(await text(p, '.ans .note'), new RegExp(Math.round(lo).toLocaleString('en-US')))
  await fill({ rate: 0 }); assert.match(await text(p, '.ans .note'), new RegExp(Math.round(7e6 / 360).toLocaleString('en-US')))
  await fill({ adr: 400 }); assert.match(await text(p, '.ans strong'), /打不平/); await fill({ adr: 900 }); assert.match(await text(p, '.ans strong'), /住滿 346 晚/); await fill({ adr: 800 }); assert.match(await text(p, '.ans strong'), /365 晚都住滿，也打不平/)
  await fill({ adr: '' }); assert.equal(await text(p, '.ans strong'), '－'); assert.match(await text(p, '.ans .note'), /每晚收/); await fill({ adr: '"><b>x' }); assert.equal(await text(p, '.ans strong'), '－'); await fill({ rooms: 0, adr: 2500 }); assert.match(await text(p, '.ans .note'), /幾間房/)
  await p.locator('tbody button').nth(4).click(); assert.equal(await p.locator('#f-price').inputValue(), '1,000'); await done(p) }
{ const p = await open('rent-month'); await set(p, 'tab', 'sum'); for (const [k, v] of Object.entries({ pay: 30000, years2: 2, fit: 24, rooms: 4, let: 10, fix: 2000 })) await p.locator('#f-' + k).fill(String(v))
  assert.match(await text(p, '.ans strong'), /每間收到 12,600 元才打平/); await done(p) } // （30,000＋2,000）×12＋24 萬÷2 年，除以 4 間 10 個月
console.log('試算跟另外算的一樣')
// 3. 換做法：選到的地方不變、網址與標題跟著、上一次的條件留著；重新整理還在同一頁
{ const p = await open('buy-day'), town = await text(p, '.card h2'); assert.ok(town)
  await set(p, 'own', 'rent'); assert.equal(await text(p, '.card h2'), town); assert.equal(path(p), '/airbnb/rent-day'); assert.equal(await p.title(), WAYS['rent-day'].title)
  await set(p, 'mode', 'month'); assert.equal(path(p), '/airbnb/rent-month'); assert.equal((await text(p, '.rule')).replace(/\n/g, ''), WAYS['rent-month'].rule)
  await p.locator('.cond button').first().click(); assert.equal(await p.locator('.cond').count(), 2); assert.equal(await p.evaluate(() => document.activeElement.id), 'a-times')
  await set(p, 'own', 'buy'); assert.equal(await p.locator('.cond').count(), 3); await set(p, 'own', 'rent'); assert.equal(await p.locator('.cond').count(), 2)
  await p.locator('.add .chip').first().click(); assert.equal(await p.locator('.cond').count(), 3); assert.equal(await p.evaluate(() => document.activeElement.type), 'range')
  await p.keyboard.press('Escape'); assert.equal(await p.locator('.card').isVisible(), false)
  await p.locator('[name=own]:checked').focus(); await p.keyboard.press('ArrowLeft'); assert.equal(path(p), '/airbnb/buy-month')
  await p.locator('tbody button').first().click(); assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H2'); await set(p, 'tab', 'visit'); await p.locator('.list input').first().check(); assert.match(await text(p, '.done'), /已經確認 1 件/)
  await set(p, 'own', 'rent'); assert.match(await text(p, '.done'), /這 9 件，已經確認 1 件/)
  await p.reload(); await p.waitForFunction(() => document.querySelector('.head h2 b')); assert.equal(await p.locator('[name=own]:checked').getAttribute('value'), 'rent'); assert.equal(await p.locator('[name=mode]:checked').getAttribute('value'), 'month'); await done(p) }
// 自己住：換成透天，價錢的條件跟著換；成交太少的畫斜線
{ const p = await open('home'); await p.locator('.add .chip', { hasText: '每坪單價' }).click(); await p.locator('#type').selectOption('h'); assert.equal(await p.evaluate(() => document.activeElement.id), 'type'); assert.match(await text(p, '.conds'), /透天總價\s*1,200 萬元以下/)
  const drawn = await p.locator('.t').evaluateAll(l => l.filter(x => x.style.fill.includes('hatch')).length); assert.ok(drawn > 0); assert.equal(num((await text(p, '.note')).match(/\d+/)[0]), drawn); assert.match(await text(p, '.legend'), /不到 10 筆或沒有資料/); await done(p) }
console.log('換做法、條件、清單的勾都留得住')
// 4. 滾輪放大、點地圖選得到對的地方；沒有民宿的地方說清楚，換看月租
{ const p = await open('buy-day'); await p.keyboard.press('Escape')
  const middle = () => p.evaluate(() => { const e = [...document.querySelectorAll('.t')].find(x => x.t.c === '台北市' && x.t.t === '大安區'), b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, b.width] })
  for (let i = 0; i < 12 && (await middle())[2] < 60; i++) { const [x, y] = await middle(); await p.mouse.move(x, y); await p.mouse.wheel(0, -100); await p.waitForTimeout(60) }
  const [x, y] = await middle(); await p.mouse.click(x, y); assert.equal(await text(p, '.card h2'), '台北市大安區'); assert.match(await text(p, '.say'), /大安區沒有登記的民宿，全台北市也只有 1 家/)
  await p.locator('.swap').click(); assert.equal(path(p), '/airbnb/buy-month'); assert.equal(await text(p, '.card h2'), '台北市大安區'); await done(p) }
console.log('點地圖選得到對的地方')
// 5. 每一區、每一頁、每一個分頁都打得開，沒有 NaN、undefined
{ let seen = 0; for (const way of ['home', 'buy-day']) { const p = await open(way), out = await p.evaluate(async () => { const bad = []; let seen = 0
    const look = at => { seen++; const s = document.querySelector('.card').innerText; if (/NaN|undefined|null|Infinity/.test(s)) bad.push(at + s.slice(0, 80)) }
    const press = (name, value) => { const r = document.querySelector(`[name=${name}][value=${value}]`); if (!r.checked) r.click() }
    for (const w of document.querySelector('[name=own]') ? [['buy', 'day'], ['buy', 'month'], ['rent', 'day'], ['rent', 'month']] : [null]) { if (w) { press('own', w[0]); press('mode', w[1]) }
      for (const e of document.querySelectorAll('.t')) { e.dispatchEvent(new MouseEvent('click', { bubbles: true })); if (!w) look(e.t.t); else for (const k of ['area', 'sum', 'visit']) { press('tab', k); look(`${w} ${e.t.c}${e.t.t} ${k}`) } } if (w) press('tab', 'area') }
    return { bad: bad.slice(0, 10), seen } }); assert.deepEqual(out.bad, []); seen += out.seen; await done(p) } console.log(seen, '張卡片都沒有壞掉的數字') }
// 6. 讀不到資料要說；找不到的網址是 404；標頭在
{ const c = await browser.newContext(), p = await c.newPage(); await p.route('**/towns.json', r => r.abort()); await p.goto(BASE + '/'); await p.waitForFunction(() => /沒有載入/.test(document.querySelector('.head h2').textContent)); await c.close() }
{ const r = await fetch(BASE + '/airbnb/nothing'), h = (await fetch(BASE + '/')).headers; assert.equal(r.status, 404); assert.match(await r.text(), /找不到這一頁/); assert.equal(h.get('x-robots-tag'), 'noindex'); assert.match(h.get('content-security-policy'), /default-src 'none'/); assert.equal(h.get('set-cookie'), null) }
// 7. 無障礙與窄螢幕：每一頁、每個分頁、打開條件
for (const [name, o] of [['桌機淺色', {}], ['桌機深色', { colorScheme: 'dark' }], ['手機', { viewport: { width: 390, height: 844 } }], ['320 寬', { viewport: { width: 320, height: 640 } }]]) for (const way of Object.keys(want)) {
  const p = await open(way, o), look = async (at) => {
    const r = await new AxeBuilder({ page: p }).analyze(); assert.deepEqual(r.violations.map(v => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 160)}`), [], `${name} ${way} ${at}`)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), `${name} ${way} ${at} 整頁捲動`)
  }
  await look('打開')
  if (o.viewport) { await p.locator('.legend a').click(); assert.ok(await p.locator('#sources').isVisible()); await look('條件'); await p.locator('tbody button').first().click() }
  for (const tab of way === 'home' ? ['area'] : ['area', 'sum', 'visit']) { if (way !== 'home') await set(p, 'tab', tab); await look(tab) }
  await done(p)
}
console.log('axe 沒有違規，四種寬度與深淺色都不用左右捲'); await browser.close(); server?.close()
