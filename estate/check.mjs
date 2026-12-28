// 安盈選房的檢查：清單與試算另外重算一次，再走一遍操作、無障礙與窄螢幕。用法：node estate/build.mjs && node estate/check.mjs
// 上線後看真的那一份：BASE=https://estate.oingg.com node estate/check.mjs。data/in/ 的原始檔不在版控裡，沒有的話清單跟 towns.json 比
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { FLOOD_SIM, WAYS } from './src/ways.js'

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

/* 每一頁拉到 DIAL 這幾個數字時符合的地方，和還沒篩選時用哪個數字上色 */
const DIAL = { home: { years: 20, pop: 0 }, 'buy-day': { rev: 20, price: 1200, cnt: 30 }, 'buy-month': { yield: 3, cost: 800, rent: 10000 }, 'rent-day': { rev: 20, house: 30000, cnt: 10 }, 'rent-month': { times: 1.2, floor: 40000, room: 5000 } }
const rev = t => t.b[0] >= 10 && t.b.length > 2 ? t.b[4] : null, SHADE = { home: t => t.e[0] >= 10 ? one(t.e[1] * 30 / (t.i / 10)) : null, 'buy-day': rev, 'rent-day': rev, 'buy-month': t => t.e[0] >= 10 && t.e[3] >= 10 ? one(t.e[4] * 20 * 12 / Math.round(t.e[1] * 20) / 100) : null, 'rent-month': t => t.q.p[1][0] >= 10 && t.r[0] >= 10 ? two(3 * t.r[1] / t.q.p[1][1]) : null }
const want = {
  home: t => t.e[0] >= 10 && one(t.e[1] * 30 / (t.i / 10)) <= 20 && t.n >= t.a[0] * .9995,
  'buy-day': t => t.b[0] >= 30 && t.b[4] >= 20 && t.h[0] >= 10 && t.h[2] <= 1200,
  'buy-month': t => t.e[0] >= 10 && t.e[3] >= 10 && one(t.e[4] * 20 * 12 / Math.round(t.e[1] * 20) / 100) >= 3 && t.e[1] * 20 <= 800 && t.e[4] * 20 >= 10000,
  'rent-day': t => t.b[0] >= 10 && t.b[4] >= 20 && t.h[3] >= 10 && t.h[5] <= 30000,
  'rent-month': t => t.q.p[1][0] >= 10 && t.r[0] >= 10 && two(3 * t.r[1] / t.q.p[1][1]) >= 1.2 && t.q.p[1][1] <= 40000 && t.r[1] >= 5000
}
// 0. towns.json 跟原始檔對得起來（有原始檔的電腦才跑）；公開的檔不帶不到 10 家、10 筆的數字
if (existsSync(at('data/in/map.json'))) {
  const csv = f => read(`data/in/${f}.csv`).trim().split(/\r?\n/).slice(1).map(l => l.split(',')), raw = new Map(JSON.parse(read('data/in/map.json')).towns.map(t => [t.c + t.t, t]))
  const spots = csv('homestay-zones').filter(r => r[5]), none = Math.round(spots.reduce((s, r) => s + +r[9], 0) / spots.reduce((s, r) => s + +r[4], 0) * 100) // 沒有非都市土地圖的金門、連江不算
  for (const f of ['src/app.js', 'src/page.html']) assert(read(f).includes(`全台登記的民宿有 ${none}% `), `${f}：四種分區都不在的是 ${none}%`)
  // 房價與月租：全國看數據核心中臺的兩份，新竹市、嘉義市的五個區看政府資料後台的
  const hm = JSON.parse(read('data/in/hm-2026-08.json')), [Y, M] = hm.yearMonth.split('-').map(Number), when = `${M === 12 ? Y : Y - 1} 年 ${M % 12 + 1} 月～${Y} 年 ${M} 月`; for (const f of ['src/app.js', 'src/page.html']) assert(read(f).includes('行情：' + when), f + ' 的期間')
  const by = d => new Map(d.townships.filter(t => t.townshipName).map(t => [n(t.countyName + t.townshipName), t])), price = by(hm), lets = by(JSON.parse(read('data/in/rents-2026-08.json'))), csv8 = f => csv('2026-08/' + f).map(r => (r[0].length === 1 ? r.slice(1) : r)), alone = csv8('rent-one-address').map(r => n(r[1] + r[2]) + r[3] + r[4]) // 房價那份第一欄是縣市代碼
  const NAME = { e: ['電梯大樓', 'elevator_building'], p: ['公寓', 'apartment'], h: ['透天', 'townhouse'], u: ['獨立套房', 'private_suite'], g: ['分租套房', 'shared_suite'], r: ['分租雅房', 'shared_room'] }, five = k => /^(新竹市|嘉義市)/.test(k), near = (a, b, d) => Math.abs(a - b) <= d
  const let5 = (k, name, q = '') => { if (alone.includes(k + name + q)) return [-1, 0, 1]; const r = csv8(q || name === '分租雅房' ? 'rent-rooms-12m' : 'rent-12m').find(r => n(r[0] + r[1]) === k && r[2] === name && (q || name === '分租雅房' ? r[3] === q : true)), a = r ? q || name === '分租雅房' ? [+r[4], +r[5], 1] : [+r[8], +r[9], 1] : [0, 0, 1]; if (a[0] >= 10) return a; if (name === '透天' && !q) { const w = csv8('rent-house-36m').find(r => n(r[0] + r[1]) === k); if (w) return [+w[2], +w[2] >= 10 ? +w[3] : 0, 3] } return [a[0], 0, 1] }
  const letOf = (k, a, bed = 'total') => { if (five(k)) return let5(k, NAME[a][0], { bedroom_2: '2房', bedroom_3: '3房', bedroom_4_over: '4房以上' }[bed] ?? ''); const x = lets.get(k).rents.find(x => (x.rentalType === NAME[a][1] || x.buildingGroup === NAME[a][1]) && x.bedroomGroup === bed); return x.medianMonthlyRentNtdNullReason === 'concentrated_samples' ? [-1, 0, 3] : x.medianMonthlyRentNtd === null ? [x.rentSampleCount, 0, 3] : [x.rentSampleCount, Math.round(x.medianMonthlyRentNtd), x.rentWindowMonths / 12] }
  let sales = 0
  const inns = new Map(); { let c, span; for (const line of read('data/in/occupancy-2025.txt').split(/\r?\n/)) { const h = line.match(/^\f?\s*(\S+)\s+各鄉鎮民宿\s+營運報表/); if (h) { c = n(h[1]); continue } if (/各縣市民宿營運報表/.test(line)) c = null; const p = line.match(/資料期間：\s*\d+\s*年\s*(\d+)\s*月\s*至\s*\d+\s*年\s*(\d+)\s*月/); if (p) span = `${p[1]}-${p[2]}`; const r = line.match(/^\f?\s*[\d.]+%\s+(\S+)\s+([\d,]+)\s+([\d,]+)\s+([\d.]+)%\s+[\d,]+\s+([\d,]+)\s+([\d,]+)/); if (r && c && span === '1-12') inns.set(c + n(r[1]), r) } }
  for (const t of towns) {
    const m = raw.get(t.c + t.t), k = t.c + t.t
    assert.deepEqual([t.n, ...t.a, t.i], [m.n, m.n5, m.y, m.m, m.o, m.i], t.t)
    for (const [a, name] of [['e', '電梯大樓'], ['p', '公寓'], ['h', '透天']]) {
      const [c, v, y] = letOf(k, a); assert.deepEqual([t[a][3], t[a][5], t[a][6]], [c, v, y], k + name + '的月租')
      ;['bedroom_2', 'bedroom_3', 'bedroom_4_over'].forEach((q, i) => assert.deepEqual(t.q[a][i], letOf(k, a, q), k + name + q))
      if (five(k)) { const h = csv8('township-12m').find(r => n(r[0] + r[1]) === k && r[2] === name), c = a === 'h' ? +h[8] : +h[3]; sales += c; assert.deepEqual([t[a].slice(0, 3), t.k[a]], [[c, +h[5], a === 'h' ? +h[7] : 0], [+h[4], +h[6]]], k + name); continue }
      const b = price.get(k).buildingGroups.find(b => b.buildingGroup === NAME[a][1]), c1 = a === 'h' ? b.totalPriceSampleCount : b.pricePerSqmSampleCount, per = 3.305785 / 1e4; sales += c1
      if (v) assert(near(t[a][4], b.medianRentPerSqm * 3.305785, .51), k + name + '每坪月租')
      if (b.medianPricePerSqmNullReason === 'concentrated_samples') assert.deepEqual([t[a].slice(0, 3), t.k[a]], [[-1, 0, 0], undefined], k + name)
      else if (b.medianPricePerSqm === null || (a === 'h' && b.medianTotalPriceNtd === null)) assert(t[a][0] >= 0 && t[a][0] < 10 && !t[a][1] && !t[a][2] && !t.k[a], k + name)
      else assert(t[a][0] === c1 && c1 >= 10 && near(t[a][1], b.medianPricePerSqm * per, .051) && near(t.k[a][0], b.p25PricePerSqm * per, .051) && near(t.k[a][1], b.p75PricePerSqm * per, .051) && (a === 'h' ? near(t.h[2], b.medianTotalPriceNtd / 1e4, .51) : t[a][2] === 0), k + name)
    }
    for (const a of ['u', 'g', 'r']) assert.deepEqual(t[a], letOf(k, a), k + NAME[a][0])
    const s = inns.get(t.c + t.t); if (t.b[0] >= 10 && num(s?.[2] ?? 0)) assert.deepEqual(t.b.slice(2), [+s[4], num(s[5]), Math.round(num(s[6]) / (num(s[2]) / 365) / 1e3) / 10], t.t); else assert.equal(t.b.length, 2, t.t)
    if (t.o) assert.ok(t.o.every(x => x <= t.b[0]) && t.o.reduce((a, x) => a + x) >= t.b[0], t.t + '的土地') // 每一家至少算進一種
  }
  assert(read('src/page.html').includes(`共 ${sales.toLocaleString('en-US')} 筆`), `頁面上的筆數應該是 ${sales}`)
  { const e = hm.townships.map(t => t.buildingGroups.find(b => b.buildingGroup === 'elevator_building')), sum = k => e.reduce((s, b) => s + (b[k] ?? 0), 0); assert(near(sum('parkingBreakdownMissingCount') / sum('transactionCount'), .4, .01), '大樓四成沒有寫車位多少錢') }
  console.log('towns.json 跟原始檔一樣，不到 10 家、10 筆的都沒有數字')
}

const browser = await chromium.launch()
const ready = async p => { await p.waitForFunction(() => document.querySelectorAll('.t').length > 300 && /\d/.test(document.querySelector('.go b').textContent) && !document.body.classList.contains('arriving')); await p.waitForTimeout(200) }
async function open(way = 'home', o = {}) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o }), p = await c.newPage(); p.bad = []
  p.on('pageerror', e => p.bad.push(e.message)); p.on('console', m => { if (m.type() === 'error') p.bad.push(m.text()) })
  await p.goto(BASE + (WAYS[way]?.path ?? way)); await ready(p); return p
}
const text = (p, s) => p.locator(s).innerText(), set = (p, name, value) => p.locator(`[name=${name}][value=${value}]`).check({ force: true }), path = p => new URL(p.url()).pathname
const dial = async (p, o) => { await p.evaluate(o => { for (const [k, v] of Object.entries(o)) { const i = document.querySelector('#c-' + k); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })) } }, o); await p.waitForTimeout(80) }
const done = async p => { assert.deepEqual(p.bad, []); await p.context().close() }

// 1. 五頁的標題；一打開什麼都不篩，照數字分四階上色；拉了條件，符合的清單
for (const [way, f] of Object.entries(want)) {
  const p = await open(way)
  { const cuts = (await p.locator('.legend .scale').textContent()).split('）')[1], look = await p.locator('.t').evaluateAll(l => l.map(e => [e.t.c + e.t.t, e.getAttribute('class')])), at = new Map(towns.map(t => [t.c + t.t, SHADE[way](t)])), group = [[], [], [], []]
    assert.deepEqual(await p.locator('.cond b').allInnerTexts(), Object.keys(DIAL[way]).map(() => '不限')); assert.equal(await p.locator('.t.hit').count(), 0); assert.match(await text(p, '.head h2'), /^368 個鄉鎮市區$/); assert.match(await text(p, '.note'), new RegExp(`^其中 ${[...at.values()].filter(v => v === null).length} 個`))
    for (const [t, c] of look) { const v = at.get(t), s = c.match(/ s(\d)/)?.[1]; if (v === null) assert.equal(c, 't', t); else group[s].push(v) }
    const edges = group.slice(1).map(g => Math.min(...g)); assert.ok(group.every((g, i) => g.length >= 3 && (!i || Math.max(...group[i - 1]) < edges[i - 1])), way + ' 的四階'); assert.ok(/^[\d.,]+$/.test(cuts), cuts)
    await dial(p, DIAL[way]) }
  const rows = await p.locator('tbody button').evaluateAll(l => l.map(x => x.querySelector('small').textContent + x.firstChild.textContent)), hits = towns.filter(f).map(t => t.c + t.t)
  assert.deepEqual([...rows].sort(), hits.sort(), way); assert.equal(num((await text(p, '.head h2')).match(/\d+/)[0]), hits.length); assert.equal(await p.locator('.t.hit').count(), hits.length)
  assert.equal(await p.title(), WAYS[way].title); assert.equal(await text(p, 'h1'), WAYS[way].h1); assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), 'https://estate.oingg.com' + WAYS[way].path)
  if (way.endsWith('month')) { const t = towns.find(t => t.u[0] >= 10 && t.g[0] >= 10 && t.e[3] >= 10); await p.evaluate(k => [...document.querySelectorAll('.t')].find(e => e.t.c + e.t.t === k).dispatchEvent(new MouseEvent('click', { bubbles: true })), t.c + t.t); assert.match(await text(p, '.kinds'), new RegExp(`獨立套房\\s+${t.u[1].toLocaleString('en-US')}`)) } // 12-28 社區摘要蓋掉過這個數字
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
  { const before = await text(p, '.head h2'); await p.locator('.add .chip').first().click(); assert.equal(await p.locator('.cond').count(), 3); assert.equal(await p.evaluate(() => document.activeElement.type), 'range'); assert.equal(await p.locator('.cond b').last().innerText(), '不限'); assert.equal(await text(p, '.head h2'), before)
    for (let i = 0; i < 8; i++) await p.keyboard.press('ArrowRight'); await p.waitForTimeout(60); assert.notEqual(await p.locator('.cond b').last().innerText(), '不限'); assert.notEqual(await text(p, '.head h2'), before) }
  await p.keyboard.press('Escape'); assert.equal(await p.locator('.card').isVisible(), false)
  await p.locator('[name=own]:checked').focus(); await p.keyboard.press('ArrowLeft'); assert.equal(path(p), '/airbnb/buy-month')
  await p.locator('tbody button').first().click(); assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H2'); await set(p, 'tab', 'visit'); await p.locator('.list input').first().check(); assert.match(await text(p, '.done'), /已經確認 1 件/)
  await set(p, 'own', 'rent'); assert.match(await text(p, '.done'), /這 9 件，已經確認 1 件/)
  await p.reload(); await ready(p); assert.equal(await p.locator('[name=own]:checked').getAttribute('value'), 'rent'); assert.equal(await p.locator('[name=mode]:checked').getAttribute('value'), 'month')
  // 自己選的條件：重新整理、換到自己住再回來都還在；新的分頁是一開始的樣子
  const mine = await text(p, '.conds'); await p.locator('.bar nav a').first().click(); await ready(p); await p.locator('.cond button').first().click(); await p.locator('.bar nav a').last().click(); await ready(p); await set(p, 'own', 'rent'); await set(p, 'mode', 'month'); assert.equal(await text(p, '.conds'), mine)
  await p.locator('.bar nav a').first().click(); await ready(p); assert.equal(await p.locator('.cond').count(), 1); await done(p) }
// 自己住：換成透天，價錢的條件跟著換；成交太少的畫斜線
{ const p = await open('home'); await dial(p, DIAL.home); await p.locator('.add .chip', { hasText: '每坪單價' }).click(); await p.locator('#type').selectOption('h'); assert.equal(await p.evaluate(() => document.activeElement.id), 'type'); assert.match(await text(p, '.conds'), /透天總價\s*不限/)
  const drawn = await p.locator('.t').evaluateAll(l => l.filter(x => x.style.fill.includes('hatch')).length); assert.ok(drawn > 0); assert.equal(num((await text(p, '.note')).match(/\d+/)[0]), drawn); assert.match(await text(p, '.legend'), /資料不夠/); await done(p) }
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
{ const c = await browser.newContext(), p = await c.newPage(); await p.route('**/towns.json', r => r.abort()); await p.goto(BASE + '/'); await p.waitForFunction(() => /沒有載入/.test(document.querySelector('.head h2').textContent) && /沒有載入/.test(document.querySelector('.edit').textContent)); await c.close() }
{ const r = await fetch(BASE + '/airbnb/nothing'), h = (await fetch(BASE + '/')).headers; assert.equal(r.status, 404); assert.match(await r.text(), /找不到這一頁/); assert.equal(h.get('x-robots-tag'), 'noindex'); assert.match(h.get('content-security-policy'), /default-src 'none'/); assert.equal(h.get('set-cookie'), null) }
// 7. 手機：地圖從頭到尾都佔大半，點哪個條件就只調哪個，返回鍵一次退一層
const PHONE = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true } // iPhone 的 Safari 扣掉網址列和工具列
{ const map = p => p.evaluate(() => { const m = document.querySelector('.map').getBoundingClientRect(), b = [...document.querySelectorAll('.tune, .spot')].find(x => x.offsetHeight).getBoundingClientRect(); return (b.left > m.left + 9 ? m.height : b.top - m.top) / innerHeight })
  const spot = p => p.locator('.spot h2').innerText(), count = async p => num((await text(p, '.go b')).match(/\d+/)[0]), drag = (p, v) => p.locator('.edit input').evaluate((i, v) => { i.value = v === 'loose' ? (i.className === 'max' ? i.max : i.min) : v; i.dispatchEvent(new Event('input', { bubbles: true })) }, v).then(() => p.waitForTimeout(80))
  const label = (p, name) => p.locator('.names text', { hasText: new RegExp('^' + name) }).first().boundingBox().then(b => [b.x + b.width / 2, b.y + b.height / 2]), shown = p => p.evaluate(() => [...document.querySelectorAll('.map, .tune, .spot')].map(e => e.innerText ?? '').join('')).then(t => t.replace(/\s/g, ''))
  for (const [way, size, least] of [['home', [390, 664], .7], ['home', [375, 553], .65], ['buy-day', [390, 664], .7], ['buy-month', [375, 553], .65], ['rent-day', [320, 568], .65], ['rent-month', [390, 664], .7]]) {
    const p = await open(way, { ...PHONE, viewport: { width: size[0], height: size[1] } }), n = await p.locator('.tile[aria-pressed]').count(), hits = await count(p); assert.ok(await map(p) >= least, `${way} 地圖只有 ${await map(p)}`); assert.doesNotMatch(await shown(p), /。/, `${way} 地圖畫面上有句子`)
    for (let i = 0; i < n; i++) { const t = p.locator('.tile[aria-pressed]').nth(i); await t.click(); await p.waitForTimeout(30); assert.equal(await t.getAttribute('aria-pressed'), 'true'); assert.equal(await p.locator('.tile[aria-pressed=true]').count(), 1); assert.equal(await p.locator('.edit :is(.seg, input[type=range])').count(), 1); assert.equal(await count(p), hits, '只是點開不能改結果'); assert.ok(await map(p) >= least) }
    await done(p)
  }
  const p = await open('home', PHONE), pop = t => one((t.n / t.a[0] - 1) * 100), years = t => t.e[0] >= 10 ? one(t.e[1] * 30 / (t.i / 10)) : null
  assert.equal(await p.locator('.names tspan').count(), 0); await p.locator('#t-pop').click(); await drag(p, 0); await p.locator('#t-years').click(); await drag(p, 15); assert.equal(await text(p, '#t-years b'), '15 年以內'); assert.equal(await count(p), towns.filter(t => years(t) !== null && years(t) <= 15 && pop(t) >= 0).length)
  await drag(p, 'loose'); assert.equal(await text(p, '#t-years b'), '不限'); assert.equal(await count(p), towns.filter(t => pop(t) >= 0).length); await p.locator('#t-pop').click(); await drag(p, 'loose'); assert.equal(await count(p), towns.length) // 全部不限就是全部符合
  await drag(p, 0); await p.locator('#t-years').click(); await drag(p, 20); const all = towns.filter(want.home), town = all.filter(t => t.c === '桃園市')
  assert.match(await p.locator('.names text', { hasText: '桃園' }).textContent(), new RegExp(`^桃園${town.length}$`)); await p.touchscreen.tap(...await label(p, '桃園')); await p.waitForTimeout(500); assert.ok(await p.locator('.all').isVisible())
  await p.touchscreen.tap(...await label(p, '桃園區')); assert.equal(await spot(p), '桃園市桃園區'); assert.equal(await text(p, '.spot small >> nth=0'), `${town.sort((a, b) => years(a) - years(b)).findIndex(t => t.t === '桃園區') + 1}／${town.length}`); assert.match(await text(p, '.facts'), new RegExp(years(town.find(t => t.t === '桃園區')).toFixed(1))); assert.ok(await map(p) >= .7)
  await p.reload(); await ready(p); assert.equal(await spot(p), '桃園市桃園區') // 重新整理還在同一個地方
  await p.locator('.more-of:not(.into)').click(); assert.equal(await text(p, '.card h2'), '桃園市桃園區'); assert.equal(await p.evaluate(() => document.querySelector('.map').inert), true); await p.goBack(); assert.equal(await p.locator('.card').isVisible(), false); assert.equal(await spot(p), '桃園市桃園區')
  await p.goBack(); assert.equal(await p.locator('.spot').isVisible(), false); assert.ok(await p.locator('.tune').isVisible()); await p.locator('.all').click(); await p.waitForTimeout(500); assert.equal(await p.locator('.all').isVisible(), false)
  await p.locator('.go').click(); assert.equal(await p.locator('tbody tr').count(), all.length); await p.locator('tbody button').nth(2).click(); await p.waitForTimeout(400); assert.equal(await text(p, '.spot small >> nth=0'), `3／${all.length}`); const third = await spot(p); await p.locator('.step').nth(1).click(); assert.notEqual(await spot(p), third); assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), '下一個地方'); await p.locator('.step').nth(0).click(); assert.equal(await spot(p), third)
  await p.locator('.spot .x').click(); await p.waitForTimeout(100); assert.ok(await p.locator('.tune').isVisible()); await p.locator('.go').click(); await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(100); assert.equal(await p.locator('.cond').count(), 2); assert.ok(await p.locator('.zoom').isVisible()); assert.equal(await p.evaluate(() => document.querySelector('.map').inert), false); await done(p) }
{ const p = await open('buy-day', PHONE); await p.locator('.edit label', { hasText: '當二房東' }).click(); assert.equal(path(p), '/airbnb/rent-day'); await p.locator('.brief').click(); assert.equal(await text(p, '.head h2'), WAYS['rent-day'].brief); assert.ok((await text(p, '.law')).includes(WAYS['rent-day'].rule)); assert.match(await text(p, '.law'), /10 萬到 100 萬元/); assert.equal(await p.locator('.src').isVisible(), false); await p.goBack()
  await p.locator('.legend a').click(); assert.match(await text(p, '.src'), /政府資料開放授權條款/); assert.equal(path(p), '/airbnb/rent-day'); await p.goBack(); await p.locator('.go').click(); await p.locator('tbody button').first().click(); await p.locator('.more-of:not(.into)').click()
  for (let i = 0; i < 20 && !await p.locator('.swap').count(); i++) { await p.goBack(); await p.locator('.step').nth(1).click(); await p.locator('.more-of:not(.into)').click() } const town = await text(p, '.card h2') // 找一個也有月租行情的
  await p.locator('.swap').click(); assert.equal(path(p), '/airbnb/rent-month'); assert.equal(await text(p, '.card h2'), town); await p.goBack(); assert.equal(await p.locator('.spot h2').innerText(), town); assert.equal(path(p), '/airbnb/rent-month')
  await p.setViewportSize({ width: 750, height: 330 }); await p.waitForTimeout(100); assert.ok(await p.evaluate(() => { const m = document.querySelector('.map').getBoundingClientRect(), s = document.querySelector('.spot').getBoundingClientRect(); return s.left >= m.right - 1 && m.height > 270 && document.documentElement.scrollHeight <= innerHeight })); await done(p) }
console.log('手機：地圖佔六成五以上，點條件、放大、換地方、返回鍵都對')
// 8. 第二層選社區：清單拿那一區的檔另外算一次；走進去、選一個、返回、前進、重新整理
const live = (await (await fetch(BASE + '/towns.json')).json()).towns, town = name => live.find(t => t.c + t.t === name), blocks = async t => (await fetch(`${BASE}/blocks/${t.s[0].replace('/', '-')}.json`)).json()
const inPhone = p => p.evaluate(() => { const m = document.querySelector('.map').getBoundingClientRect(), b = [...document.querySelectorAll('.tune, .spot')].find(x => x.offsetHeight).getBoundingClientRect(); return (b.top - m.top) / innerHeight })
{ let n = 0, blank = []; for (const t of live) { if (!t.s[1]) { blank.push(t.t); continue } n++ } assert.ok(n >= 270, `有社區的只有 ${n} 區`); console.log(n, '區有社區，沒有的', blank.length) }
for (const [name, size] of [['新北市板橋區', [390, 664]], ['桃園市中壢區', [375, 553]], ['金門縣金城鎮', [320, 568]], ['高雄市左營區', null]]) {
  const t = town(name), d = await blocks(t), p = await open('/' + t.s[0], size ? { ...PHONE, viewport: { width: size[0], height: size[1] } } : {}), now = async () => num((await text(p, '.go b')).match(/[\d,]+/)[0])
  const hits = (max, old, beds = 0) => d.list.filter(g => g.k === 'e' && g.y && Math.max(0, 2026 - +g.y.slice(0, 4)) <= old && g.s.some(s => s[4] <= max && (!beds || s[3] === beds))).length
  assert.equal(await text(p, 'h1'), `${t.t}，選哪個社區？`); assert.match(await p.title(), new RegExp(`^${name}，選哪個社區？`)); assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), `https://estate.oingg.com/${t.s[0]}`)
  assert.equal(await now(), d.list.filter(g => g.k === 'e').length, name + '一開始不篩')
  // 離殯葬設施 300 公尺外：公墓拿每一邊上隔 2 公尺的點量，差 10 公尺以內的兩邊都算對
  { const away = g => Math.min(...d.poi.tomb.flatMap(([, x, z, l]) => { if (!l) return [Math.hypot(x - g.x, z - g.z)]; let inside = false; const o = []; for (let i = 0; i < l.length; i += 2) { const j = (i + 2) % l.length, [a, b, u, v] = [l[i], l[i + 1], l[j], l[j + 1]], n = Math.ceil(Math.hypot(u - a, v - b) / .02) || 1; for (let k = 0; k <= n; k++) o.push(Math.hypot(a + (u - a) * k / n - g.x, b + (v - b) * k / n - g.z)); if ((b > g.z) !== (v > g.z) && g.x < (u - a) * (g.z - b) / (v - b) + a) inside = !inside } return inside ? [0] : [o.reduce((a, b) => Math.min(a, b))] })) * 100
    const far = d.list.filter(g => g.k === 'e').map(away), least = far.filter(v => v >= 306).length, most = far.filter(v => v >= 294).length
    if (size) { await set(p, 'group', 'far'); assert.equal(await p.locator('.tile[aria-pressed=true]').getAttribute('id'), 't-tomb'); assert.equal(await now(), far.length, '只是打開圖層不能改結果'); await p.locator('.edit input').evaluate(i => { i.value = 300; i.dispatchEvent(new Event('input', { bubbles: true })) }) } else { await p.locator('#a-tomb').click(); await dial(p, { tomb: 300 }) }
    await p.waitForTimeout(150); const n = await now(); assert.ok(n >= least && n <= most, `${name} 離殯葬設施 300 公尺外 ${n}，應該在 ${least}～${most}`)
    if (size) { assert.ok(await inPhone(p) >= .65); await p.locator('.edit input').evaluate(i => { i.value = 0; i.dispatchEvent(new Event('input', { bubbles: true })) }); await set(p, 'group', 'house') } else await p.locator('#a-tomb').click() }
  if (size) { assert.ok(await inPhone(p) >= .65, `${name} 地圖只有 ${await inPhone(p)}`); assert.doesNotMatch(await p.evaluate(() => [...document.querySelectorAll('.map, .tune')].map(e => e.innerText).join('')), /。/)
    await p.locator('#t-age').click(); await p.locator('.edit input').evaluate(i => { i.value = 10; i.dispatchEvent(new Event('input', { bubbles: true })) }); await p.waitForTimeout(150); assert.equal(await now(), hits(Infinity, 10), name + '十年內'); await p.locator('#t-total').click(); await p.locator('.edit input').evaluate(i => { i.value = 1000; i.dispatchEvent(new Event('input', { bubbles: true })) }); await p.waitForTimeout(150); assert.equal(await now(), hits(1000, 10), name + '十年內、一千萬以下') }
  else { await dial(p, { total: 1500, age: 30 }); assert.equal(await now(), hits(1500, 30), name) }
  await done(p)
}
{ const t = town('新北市板橋區'), p = await open('home', PHONE), spot = () => p.locator('.spot h2').innerText(), tap = () => p.evaluate(() => [...document.querySelectorAll('.t')].find(e => e.t.c + e.t.t === '新北市板橋區').dispatchEvent(new MouseEvent('click', { bubbles: true })))
  await tap(); await p.waitForTimeout(500); if (!await p.locator('.spot .into').count()) { await tap(); await p.waitForTimeout(500) } await p.locator('.spot .into').click(); await p.waitForFunction(() => location.pathname !== '/' && /\d/.test(document.querySelector('.go b').textContent)); assert.equal(path(p), '/' + t.s[0]);
  await p.locator('.go').click(); const first = await p.locator('tbody button').nth(1).evaluate(b => b.firstChild.textContent); await p.locator('tbody button').nth(1).click(); await p.waitForTimeout(400); assert.equal(await spot(), first)
  await p.locator('.more-of:not(.into)').click(); await p.waitForTimeout(250); assert.equal(await text(p, '.card h2'), first); assert.ok(await p.locator('.deals tbody tr').count() > 0); await p.goBack(); await p.waitForTimeout(200)
  await p.reload(); await ready(p); await p.waitForTimeout(300); assert.equal(await spot(), first)
  for (let i = 0; i < 4 && path(p) !== '/'; i++) { await p.goBack(); await p.waitForTimeout(500) } assert.equal(path(p), '/'); assert.equal(await p.title(), WAYS.home.title); await p.goForward(); await p.waitForFunction(() => location.pathname !== '/' && /社區/.test(document.title)); await p.waitForTimeout(500)
  await p.locator('.back').click(); await p.waitForTimeout(400); assert.equal(path(p), '/'); await done(p) }
// 每一區都打得開：檔案齊、沒有壞掉的數字、名稱不是人名；畫面抽六區把每一個社區點過
{ let care = 0, nurse = 0; const name = /負責人|先生|女士|[<>?%]|等[\d一二三四五六七八九十]+[人戶名位]/; let n = 0; for (const t of server ? live.filter(t => t.s[1]) : ['新北市板橋區', '花蓮縣花蓮市', '南投縣埔里鎮'].map(town)) { const d = await blocks(t); assert.equal(d.list.length, t.s[1], t.t); assert.equal(d.i, live.indexOf(t)); assert.ok(!d.poi.lot || /[台新]北/.test(t.c), t.t + '：沒公布的圖層'); care += !!d.poi.care; nurse += !!d.poi.nurse; assert.ok(Object.values(d.poi).flat().every(([a, x, z, l]) => a && !/[<>&]/.test(a) && Number.isFinite(x + z) && (!l || (l.length >= 6 && l.length % 2 === 0 && l.every(Number.isFinite)))), t.t + '的設施'); assert.equal((await fetch(`${BASE}/${t.s[0]}`)).status, 200); assert.ok(!d.risk.length || (await fetch(`${BASE}/risk/${t.s[0].replace('/', '-')}.json`)).ok, t.t + '的災害範圍')
    for (const g of d.list) { n++; assert.ok(Number.isFinite(g.x + g.z) && g.s.length && g.s.every(s => s.length === 7 && s[4] >= 0 && s.every(v => v !== null)) && g.a && !name.test(g.a + (g.nm ?? '')), t.t + JSON.stringify(g).slice(0, 200)) } } assert.ok(!server || care > 270, `有日照中心的只有 ${care} 區`); assert.ok(!server || nurse > 250, `有安養護理的只有 ${nurse} 區`); console.log(n, '個社區的檔案都對') }
for (const name of ['花蓮縣花蓮市', '南投縣埔里鎮', '台北市大安區']) { const p = await open('/' + town(name).s[0]), out = await p.evaluate(async () => { const bad = []; let seen = 0; for (const type of ['e', 'p', 'h']) { const s = document.querySelector('#type'); s.value = type; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 60))
    for (const b of [...document.querySelectorAll('tbody button')].slice(0, 60)) { if (!b.isConnected) continue; b.click(); seen++; const t = document.querySelector('.card').innerText; if (/NaN|undefined|null|Infinity/.test(t)) bad.push(t.slice(0, 90)) } } return { bad, seen } }); assert.deepEqual(out.bad, [], name); assert.ok(out.seen > 30, `${name} 只點到 ${out.seen}`); await done(p) }
// 災害範圍：檔案打開才讀；每個社區在不在範圍裡，用瀏覽器拿畫的那份圖再判斷一次（畫的圖簡化過，離邊 10 公尺內的可以差）；打開哪一種都不能改結果
for (const name of ['台中市豐原區', '台南市永康區', '台北市北投區', '花蓮縣花蓮市']) { const t = town(name), d = await blocks(t), h = await (await fetch(`${BASE}/risk/${t.s[0].replace('/', '-')}.json`)).json(), p = await open('/' + t.s[0], PHONE), now = () => text(p, '.go b'), before = await now()
  assert.deepEqual(d.risk, ['flood', 'wet', 'fault', 'slide', 'sink'].filter(k => h[k]), name)
  const out = await p.evaluate(({ list, h }) => { const c = document.createElement('canvas').getContext('2d'), path = s => new Path2D(s), flood = h.flood?.map(path) ?? [], fault = (h.fault ?? []).map(([n, s]) => [n, path(s)]), slide = path(h.slide ?? ''); const around = [[0, 0], ...[5, 10].flatMap(r => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [r * Math.cos(i * Math.PI / 4), r * Math.sin(i * Math.PI / 4)]))]; return list.map(([x, z, f, q, l]) => { const some = is => around.some(([a, b]) => is(p => c.isPointInPath(p, (x - h.at[0]) * 100 + a, (z - h.at[1]) * 100 + b, 'evenodd'))); return [some(hit => flood.reduce((a, p, i) => hit(p) ? i + 1 : a, 0) === f), some(hit => q ? fault.some(([n, p]) => n === q && hit(p)) : !fault.some(([, p]) => hit(p))), some(hit => hit(slide) === l)] }) }, { list: d.list.map(g => [g.x, g.z, Math.max(0, g.f ?? 0), typeof g.q === 'string' ? g.q : '', g.l > 0]), h })
  for (const i of [0, 1, 2]) { const bad = out.filter(r => !r[i]).length; assert.ok(bad <= 1, `${name} 第 ${i} 種有 ${bad}／${out.length} 個對不起來`) }
  await set(p, 'group', 'risk'); await p.waitForFunction(() => /幾公尺|淹過|敏感區|幾公分/.test(document.querySelector('.edit .key').textContent)); assert.equal(await now(), before, '打開災害範圍不能改結果'); assert.ok(await inPhone(p) >= .65); assert.doesNotMatch(await p.evaluate(() => [...document.querySelectorAll('.map, .tune')].map(e => e.innerText).join('')), /。/)
  const e = d.list.filter(g => g.k === 'e'), kinds = { flood: g => g.f > 0, fault: g => typeof g.q === 'string', slide: g => g.l > 0 }; if (before === `${e.length.toLocaleString('en-US')} 個 ›`) for (const [k, is] of Object.entries(kinds)) if (h[k]) assert.equal(await text(p, `#t-${k} b`), `${e.filter(is).length.toLocaleString('en-US')} 個社區`)
  await p.reload(); await ready(p); await p.waitForTimeout(300); assert.equal(await p.locator('[name=group]:checked').getAttribute('value'), 'risk'); assert.equal(await p.locator('#t-wet').count(), 1); assert.equal(await p.locator('#t-flood').count(), +FLOOD_SIM); assert.ok(FLOOD_SIM || !d.list.some(g => g.f), '淹水模擬還沒決定要放，檔裡也不能有')
  await p.locator('.brief').click(); await p.waitForTimeout(300); assert.ok(await p.locator('#risk').evaluate(e => { const y = e.getBoundingClientRect().y; return y > 40 && y < 140 })); await p.goBack(); await done(p) }
{ const t = town('台中市豐原區'), d = await blocks(t), p = await open('/' + t.s[0]), g = d.list.filter(g => g.k === 'e').sort((a, b) => b.s.length - a.s.length)[0], n = g.s.filter(s => `${2023 + Math.floor((s[0] + 11) / 12)}-${String((s[0] + 11) % 12 + 1).padStart(2, '0')}` < g.y.slice(0, 7)).length; assert.ok(n > 0 && n < g.s.length); assert.match(await text(p, '.pane'), new RegExp(`其中 ${n} 筆是蓋好之前簽的預售約`)); await p.route('**/risk/*.json', r => r.abort()); await p.locator('#a-fault').click(); await p.waitForFunction(() => /沒有載入/.test(document.querySelector('.legend .key').textContent)); await p.unroute('**/risk/*.json'); await p.locator('#a-slide').click(); await p.waitForTimeout(400); await p.locator('#a-fault').click(); assert.match(await text(p, '.legend .key'), /三義斷層[\s\S]*個社區在範圍裡/); assert.equal(await p.locator('#a-slide').getAttribute('aria-pressed'), 'false'); await p.locator('#a-fault').click(); assert.equal(await p.locator('.legend .key').count(), 0); await p.context().close() }
// 網路慢的時候：那一區還沒到，不先閃一下「選哪一區」
{ const c = await browser.newContext(), p = await c.newPage(); await p.route('**/blocks/*.json', async r => { await new Promise(s => setTimeout(s, 900)); await r.continue() }); await p.goto(`${BASE}/${town('桃園市中壢區').s[0]}`); await p.waitForFunction(() => document.querySelectorAll('.t').length > 300); assert.equal(await text(p, 'h1'), '中壢區，選哪個社區？'); assert.equal(await p.locator('.panel').isVisible(), false); await ready(p); assert.equal(await text(p, 'h1'), '中壢區，選哪個社區？'); assert.ok(await p.locator('.panel').isVisible()); await c.close() }
{ const c = await browser.newContext(PHONE), p = await c.newPage(); await p.route('**/blocks/*.json', r => r.abort()); await p.goto(`${BASE}/${town('新北市板橋區').s[0]}`); await ready(p); await p.waitForTimeout(300); assert.equal(path(p), '/'); assert.equal(await p.title(), WAYS.home.title); assert.equal(await p.locator('.spot h2').innerText(), '新北市板橋區'); assert.equal(await p.locator('.spot .into').innerText(), '再試一次'); await p.unroute('**/blocks/*.json'); await p.locator('.spot .into').click(); await p.waitForFunction(() => /banqiao/.test(location.pathname)); await c.close() } // 讀不到那一區就停在選區
console.log('選社區：清單、走進走出、重新整理都對')
// 9. 無障礙與窄螢幕：每一頁、每個分頁、手機的每個畫面
const TWO = ['home', 'rent-month'], folded = p => p.evaluate(() => [...document.querySelectorAll('.edit label')].filter(l => { const r = document.createRange(); r.selectNode(l.lastChild); return r.getClientRects().length > 1 }).map(l => l.textContent)) // 選項的字折成兩行的
for (const [name, o, ways = Object.keys(want)] of [['桌機淺色', {}], ['桌機深色', { colorScheme: 'dark' }, TWO], ['手機', PHONE], ['手機深色', { ...PHONE, colorScheme: 'dark' }, TWO], ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }, TWO], ['手機橫放', { ...PHONE, viewport: { width: 750, height: 330 } }, TWO]]) for (const way of ways) {
  const p = await open(way, o), look = async (at) => {
    const r = await new AxeBuilder({ page: p }).analyze(); assert.deepEqual(r.violations.map(v => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 160)}`), [], `${name} ${way} ${at}`)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), `${name} ${way} ${at} 整頁捲動`)
  }
  await look('打開')
  if (o.viewport) {
    for (const t of await p.locator('.tile[aria-pressed]').all()) { await t.click(); await p.waitForTimeout(30); assert.deepEqual(await folded(p), [], `${name} ${way} 選項折行`) } await p.locator('.tile[aria-pressed]').first().click()
    await p.locator('.legend a').click(); await p.waitForTimeout(250); await look('來源'); await p.goBack(); if (way !== 'home') { await p.locator('.brief').click(); await p.waitForTimeout(250); await look('規定'); await p.goBack() }
    await p.locator('.tile[aria-pressed]').last().click(); await p.waitForTimeout(350); await look('拉桿'); await p.locator('.go').click(); await p.waitForTimeout(250); await look('清單'); await p.locator('tbody button').first().click(); await p.waitForTimeout(400); await look('一個地方'); await p.locator('.more-of:not(.into)').click(); await p.waitForTimeout(250)
  }
  for (const tab of way === 'home' ? ['area'] : ['area', 'sum', 'visit']) { if (way !== 'home') await set(p, 'tab', tab); await look(tab) }
  await done(p)
}
for (const [name, o] of [['桌機淺色', {}], ['桌機深色', { colorScheme: 'dark' }], ['手機', PHONE], ['手機深色', { ...PHONE, colorScheme: 'dark' }], ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }], ['手機橫放', { ...PHONE, viewport: { width: 750, height: 330 } }]]) {
  const p = await open('/' + town('新北市板橋區').s[0], o), look = async at => { const r = await new AxeBuilder({ page: p }).analyze(); assert.deepEqual(r.violations.map(v => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 160)}`), [], `選社區 ${name} ${at}`); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), `選社區 ${name} ${at} 整頁捲動`) }
  await look('打開'); if (o.viewport) { for (const t of await p.locator('.tile[aria-pressed]').all()) { await t.click(); await p.waitForTimeout(40); assert.deepEqual(await folded(p), [], `選社區 ${name} 選項折行`) } for (const g of ['near', 'far', 'risk']) { await set(p, 'group', g); await p.waitForTimeout(80); await look(g) } await p.locator('.go').click(); await p.waitForTimeout(250); await look('清單') } else { for (const k of ['tomb', 'sub']) await p.locator('#a-' + k).click(); await dial(p, { tomb: 500 }); await look('嫌惡設施'); await p.locator('#a-wet').click(); await p.waitForTimeout(400); await look('淹水') }
  await p.locator('tbody button').first().click(); await p.waitForTimeout(400); await look('一個社區'); if (o.viewport) { await p.locator('.more-of:not(.into)').click(); await p.waitForTimeout(250); await look('細節') } await done(p)
}
console.log('axe 沒有違規，每一種寬度與深淺色都不用整頁捲'); await browser.close(); server?.close()
