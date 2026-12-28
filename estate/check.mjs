// 安盈選家、安盈收租的檢查：清單與試算另外重算一次，再走一遍操作、無障礙與窄螢幕。用法：node estate/build.mjs && node estate/check.mjs
// 上線後看真的那兩份：LIVE=1 node estate/check.mjs。data/in/ 的原始檔不在版控裡，沒有的話清單跟 towns.json 比
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { FAR, FLOOD_SIM, SITES, WAYS, islands, siteOf } from './src/ways.js'
import old from './old.js'

const at = f => new URL(f, import.meta.url), read = f => readFileSync(at(f), 'utf8').replace(/^\uFEFF/, '')
const n = s => s.replaceAll('臺', '台'), num = s => Number(String(s).replaceAll(',', '')), one = v => Math.round(v * 10) / 10, two = v => Math.round(v * 100) / 100
const { towns } = JSON.parse(read('data/towns.json'))

/* 本機預覽：網址對應與標頭跟 Cloudflare 的靜態檔一樣（/rent 是 rent.html，找不到給 404.html），兩個站各開一個 */
const on = Object.fromEntries(Object.entries(SITES).map(([k, s]) => [k, s.host])); let server
if (!process.env.LIVE) for (const site in on) {
  const headers = read(`dist/${site}/_headers`).split('\n').filter(l => /^ {2}\S/.test(l)).map(l => l.trim().split(/:\s*(.*)/s)), TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain; charset=utf-8', ico: 'image/x-icon', bin: 'text/plain; charset=utf-8' }
  server = createServer((q, r) => {
    const path = q.url.split('?')[0], f = ['', '.html'].map(x => `dist/${site}${path === '/' ? '/index' : path}${x}`).find(x => /\.\w+$/.test(x) && existsSync(at(x))) ?? `dist/${site}/404.html`
    for (const [k, v] of headers) r.setHeader(k, v)
    r.statusCode = f.endsWith('404.html') ? 404 : 200; r.setHeader('content-type', TYPE[f.split('.').at(-1)]); r.end(readFileSync(at(f)))
  }); await new Promise(s => server.listen(0, '127.0.0.1', s)); on[site] = `http://127.0.0.1:${server.address().port}`; server.unref()
}
const BASE = on.home

// 舊網址（old.js）：每一種都轉到現在的那一頁
for (const [a, z] of [['/', 'https://home.oingg.com/'], ['/new-taipei/banqiao', 'https://home.oingg.com/new-taipei/banqiao'], ['/airbnb', 'https://rent.oingg.com/'], ['/airbnb/', 'https://rent.oingg.com/'], ['/airbnb/rent-day', 'https://rent.oingg.com/rent-day'], ['/airbnb?at=yilan/luodong', 'https://rent.oingg.com/?at=yilan/luodong'], ['/airbnbs', 'https://home.oingg.com/airbnbs']])
  { const r = process.env.LIVE ? await fetch('https://house.oingg.com' + a, { redirect: 'manual' }) : old.fetch(new Request('https://house.oingg.com' + a)); assert.equal(r.status, 301); assert.equal(r.headers.get('location'), z) }

/* 每一頁拉到 DIAL 這幾個數字時符合的地方，和還沒篩選時用哪個數字上色。房子都是不限 */
const live = (await (await fetch(BASE + '/towns.json')).json()).towns, blocks = async (t, site = 'home') => (await fetch(`${on[site]}/blocks/${t.s[0].replace('/', '-')}.json`)).json()
const most = (t, l, v) => l.reduce((a, k) => a === null || v(t[k]) > v(t[a]) ? k : a, null), K = ['e', 'p', 'h']
const rev = t => t.b[0] >= 10 && t.b.length > 2 ? t.b[4] : null
const years = t => { const k = t[most(t, K, x => x[0])], big = most(t, K, x => x[0]); return k[0] >= 10 ? one((big === 'h' ? k[2] : k[1] * 30) / (t.i / 10)) : null }
const leased = t => most(t, K.filter(k => t[k][3] >= 10 && t[k][0] >= 10), x => x[3]) ?? most(t, K.filter(k => t[k][3] >= 10), x => x[3]), rent = t => leased(t) && t[leased(t)][5]
const yields = t => { const a = leased(t); if (!a || t[a][0] < 10) return null; const cost = a === 'h' ? t.h[2] : Math.round(t[a][1] * t[a][5] / t[a][4]); return one(t[a][5] * 12 / cost / 100) }
const three = t => K.reduce((a, k) => t.q[k][1][0] > t.q[a][1][0] ? k : a), floor = t => { const q = t.q[three(t)][1]; return q[0] >= 10 ? q[1] : null }, times = t => floor(t) && t.g[0] >= 10 ? two(3 * t.g[1] / floor(t)) : null
const SHADE = { home: years, 'buy-any': yields, 'buy-day': rev, 'buy-month': yields, 'rent-any': times, 'rent-day': rev, 'rent-month': times }
const DIAL = { home: { total: 1500, years: 20 }, 'buy-any': { total: 1200, yield: 2.8, rev: 20 }, 'buy-day': { total: 1200, rev: 20, inns: 30 }, 'buy-month': { total: 1000, yield: 2.5, rent: 10000 }, 'rent-any': { times: 1.2, rev: 20, floor: 40000 }, 'rent-day': { rev: 20, pay: 30000, inns: 10 }, 'rent-month': { times: 1.2, floor: 40000, room: 5000 } }
const least = (v, x) => v !== null && v >= x, top = (v, x) => v !== null && v <= x
const want = {
  home: t => top(years(t), 20), 'buy-any': t => least(yields(t), 2.8) || least(rev(t), 20), 'buy-day': t => least(rev(t), 20) && t.b[0] >= 30, 'buy-month': t => least(yields(t), 2.5) && rent(t) >= 10000,
  'rent-any': t => (least(times(t), 1.2) && floor(t) <= 40000) || least(rev(t), 20), 'rent-day': t => least(rev(t), 20) && top(rent(t), 30000), 'rent-month': t => least(times(t), 1.2) && floor(t) <= 40000 && t.g[1] >= 5000
}
// 每一區有幾筆成交符合，拿社區的檔一筆一筆數；沒有社區的區看 rest.json，成交太少又沒有明細的是 null
const REST = JSON.parse(read('data/blocks/rest.json')); { const by = {}; for (const t of live) if (!t.s[1] && /基隆|宜蘭|雲林|連江/.test(t.c)) by[t.c] = [(by[t.c]?.[0] ?? 0) + t.s[2], (by[t.c]?.[1] ?? 0) + t.s[3]]; for (const [c, [a, b]] of Object.entries(by)) assert.equal(a, b, c + '的筆數') }
const sold = new Map(); for (const t of live) sold.set(t.c + t.t, t.s[1] ? (await blocks(t)).list.flatMap(g => g.s.map(s => [g.k, s[4], g.y ? Math.max(0, 2026 - +g.y.slice(0, 4)) : null, s[3]])) : t.s[2] === null ? null : (REST[live.indexOf(t)] ?? []).map(([k, y, , , beds, total]) => [k, total, y ? Math.max(0, 2026 - y) : null, beds]))
const cnt = (t, is = () => true) => { const l = sold.get(t.c + t.t); return l && l.filter(is).length }, int = v => v.toLocaleString('en-US'), big = v => v >= 1e4 ? `${(v / 1e4).toFixed(1)}萬筆` : `${int(v)}筆`, total = l => l.reduce((a, b) => a + b, 0)
const bare = s => s.replace(/\s/g, ''), HOUSE = way => !way.startsWith('rent')
// 0. towns.json 跟原始檔對得起來（有原始檔的電腦才跑）；公開的檔不帶不到 10 家、10 筆的數字
if (existsSync(at('data/in/map.json'))) {
  const csv = f => read(`data/in/${f}.csv`).trim().split(/\r?\n/).slice(1).map(l => l.split(',')), raw = new Map(JSON.parse(read('data/in/map.json')).towns.map(t => [t.c + t.t, t]))
  const spots = csv('homestay-zones').filter(r => r[5]), none = Math.round(spots.reduce((s, r) => s + +r[9], 0) / spots.reduce((s, r) => s + +r[4], 0) * 100) // 沒有非都市土地圖的金門、連江不算
  for (const f of ['src/app.js', 'src/page.html']) assert(read(f).includes(`全台登記的民宿有 ${none}% `), `${f}：四種分區都不在的是 ${none}%`)
  // 房價與月租：數據核心中臺的兩份
  const hm = JSON.parse(read('data/in/hm-2026-08.json')), [Y, M] = hm.yearMonth.split('-').map(Number), when = `${M === 12 ? Y : Y - 1} 年 ${M % 12 + 1} 月～${Y} 年 ${M} 月`; for (const f of ['src/app.js', 'src/page.html']) assert(read(f).includes('行情：' + when), f + ' 的期間')
  const by = d => new Map(d.townships.filter(t => t.townshipName).map(t => [n(t.countyName + t.townshipName), t])), price = by(hm), lets = by(JSON.parse(read('data/in/rents-2026-08.json')))
  const NAME = { e: ['電梯大樓', 'elevator_building'], p: ['公寓', 'apartment'], h: ['透天', 'townhouse'], u: ['獨立套房', 'private_suite'], g: ['分租套房', 'shared_suite'], r: ['分租雅房', 'shared_room'] }, near = (a, b, d) => Math.abs(a - b) <= d
  const letOf = (k, a, bed = 'total') => { const x = lets.get(k).rents.find(x => (x.rentalType === NAME[a][1] || x.buildingGroup === NAME[a][1]) && x.bedroomGroup === bed); return x.medianMonthlyRentNtdNullReason === 'concentrated_samples' ? [-1, 0, 3] : x.medianMonthlyRentNtd === null ? [x.rentSampleCount, 0, 3] : [x.rentSampleCount, Math.round(x.medianMonthlyRentNtd), x.rentWindowMonths / 12] }
  let sales = 0
  const inns = new Map(); { let c, span; for (const line of read('data/in/occupancy-2025.txt').split(/\r?\n/)) { const h = line.match(/^\f?\s*(\S+)\s+各鄉鎮民宿\s+營運報表/); if (h) { c = n(h[1]); continue } if (/各縣市民宿營運報表/.test(line)) c = null; const p = line.match(/資料期間：\s*\d+\s*年\s*(\d+)\s*月\s*至\s*\d+\s*年\s*(\d+)\s*月/); if (p) span = `${p[1]}-${p[2]}`; const r = line.match(/^\f?\s*[\d.]+%\s+(\S+)\s+([\d,]+)\s+([\d,]+)\s+([\d.]+)%\s+[\d,]+\s+([\d,]+)\s+([\d,]+)/); if (r && c && span === '1-12') inns.set(c + n(r[1]), r) } }
  for (const t of towns) {
    const m = raw.get(t.c + t.t), k = t.c + t.t
    assert.deepEqual([t.n, ...t.a, t.i], [m.n, m.n5, m.y, m.m, m.o, m.i], t.t)
    for (const [a, name] of [['e', '電梯大樓'], ['p', '公寓'], ['h', '透天']]) {
      const [c, v, y] = letOf(k, a); assert.deepEqual([t[a][3], t[a][5], t[a][6]], [c, v, y], k + name + '的月租')
      ;['bedroom_2', 'bedroom_3', 'bedroom_4_over'].forEach((q, i) => assert.deepEqual(t.q[a][i], letOf(k, a, q), k + name + q))
      const b = price.get(k).buildingGroups.find(b => b.buildingGroup === NAME[a][1]), c1 = a === 'h' ? b.totalPriceSampleCount : b.pricePerSqmSampleCount, per = 3.305785 / 1e4; sales += c1
      if (v) assert(near(t[a][4], b.medianRentPerSqm * 3.305785, .51), k + name + '每坪月租')
      if (b.medianPricePerSqmNullReason === 'concentrated_samples') assert.deepEqual([t[a].slice(0, 3), t.k[a]], [[-1, 0, 0], undefined], k + name)
      else if (b.medianPricePerSqm === null || (a === 'h' && b.medianTotalPriceNtd === null)) assert(t[a][0] >= 0 && t[a][0] < 10 && !t[a][1] && !t[a][2] && !t.k[a], k + name)
      else assert(t[a][0] === c1 && c1 >= 10 && near(t[a][1], b.medianPricePerSqm * per, .051) && near(t.k[a][0], b.p25PricePerSqm * per, .051) && near(t.k[a][1], b.p75PricePerSqm * per, .051) && (a === 'h' ? near(t.h[2], b.medianTotalPriceNtd / 1e4, .51) : t[a][2] === 0), k + name)
    }
    ;['non_urban', 'urban'].forEach((g, i) => { const z = price.get(k).townhouseZoningGroups.find(z => z.zoningGroup === g); assert.deepEqual(t.z[i], z.medianTotalPriceNtd ? [z.totalPriceSampleCount, Math.round(z.medianTotalPriceNtd / 1e4)] : [z.medianTotalPriceNtdNullReason === 'concentrated_samples' ? -1 : z.totalPriceSampleCount], k + g) })
    for (const a of ['u', 'g', 'r']) assert.deepEqual(t[a], letOf(k, a), k + NAME[a][0])
    const s = inns.get(t.c + t.t); if (t.b[0] >= 10 && num(s?.[2] ?? 0)) assert.deepEqual(t.b.slice(2), [+s[4], num(s[5]), Math.round(num(s[6]) / (num(s[2]) / 365) / 1e3) / 10], t.t); else assert.equal(t.b.length, 2, t.t)
    if (t.o) assert.ok(t.o.every(x => x <= t.b[0]) && t.o.reduce((a, x) => a + x) >= t.b[0], t.t + '的土地') // 每一家至少算進一種
  }
  assert(read('src/page.html').includes(`共 ${sales.toLocaleString('en-US')} 筆`), `頁面上的筆數應該是 ${sales}`)
  { const e = hm.townships.map(t => t.buildingGroups.find(b => b.buildingGroup === 'elevator_building')), sum = k => e.reduce((s, b) => s + (b[k] ?? 0), 0); assert(near(sum('parkingBreakdownMissingCount') / sum('transactionCount'), .4, .01), '大樓四成沒有寫車位多少錢')
    const lost = hm.townships.filter(t => !t.townshipName).map(t => [t.countyName, ...t.buildingGroups.filter(b => ['total', 'elevator_building'].includes(b.buildingGroup)).map(b => b.townshipUnassignedCount)]); assert(read('src/page.html').includes(`沒有坐標的 ${lost.reduce((s, l) => s + l[1], 0)} 筆沒算進來；裡面有 ${lost.find(l => l[0] === '新竹市')[2]} 筆是新竹市的大樓`), '分不出區的筆數') }
  console.log('towns.json 跟原始檔一樣，不到 10 家、10 筆的都沒有數字')
}

const browser = await chromium.launch()
const ready = async p => { await p.waitForFunction(() => document.querySelectorAll('.t').length > 300 && /\d/.test(document.querySelector('.go b').textContent) && !document.body.classList.contains('arriving')); await p.waitForTimeout(200) }
async function open(way = 'home', { before, ...o } = {}) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o }), p = await c.newPage(); p.bad = []; if (before) await p.addInitScript(before)
  p.on('pageerror', e => p.bad.push(e.message)); p.on('console', m => { if (m.type() === 'error') p.bad.push(m.text()) })
  await p.goto(on[WAYS[way] ? siteOf(way) : way.includes('?at=') ? 'rent' : 'home'] + (WAYS[way]?.path ?? way)); await ready(p); return p
}
const text = (p, s) => p.locator(s).innerText(), set = (p, name, value) => p.locator(`[name=${name}][value=${value}]`).check({ force: true }), path = p => new URL(p.url()).pathname
const still = p => p.waitForFunction(() => !document.querySelector('.map').classList.contains('busy')) // 筆數的檔讀完才上色，正式網站要半秒多
const dial = async (p, o) => { await p.evaluate(o => { for (const [k, v] of Object.entries(o)) { const i = document.querySelector('#c-' + k); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })) } }, o); await p.waitForTimeout(80); await still(p) }
const done = async p => { assert.deepEqual(p.bad, []); await p.context().close() }

// 1. 每一頁的標題；一打開什麼都不篩，照數字分四階上色，沒有數字的不上色也不畫斜線；拉了條件，符合的地方和筆數
const seen = async p => { await still(p); return p.evaluate(() => [...document.querySelectorAll('.t')].map(e => [e.t.c + e.t.t, e.t.hit, e.t.cnt ?? null, e.getAttribute('class'), e.style.fill.includes('hatch')])) }
for (const [way, f] of Object.entries(want)) {
  const p = await open(way)
  { const cuts = (await p.locator('.legend .scale').textContent()).split('）')[1], look = await seen(p), at = new Map(live.map(t => [t.c + t.t, SHADE[way](t)])), group = [[], [], [], []]
    assert.deepEqual(await p.locator('.cond b').allInnerTexts(), ['不限', '不限', '不限'], way); assert.equal(await p.locator('.t.hit').count(), 0); assert.match(await text(p, '.head h2'), /^368 個鄉鎮市區$/); assert.match(await text(p, '.note'), new RegExp(`^其中 ${[...at.values()].filter(v => v === null).length} 個.*沒有上色$`))
    for (const [t, , , c, hatch] of look) { const v = at.get(t), s = c.match(/ s(\d)/)?.[1]; assert.equal(hatch, false, t); if (v === null) assert.equal(c, 't', t); else group[s].push(v) }
    const edges = group.slice(1).map(g => Math.min(...g)); assert.ok(group.every((g, i) => g.length >= 3 && (!i || Math.max(...group[i - 1]) < edges[i - 1])), way + ' 的四階'); assert.ok(/^[\d.,]+$/.test(cuts), cuts)
    if (HOUSE(way)) assert.equal(bare(await p.locator('.go b').textContent()), big(total(live.map(t => cnt(t) ?? 0))) + '›'); await dial(p, DIAL[way]); if (HOUSE(way)) await p.waitForFunction(() => /符合/.test(document.querySelector('.legend').textContent)) }
  const max = DIAL[way].total, look = await seen(p), hits = live.filter(t => f(t) && (!max || cnt(t, s => s[1] <= max)))
  assert.deepEqual(look.filter(l => l[1]).map(l => l[0]), hits.map(t => t.c + t.t), way); assert.ok(hits.length >= 8, `${way} 只有 ${hits.length} 區，檢查不出什麼`); assert.equal(num((await text(p, '.head h2')).match(/\d+/)[0]), hits.length); assert.equal(await p.locator('.hits tbody tr').count(), Math.min(60, hits.length))
  if (max) { for (const [k, , n] of look) assert.equal(n, cnt({ c: '', t: k }, s => s[1] <= max), k); assert.equal(bare(await p.locator('.go b').textContent()), big(total(hits.map(t => cnt(t, s => s[1] <= max)))) + '›') } else assert.equal(await p.locator('.t.hit').count(), hits.length)
  assert.equal(await p.title(), WAYS[way].title); assert.equal(await text(p, 'h1'), WAYS[way].h1); assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), SITES[siteOf(way)].host + WAYS[way].path)
  if (way.endsWith('month')) { const t = towns.find(t => t.u[0] >= 10 && t.g[0] >= 10 && t.e[3] >= 10); await p.evaluate(k => [...document.querySelectorAll('.t')].find(e => e.t.c + e.t.t === k).dispatchEvent(new MouseEvent('click', { bubbles: true })), t.c + t.t); assert.match(await text(p, '.kinds'), new RegExp(`獨立套房\\s+${t.u[1].toLocaleString('en-US')}`)) } // 12-28 社區摘要蓋掉過這個數字
  console.log(way, hits.length, '區'); await done(p)
}
// 大樓、公寓、透天一開始都看得到；「民宿登記」選了有機會，才只留透天、那一區已經有登記的民宿。選別種房子就取消，月租的頁面沒有這一項
{ const p = await open('buy-any'), house = live.filter(t => t.b[0] > 0 && cnt(t, s => s[0] === 'h')); assert.equal(await p.locator('#type').inputValue(), ''); assert.equal(await p.locator('#reg').inputValue(), '')
  await p.locator('#reg').selectOption('1'); await p.waitForFunction(() => /符合/.test(document.querySelector('.legend').textContent)); assert.equal(await p.locator('#type').inputValue(), 'h'); assert.deepEqual((await seen(p)).filter(l => l[1]).map(l => l[0]), house.map(t => t.c + t.t)); assert.match(await text(p, '.pick'), /這不是保證/)
  await p.locator('#type').selectOption('p'); assert.equal(await p.locator('#reg').inputValue(), ''); assert.equal((await seen(p)).filter(l => l[1]).length, live.filter(t => cnt(t, s => s[0] === 'p')).length); await p.locator('#reg').selectOption('1'); await set(p, 'mode', 'month'); assert.equal(await p.locator('#reg').count(), 0); assert.equal((await seen(p)).filter(l => l[1]).length, live.filter(t => cnt(t, s => s[0] === 'h')).length); await done(p)
  const q = await open('rent-day'); await q.locator('#reg').selectOption('1'); assert.equal((await seen(q)).filter(l => l[1]).length, live.filter(t => t.b[0] > 0).length); await done(q) }
// 筆數的檔讀不到要說，再拉一次就好
{ const p = await open('home'); await p.route('**/deals.bin', r => r.abort()); await dial(p, { total: 1000 }); await p.waitForFunction(() => /再拉一次/.test(document.querySelector('.go').textContent)); await p.unroute('**/deals.bin'); await p.waitForTimeout(2100); await dial(p, { total: 1100 }); await p.waitForFunction(() => /符合/.test(document.querySelector('.legend').textContent)); assert.equal((await seen(p)).filter(l => l[1]).length, live.filter(t => cnt(t, s => s[1] <= 1100)).length); await p.context().close() }
// 2. 試算：等額本息用逐月攤還另外算一次
{ const p = await open('buy-day'), fill = async o => { for (const [k, v] of Object.entries(o)) await p.locator('#f-' + k).fill(String(v)) }
  await set(p, 'tab', 'sum'); await fill({ price: '1,000', down: 30, rate: 2.4, years: 30, fit: 200, rooms: 4, adr: 2500, cost: 500, fix: 10000 })
  let lo = 0, hi = 1e6; for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; let left = 7e6; for (let i = 0; i < 360; i++) left = left * 1.002 - m; if (left > 0) lo = m; else hi = m }
  const nights = Math.ceil((12 * (lo + 10000) + 2e5) / (4 * 2000)); assert.match(await text(p, '.ans strong'), new RegExp(`住滿 ${nights} 晚`)); assert.match(await text(p, '.ans .note'), new RegExp(Math.round(lo).toLocaleString('en-US')))
  await fill({ rate: 0 }); assert.match(await text(p, '.ans .note'), new RegExp(Math.round(7e6 / 360).toLocaleString('en-US')))
  await fill({ adr: 400 }); assert.match(await text(p, '.ans strong'), /打不平/); await fill({ adr: 900 }); assert.match(await text(p, '.ans strong'), /住滿 346 晚/); await fill({ adr: 800 }); assert.match(await text(p, '.ans strong'), /365 晚都住滿，也打不平/)
  await fill({ adr: '' }); assert.equal(await text(p, '.ans strong'), '－'); assert.match(await text(p, '.ans .note'), /每晚收/); await fill({ adr: '"><b>x' }); assert.equal(await text(p, '.ans strong'), '－'); await fill({ rooms: 0, adr: 2500 }); assert.match(await text(p, '.ans .note'), /幾間房/)
  await p.locator('.hits tbody button').nth(4).click(); assert.equal(await p.locator('#f-price').inputValue(), '1,000'); await done(p) }
{ const p = await open('rent-month'); await set(p, 'tab', 'sum'); for (const [k, v] of Object.entries({ pay: 30000, years2: 2, fit: 24, rooms: 4, let: 10, fix: 2000 })) await p.locator('#f-' + k).fill(String(v))
  assert.match(await text(p, '.ans strong'), /每間收到 12,600 元才打平/); await done(p) } // （30,000＋2,000）×12＋24 萬÷2 年，除以 4 間 10 個月
console.log('試算跟另外算的一樣')
// 3. 換做法：選到的地方不變、網址與標題跟著、上一次的條件留著；重新整理還在同一頁
{ const p = await open('buy-day'), town = await text(p, '.card h2'); assert.ok(town)
  await set(p, 'own', 'rent'); assert.equal(await text(p, '.card h2'), town); assert.equal(path(p), '/rent-day'); assert.equal(await p.title(), WAYS['rent-day'].title)
  await set(p, 'mode', 'month'); assert.equal(path(p), '/rent-month'); assert.equal((await text(p, '.rule')).replace(/\n/g, ''), WAYS['rent-month'].rule)
  await p.locator('.cond button').first().click(); assert.equal(await p.locator('.cond').count(), 2); assert.equal(await p.evaluate(() => document.activeElement.id), 'a-times')
  await set(p, 'own', 'buy'); assert.equal(await p.locator('.cond').count(), 3); await set(p, 'own', 'rent'); assert.equal(await p.locator('.cond').count(), 2)
  { const before = await text(p, '.head h2'); await p.locator('.add .chip').first().click(); assert.equal(await p.locator('.cond').count(), 3); assert.equal(await p.evaluate(() => document.activeElement.type), 'range'); assert.equal(await p.locator('.cond b').last().innerText(), '不限'); assert.equal(await text(p, '.head h2'), before)
    for (let i = 0; i < 8; i++) await p.keyboard.press('ArrowRight'); await p.waitForTimeout(60); assert.notEqual(await p.locator('.cond b').last().innerText(), '不限'); assert.notEqual(await text(p, '.head h2'), before) }
  await p.keyboard.press('Escape'); assert.equal(await p.locator('.card').isVisible(), false)
  await p.locator('[name=own]:checked').focus(); await p.keyboard.press('ArrowLeft'); assert.equal(path(p), '/buy-month')
  await p.locator('.hits tbody button').first().click(); assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H2'); await set(p, 'tab', 'visit'); await p.locator('.list input').first().check(); assert.match(await text(p, '.done'), /已經確認 1 件/)
  await set(p, 'own', 'rent'); assert.match(await text(p, '.done'), /這 9 件，已經確認 1 件/)
  await p.reload(); await ready(p); assert.equal(await p.locator('[name=own]:checked').getAttribute('value'), 'rent'); assert.equal(await p.locator('[name=mode]:checked').getAttribute('value'), 'month')
  // 自己選的條件：重新整理、回到首頁再換回來都還在；新的分頁是一開始的樣子
  const mine = await text(p, '.conds'); await p.locator('.bar > a').click(); await ready(p); await p.locator('.cond button').first().click(); await set(p, 'own', 'rent'); await set(p, 'mode', 'month'); assert.equal(await text(p, '.conds'), mine)
  await p.locator('.bar > a').click(); await ready(p); assert.equal(await p.locator('.cond').count(), 2); await done(p) }
// 自己住：房子換成透天，條件的說法跟著換；資料不夠的畫斜線，點下去寫原因
{ const p = await open('home'); await p.locator('#type').selectOption('h'); assert.equal(await p.evaluate(() => document.activeElement.id), 'type'); assert.match(await text(p, '.conds'), /買一間要幾年所得\s*不限/); await dial(p, { years: 20 })
  const drawn = (await seen(p)).filter(l => l[4]).map(l => l[0]); assert.ok(drawn.length > 0); assert.equal(num((await text(p, '.note')).match(/\d+/)[0]), drawn.length); assert.match(await text(p, '.legend'), /資料不夠/)
  for (const k of [drawn[0], drawn.at(-1)]) { await p.evaluate(k => [...document.querySelectorAll('.t')].find(e => e.t.c + e.t.t === k).dispatchEvent(new MouseEvent('click', { bubbles: true })), k); assert.match(await text(p, '.say'), /^地圖上畫斜線：.{6,}。$/) } await done(p) }
console.log('換做法、條件、清單的勾都留得住')
// 4. 滾輪放大、點地圖選得到對的地方；沒有民宿的地方說清楚，換看月租
{ const p = await open('buy-day'); await p.keyboard.press('Escape')
  const middle = () => p.evaluate(() => { const e = [...document.querySelectorAll('.t')].find(x => x.t.c === '台北市' && x.t.t === '大安區'), b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, b.width] })
  for (let i = 0; i < 12 && (await middle())[2] < 60; i++) { const [x, y] = await middle(); await p.mouse.move(x, y); await p.mouse.wheel(0, -100); await p.waitForTimeout(60) }
  const [x, y] = await middle(); await p.mouse.click(x, y); assert.equal(await text(p, '.card h2'), '台北市大安區'); assert.match(await text(p, '.pane'), /地圖上沒有上色：沒有登記的民宿。[\s\S]*大安區沒有登記的民宿，全台北市也只有 1 家/)
  await p.locator('.swap:not(.into)').click(); assert.equal(path(p), '/buy-month'); assert.equal(await text(p, '.card h2'), '台北市大安區'); await done(p) }
console.log('點地圖選得到對的地方')
// 5. 每一區、每一頁、每一個分頁都打得開，沒有 NaN、undefined
{ let seen = 0; for (const way of ['home', 'buy-day']) { const p = await open(way), out = await p.evaluate(async () => { const bad = []; let seen = 0
    const look = at => { seen++; const s = document.querySelector('.card').innerText; if (/NaN|undefined|null|Infinity/.test(s)) bad.push(at + s.slice(0, 80)) }
    const press = (name, value) => { const r = document.querySelector(`[name=${name}][value=${value}]`); if (r && !r.checked) r.click() }
    for (const w of document.querySelector('[name=own]') ? [['buy', 'any'], ['buy', 'day'], ['buy', 'month'], ['rent', 'any'], ['rent', 'day'], ['rent', 'month']] : [null]) { if (w) { press('own', w[0]); press('mode', w[1]) }
      for (const e of document.querySelectorAll('.t')) { e.dispatchEvent(new MouseEvent('click', { bubbles: true })); if (!w) look(e.t.t); else for (const k of w[1] === 'any' ? ['area'] : ['area', 'sum', 'visit']) { press('tab', k); look(`${w} ${e.t.c}${e.t.t} ${k}`) } } if (w) press('tab', 'area')
      for (const v of ['e', 'p', 'h', '']) { const s = document.querySelector('#type'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); if (v) for (const e of [...document.querySelectorAll('.t')].filter((_, i) => i % 3 === 0)) { e.dispatchEvent(new MouseEvent('click', { bubbles: true })); look(`${w} ${v} ${e.t.c}${e.t.t}`) } } }
    return { bad: bad.slice(0, 10), seen } }); assert.deepEqual(out.bad, []); seen += out.seen; await done(p) } console.log(seen, '張卡片都沒有壞掉的數字') }
// 6. 讀不到資料要說；找不到的網址是 404；標頭在
{ const c = await browser.newContext(), p = await c.newPage(); await p.route('**/towns.json', r => r.abort()); await p.goto(BASE + '/'); await p.waitForFunction(() => /沒有載入/.test(document.querySelector('.head h2').textContent) && /沒有載入/.test(document.querySelector('.edit').textContent)); await c.close() }
// 兩個站各有自己的頁、連到對方；另一站的頁和打錯的是 404
for (const [site, base] of Object.entries(on)) { const r = await fetch(base + { home: '/rent-day', rent: '/new-taipei/banqiao' }[site]), front = await fetch(base + '/'), h = front.headers, html = await front.text(), to = SITES[site === 'home' ? 'rent' : 'home']; assert.ok(html.includes(`<a href="/">${SITES[site].name}</a>`) && html.replace(/<\/?span>/g, '').includes(`<a href="${to.host}/">${to.ask}${to.name}</a>`) && !/安盈選房|\{\{|<!--(home|rent)/.test(html)); assert.equal(r.status, 404); assert.match(await r.text(), /找不到這一頁/); assert.equal(h.get('x-robots-tag'), 'noindex'); assert.match(h.get('content-security-policy'), /default-src 'none'/); assert.equal(h.get('set-cookie'), null) }
for (const f of ['/rules', '/attractions', '/visitors.json']) assert.equal((await fetch(on.home + f)).status, 404, '安盈選家不該有 ' + f)
// 7. 手機：地圖從頭到尾都佔大半，點哪個條件就只調哪個，返回鍵一次退一層
const PHONE = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true } // iPhone 的 Safari 扣掉網址列和工具列
{ const map = p => p.evaluate(() => { const m = document.querySelector('.map').getBoundingClientRect(), b = [...document.querySelectorAll('.tune, .spot')].find(x => x.offsetHeight).getBoundingClientRect(); return (b.left > m.left + 9 ? m.height : b.top - m.top) / innerHeight })
  const spot = p => p.locator('.spot h2').innerText(), count = async p => bare(await text(p, '.go b')).replace('›', ''), drag = (p, v) => p.locator('.edit input').evaluate((i, v) => { i.value = v === 'loose' ? (i.className === 'max' ? i.max : i.min) : v; i.dispatchEvent(new Event('input', { bubbles: true })) }, v).then(() => p.waitForTimeout(80))
  const label = (p, name) => p.locator('.names text', { hasText: new RegExp('^' + name) }).first().boundingBox().then(b => [b.x + b.width / 2, b.y + b.height / 2]), shown = p => p.evaluate(() => [...document.querySelectorAll('.map, .tune, .spot')].map(e => e.innerText ?? '').join('')).then(t => t.replace(/\s/g, ''))
  for (const [way, size, least] of [['home', [390, 664], .7], ['home', [375, 553], .65], ['buy-any', [320, 568], .65], ['buy-day', [390, 664], .7], ['buy-month', [375, 553], .65], ['rent-day', [320, 568], .65], ['rent-month', [390, 664], .7]]) {
    const p = await open(way, { ...PHONE, viewport: { width: size[0], height: size[1] } }), n = await p.locator('.tile[aria-pressed]').count(), hits = await count(p); assert.ok(await map(p) >= least, `${way} 地圖只有 ${await map(p)}`); assert.doesNotMatch(await shown(p), /。/, `${way} 地圖畫面上有句子`)
    for (let i = 0; i < n; i++) { const t = p.locator('.tile[aria-pressed]').nth(i); await t.click(); await p.locator('.edit :is(.seg, input[type=range], .from)').waitFor(); assert.equal(await t.getAttribute('aria-pressed'), 'true'); assert.equal(await p.locator('.tile[aria-pressed=true]').count(), 1); assert.equal(await count(p), hits, '只是點開不能改結果'); assert.ok(await map(p) >= least) }
    await done(p)
  }
  const p = await open('home', PHONE), pop = t => one((t.n / t.a[0] - 1) * 100), sum = l => big(total(l.map(t => cnt(t) ?? 0)))
  assert.equal(await count(p), sum(live)); await p.locator('#t-pop').click(); await drag(p, 0); await p.locator('#t-years').click(); await drag(p, 15); assert.equal(await text(p, '#t-years b'), '15 年以內'); assert.equal(await count(p), sum(live.filter(t => top(years(t), 15) && pop(t) >= 0)))
  await drag(p, 'loose'); assert.equal(await text(p, '#t-years b'), '不限'); assert.equal(await count(p), sum(live.filter(t => pop(t) >= 0))); await p.locator('#t-pop').click(); await drag(p, 'loose'); assert.equal(await count(p), sum(live)) // 全部不限就是全部符合
  await drag(p, 0); await p.locator('#t-years').click(); await drag(p, 20); const all = live.filter(t => top(years(t), 20) && pop(t) >= 0), town = all.filter(t => t.c === '桃園市')
  assert.match(await p.locator('.names text', { hasText: '桃園' }).textContent(), new RegExp(`^桃園${sum(town)}$`)); await p.touchscreen.tap(...await label(p, '桃園')); await p.waitForTimeout(500); assert.ok(await p.locator('.all').isVisible())
  await p.touchscreen.tap(...await label(p, '桃園區')); assert.equal(await spot(p), '桃園市桃園區'); assert.equal(await text(p, '.spot small >> nth=0'), `${town.sort((a, b) => years(a) - years(b)).findIndex(t => t.t === '桃園區') + 1}／${town.length}`); assert.match(await text(p, '.facts'), new RegExp(years(town.find(t => t.t === '桃園區')).toFixed(1))); assert.ok(await map(p) >= .7)
  await p.reload(); await ready(p); assert.equal(await spot(p), '桃園市桃園區') // 重新整理還在同一個地方
  await p.locator('.more-of:not(.into)').click(); assert.equal(await text(p, '.card h2'), '桃園市桃園區'); assert.equal(await p.evaluate(() => document.querySelector('.map').inert), true); await p.goBack(); assert.equal(await p.locator('.card').isVisible(), false); assert.equal(await spot(p), '桃園市桃園區')
  await p.goBack(); assert.equal(await p.locator('.spot').isVisible(), false); assert.ok(await p.locator('.tune').isVisible()); await p.locator('.all').click(); await p.waitForTimeout(500); assert.equal(await p.locator('.all').isVisible(), false)
  await p.locator('.go').click(); assert.equal(await p.locator('.hits tbody tr').count(), Math.min(60, all.length)); await p.locator('.hits tbody button').nth(2).click(); await p.waitForTimeout(400); assert.equal(await text(p, '.spot small >> nth=0'), `3／${all.length}`); const third = await spot(p); await p.locator('.step').nth(1).click(); assert.notEqual(await spot(p), third); assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), '下一個地方'); await p.locator('.step').nth(0).click(); assert.equal(await spot(p), third)
  await p.locator('.spot .x').click(); await p.waitForTimeout(100); assert.ok(await p.locator('.tune').isVisible()); await p.locator('.go').click(); await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(100); assert.equal(await p.locator('.cond').count(), 4); assert.ok(await p.locator('.zoom').isVisible()); assert.equal(await p.evaluate(() => document.querySelector('.map').inert), false); await done(p) }
{ const p = await open('buy-day', PHONE); await p.locator('#t-own').click(); await p.locator('.edit label', { hasText: '當二房東' }).click(); assert.equal(path(p), '/rent-day'); await p.locator('#t-mode').click(); await p.locator('.brief').click(); await p.waitForURL('**/rules#day'); assert.ok((await text(p, '.doc')).includes(WAYS['rent-day'].rule)); assert.match(await text(p, '.doc'), /10 萬到 100 萬元/); await p.goBack(); await ready(p); assert.equal(path(p), '/rent-day'); assert.equal(await p.locator('.tile[aria-pressed=true]').getAttribute('id'), 't-mode')
  await p.locator('.legend a').click(); assert.match(await text(p, '.src'), /政府資料開放授權條款/); assert.equal(path(p), '/rent-day'); await p.goBack(); await p.locator('.go').click(); await p.locator('.hits tbody button').first().click(); await p.locator('.more-of:not(.into)').click()
  for (let i = 0; i < 20 && !await p.locator('.swap:not(.into)').count(); i++) { await p.goBack(); await p.locator('.step').nth(1).click(); await p.locator('.more-of:not(.into)').click() } const town = await text(p, '.card h2') // 找一個也有月租行情的
  await p.locator('.swap:not(.into)').click(); assert.equal(path(p), '/rent-month'); assert.equal(await text(p, '.card h2'), town); await p.goBack(); assert.equal(await p.locator('.spot h2').innerText(), town); assert.equal(path(p), '/rent-month')
  await p.setViewportSize({ width: 750, height: 330 }); await p.waitForTimeout(100); assert.ok(await p.evaluate(() => { const m = document.querySelector('.map').getBoundingClientRect(), s = document.querySelector('.spot').getBoundingClientRect(); return s.left >= m.right - 1 && m.height > 270 && document.documentElement.scrollHeight <= innerHeight })); await done(p) }
console.log('手機：地圖佔六成五以上，點條件、放大、換地方、返回鍵都對')
// 8. 第二層選社區：清單拿那一區的檔另外算一次；走進去、選一個、返回、前進、重新整理
const town = name => live.find(t => t.c + t.t === name)
const inPhone = p => p.evaluate(() => { const m = document.querySelector('.map').getBoundingClientRect(), b = [...document.querySelectorAll('.tune, .spot')].find(x => x.offsetHeight).getBoundingClientRect(); return (b.top - m.top) / innerHeight })
// 一個點到一塊範圍或一段路幾公尺：每一邊上隔 2 公尺量一點，在範圍裡是 0
const gap = (x, z, l, closed = true) => { let inside = false, m = Infinity; for (let i = 0; i < l.length - (closed ? 0 : 2); i += 2) { const j = (i + 2) % l.length, [a, b, u, v] = [l[i], l[i + 1], l[j], l[j + 1]], n = Math.ceil(Math.hypot(u - a, v - b) / .02) || 1; for (let k = 0; k <= n; k++) m = Math.min(m, Math.hypot(a + (u - a) * k / n - x, b + (v - b) * k / n - z)); if (closed && (b > z) !== (v > z) && x < (u - a) * (z - b) / (v - b) + a) inside = !inside } return inside ? 0 : m * 100 }
{ let n = 0, blank = []; for (const t of live) { if (!t.s[1]) { blank.push(t.t); continue } n++ } assert.ok(n >= 270, `有社區的只有 ${n} 區`); console.log(n, '區有社區，沒有的', blank.length) }
for (const [name, size] of [['新北市板橋區', [390, 664]], ['桃園市中壢區', [375, 553]], ['金門縣金城鎮', [320, 568]], ['高雄市左營區', null]]) {
  const t = town(name), d = await blocks(t), p = await open('/' + t.s[0], size ? { ...PHONE, viewport: { width: size[0], height: size[1] } } : {}), now = async () => { await p.waitForTimeout(480); return num((await p.locator('[role=status]').textContent()).match(/([\d,]+) 筆/)[1]) } // 念給讀屏器聽的那一句有完整的筆數
  const hits = (max, old, beds = 0) => total(d.list.filter(g => g.y && Math.max(0, 2026 - +g.y.slice(0, 4)) <= old).map(g => g.s.filter(s => s[4] <= max && (!beds || s[3] === beds)).length))
  assert.equal(await text(p, 'h1'), `${t.t}，選哪個社區？`); assert.match(await p.title(), new RegExp(`^${name}，選哪個社區？`)); assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), `${SITES.home.host}/${t.s[0]}`)
  assert.equal(await now(), t.s[2], name + '一開始不篩')
  // 離殯葬設施走路 5 分鐘外（一分鐘是直線 80÷1.3 公尺，五分鐘是 308 公尺）：差 10 公尺以內的兩邊都算對
  { const away = g => Math.min(...d.poi.tomb.map(([, x, z, l]) => l ? gap(g.x, g.z, l) : Math.hypot(x - g.x, z - g.z) * 100))
    const far = d.list.map(g => [away(g), g.s.length]), least = total(far.filter(v => v[0] >= 314).map(v => v[1])), most = total(far.filter(v => v[0] >= 302).map(v => v[1]))
    if (size) { await set(p, 'group', 'far'); assert.equal(await p.locator('.tile[aria-pressed=true]').getAttribute('id'), 't-tomb'); assert.equal(await now(), t.s[2], '只是打開圖層不能改結果'); await p.locator('.edit input').evaluate(i => { i.value = 5; i.dispatchEvent(new Event('input', { bubbles: true })) }) } else { await p.locator('#a-tomb').click(); await dial(p, { tomb: 5 }) }
    await p.waitForTimeout(150); const n = await now(); assert.ok(n >= least && n <= most, `${name} 離殯葬設施走路 5 分鐘外 ${n}，應該在 ${least}～${most}`)
    if (size) { assert.ok(await inPhone(p) >= .65); await p.locator('.edit input').evaluate(i => { i.value = 0; i.dispatchEvent(new Event('input', { bubbles: true })) }); await set(p, 'group', 'house') } else await p.locator('#a-tomb').click() }
  if (size) { assert.ok(await inPhone(p) >= .65, `${name} 地圖只有 ${await inPhone(p)}`); assert.doesNotMatch(await p.evaluate(() => [...document.querySelectorAll('.map, .tune')].map(e => e.innerText).join('')), /。/)
    await p.locator('#t-age').click(); await p.locator('.edit input').evaluate(i => { i.value = 10; i.dispatchEvent(new Event('input', { bubbles: true })) }); await p.waitForTimeout(150); assert.equal(await now(), hits(Infinity, 10), name + '十年內'); await p.locator('#t-total').click(); await p.locator('.edit input').evaluate(i => { i.value = 1000; i.dispatchEvent(new Event('input', { bubbles: true })) }); await p.waitForTimeout(150); assert.equal(await now(), hits(1000, 10), name + '十年內、一千萬以下') }
  else { await dial(p, { total: 1500, age: 30 }); assert.equal(await now(), hits(1500, 30), name) }
  await done(p)
}
{ const t = town('新北市板橋區'), p = await open('home', PHONE), spot = () => p.locator('.spot h2').innerText(), tap = () => p.evaluate(() => [...document.querySelectorAll('.t')].find(e => e.t.c + e.t.t === '新北市板橋區').dispatchEvent(new MouseEvent('click', { bubbles: true })))
  await tap(); await p.waitForTimeout(500); if (!await p.locator('.spot .into').count()) { await tap(); await p.waitForTimeout(500) } await p.locator('.spot .into').click(); await p.waitForFunction(() => location.pathname !== '/' && /\d/.test(document.querySelector('.go b').textContent)); assert.equal(path(p), '/' + t.s[0]);
  await p.locator('.go').click(); const first = await p.locator('.hits tbody button').nth(1).evaluate(b => b.firstChild.textContent); await p.locator('.hits tbody button').nth(1).click(); await p.waitForTimeout(400); assert.equal(await spot(), first)
  await p.locator('.more-of:not(.into)').click(); await p.waitForTimeout(250); assert.equal(await text(p, '.card h2'), first); assert.ok(await p.locator('.deals tbody tr').count() > 0)
  { const d = await blocks(t), i = d.list.findIndex(g => (g.nm ?? g.a) === first), w = d.walk.mrt; assert.match(await text(p, '.pane'), new RegExp(`捷\\n${w.n[w.i[i]]}\\n${w.m[i]} 分鐘`), '走到捷運幾分鐘'); assert.doesNotMatch((await p.locator('.nearby').allInnerTexts()).join(''), /公尺/) }
  await p.goBack(); await p.waitForTimeout(200)
  await p.reload(); await ready(p); await p.waitForTimeout(300); assert.equal(await spot(), first)
  for (let i = 0; i < 4 && path(p) !== '/'; i++) { await p.goBack(); await p.waitForTimeout(500) } assert.equal(path(p), '/'); assert.equal(await p.title(), WAYS.home.title); await p.goForward(); await p.waitForFunction(() => location.pathname !== '/' && /社區/.test(document.title)); await p.waitForTimeout(500)
  await p.locator('.back').click(); await p.waitForTimeout(400); assert.equal(path(p), '/'); await done(p) }
// 舊 iPhone：往回看的正規式要 iOS 16.4 才看得懂，寫了整頁打不開；畫布上的圓角方塊要 iOS 16，沒有的畫直角，價錢牌照樣掛得上
for (const f of ['app.js', 'ways.js', 'blocks.js', 'attractions.js']) assert.doesNotMatch(await (await fetch(`${on.rent}/${f}`)).text(), /\(\?<[=!]/, f)
{ const p = await open('/new-taipei/banqiao', { ...PHONE, before: () => { delete CanvasRenderingContext2D.prototype.roundRect } }); assert.equal(await p.evaluate(() => { const c = document.createElement('canvas').getContext('2d'); c.beginPath(); c.roundRect(2, 2, 4, 4, 2); return c.isPointInPath(2.2, 2.2) }), true, '應該是直角的'); await p.waitForTimeout(300); await done(p) }
// 每一區都打得開：檔案齊、沒有壞掉的數字、名稱不是人名；畫面抽六區把每一個社區點過
{ let care = 0, nurse = 0; const name = /負責人|先生|女士|[<>?%]|等[\d一二三四五六七八九十]+[人戶名位]/; let n = 0; for (const t of server ? live : ['新北市板橋區', '花蓮縣花蓮市', '南投縣埔里鎮', '宜蘭縣羅東鎮'].map(town)) { const d = await blocks(t); assert.equal(d.list.length, t.s[1], t.t); assert.equal(d.i, live.indexOf(t)); assert.ok(!d.poi.lot || !/雲林|台東|金門|澎湖|連江|屏東|新竹市/.test(t.c), t.t + '：停車場太少，不該列'); care += !!d.poi.care; nurse += !!d.poi.nurse; assert.ok(Object.values(d.poi).flat().every(([a, x, z, l]) => a && !/[<>&]/.test(a) && Number.isFinite(x + z) && (!l || (l.length >= 6 && l.length % 2 === 0 && l.every(Number.isFinite)))), t.t + '的設施'); assert.equal((await fetch(`${BASE}/${t.s[0]}`)).status, t.s[1] ? 200 : 404); assert.ok(d.ring && (t.t === '烏坵鄉' || Object.values(d.road).some(Boolean)), t.t + '的街道'); assert.ok(!d.risk.length || (await fetch(`${BASE}/risk/${t.s[0].replace('/', '-')}.json`)).ok, t.t + '的災害範圍')
    for (const g of d.list) { n++; assert.ok(Number.isFinite(g.x + g.z) && g.s.length && g.s.every(s => s.length === 7 && s[4] >= 0 && s.every(v => v !== null)) && g.a && !name.test(g.a + (g.nm ?? '')), t.t + JSON.stringify(g).slice(0, 200)) } } assert.ok(!server || care > 270, `有日照中心的只有 ${care} 區`); assert.ok(!server || nurse > 250, `有安養護理的只有 ${nurse} 區`); console.log(n, '個社區的檔案都對') }
for (const name of ['花蓮縣花蓮市', '南投縣埔里鎮', '台北市大安區']) { const p = await open('/' + town(name).s[0]), out = await p.evaluate(async () => { const bad = []; let seen = 0; for (const type of ['e', 'p', 'h']) { const s = document.querySelector('#type'); s.value = type; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 60))
    for (const b of [...document.querySelectorAll('.hits tbody button')].slice(0, 60)) { if (!b.isConnected) continue; b.click(); seen++; const t = document.querySelector('.card').innerText; if (/NaN|undefined|null|Infinity/.test(t)) bad.push(t.slice(0, 90)) } } return { bad, seen } }); assert.deepEqual(out.bad, [], name); assert.ok(out.seen > 30, `${name} 只點到 ${out.seen}`); await done(p) }
// 走路幾分鐘（data/make-walk.py）：不會比直線短，也不會比直線最近的那一個還近；地圖塗的格子跟社區的分鐘數對得起來。嫌惡設施（build.mjs 先算好的）照直線重算一次
{ const line = (g, l) => Math.min(...l.map(([, x, z]) => Math.hypot(x - g.x, z - g.z) * 100)); let n = 0, differ = 0, harm = 0
  for (const [site, names] of [['home', ['新北市板橋區', '台北市大安區', '高雄市三民區', '花蓮縣花蓮市', '金門縣金城鎮', '南投縣埔里鎮']], ['rent', ['台北市萬華區', '新北市瑞芳區', '宜蘭縣礁溪鄉']]]) for (const name of names) {
    const t = town(name), f = t.s[0].replace('/', '-'), d = await blocks(t, site), { seen = [], ...walk } = d.walk; assert.equal(seen.length > 0, site === 'rent'); assert.equal('inn' in walk, site === 'rent' && JSON.parse(read('data/dots.json'))[d.i].length > 0)
    const cells = async (k, w) => { const r = await fetch(`${on[site]}/walk/${f}-${k}.bin`), b = new Uint8Array(await r.arrayBuffer()), [x, z, a, c] = w.box; assert.ok(r.ok && b.length === a * c, name + k); return g => { const i = Math.floor(g.x * 2) - x, j = Math.floor(g.z * 2) - z; return i < 0 || j < 0 || i >= a || j >= c ? 0 : b[j * a + i] } }
    assert.deepEqual(Object.keys(d.far).sort(), [...FAR].filter(k => d.poi[k]).sort(), name); for (const [k, w] of Object.entries(d.far)) d.list.forEach((g, i) => { if (i % 9) return; const to = ([, x, z, l]) => l ? gap(g.x, g.z, l) : Math.hypot(x - g.x, z - g.z) * 100, l = d.poi[k].map(p => [p[0], to(p)]), m = Math.min(...l.map(p => p[1])), least = v => Math.floor(Math.max(0, v) * 1.3 / 80); harm++; assert.ok(w.m[i] >= least(m - 6) && w.m[i] <= least(m + 6) && l.some(([n, v]) => n === w.n[w.i[i]] && v < m + 3), `${name} ${g.a} 離${k} ${Math.round(m)} 公尺，寫成 ${w.n[w.i[i]]} ${w.m[i]} 分鐘`) })
    for (const [k, w] of [...Object.entries(walk), ...seen.map((w, i) => ['seen' + i, w])]) { const at = w.box && await cells(k, w), l = d.poi[k]
      d.list.forEach((g, i) => { if (g.x < d.box[0] || g.x > d.box[2] || g.z < d.box[1] || g.z > d.box[3]) return /* 門牌落在這一區外面的幾個，這一區的檔沒有它旁邊的設施 */; const m = w.m[i] ?? null; if (l && m !== null && m <= 25) { /* 再遠的，那個設施可能在隔壁區、不在這一區的檔裡 */ assert.ok(m * 80 >= line(g, l) - ({ mrt: 400, rail: 650 }[k] ?? 1), `${name} ${g.a} ${k} ${m} 分鐘比直線還短`); assert.ok(['mrt', 'rail'].includes(k) /* 走到出入口，不是站的那個點；make-walk.py 自己驗過 */ || !l.some(p => p[0] === w.n[w.i[i]]) || m * 80 >= line(g, l.filter(p => p[0] === w.n[w.i[i]])) - 1) }
        const v = at?.(g) ?? 0, far = v ? v - 1 : 31; n++; if (Math.abs(far - Math.min(31, m ?? 31)) > 2) differ++ }) } }
  assert.ok(n > 50000 && differ / n < .02, `格子和社區差 2 分鐘以上的有 ${differ}／${n}`); console.log('走路幾分鐘：不比直線短，地圖的格子和社區差 2 分鐘以上的', differ, '／', n, '；嫌惡設施重算', harm, '個都對') }
// 災害範圍：檔案打開才讀；每個社區在不在範圍裡，用瀏覽器拿畫的那份圖再判斷一次（畫的圖簡化過，離邊 10 公尺內的可以差）；打開哪一種都不能改結果
for (const name of ['台中市豐原區', '台南市永康區', '台北市北投區', '花蓮縣花蓮市']) { const t = town(name), d = await blocks(t), h = await (await fetch(`${BASE}/risk/${t.s[0].replace('/', '-')}.json`)).json(), p = await open('/' + t.s[0], PHONE), now = () => text(p, '.go b'), before = await now()
  assert.deepEqual(d.risk, ['flood', 'wet', 'fault', 'slide', 'sink'].filter(k => h[k]), name)
  const out = await p.evaluate(({ list, h }) => { const c = document.createElement('canvas').getContext('2d'), path = s => new Path2D(s), flood = h.flood?.map(path) ?? [], fault = (h.fault ?? []).map(([n, s]) => [n, path(s)]), slide = path(h.slide ?? ''); const around = [[0, 0], ...[5, 10].flatMap(r => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [r * Math.cos(i * Math.PI / 4), r * Math.sin(i * Math.PI / 4)]))]; return list.map(([x, z, f, q, l]) => { const some = is => around.some(([a, b]) => is(p => c.isPointInPath(p, (x - h.at[0]) * 100 + a, (z - h.at[1]) * 100 + b, 'evenodd'))); return [some(hit => flood.reduce((a, p, i) => hit(p) ? i + 1 : a, 0) === f), some(hit => q ? fault.some(([n, p]) => n === q && hit(p)) : !fault.some(([, p]) => hit(p))), some(hit => hit(slide) === l)] }) }, { list: d.list.map(g => [g.x, g.z, Math.max(0, g.f ?? 0), typeof g.q === 'string' ? g.q : '', g.l > 0]), h })
  for (const i of [0, 1, 2]) { const bad = out.filter(r => !r[i]).length; assert.ok(bad <= 1, `${name} 第 ${i} 種有 ${bad}／${out.length} 個對不起來`) }
  await set(p, 'group', 'risk'); await p.waitForFunction(() => /幾公尺|淹過|敏感區|幾公分/.test(document.querySelector('.edit .key').textContent)); assert.equal(await now(), before, '打開災害範圍不能改結果'); assert.ok(await inPhone(p) >= .65); assert.doesNotMatch(await p.evaluate(() => [...document.querySelectorAll('.map, .tune')].map(e => e.innerText).join('')), /。/)
  const kinds = { flood: g => g.f > 0, fault: g => typeof g.q === 'string', slide: g => g.l > 0 }; for (const [k, is] of Object.entries(kinds)) if (h[k]) assert.equal(await text(p, `#t-${k} b`), `${int(d.list.filter(is).length)} 個社區`)
  await p.reload(); await ready(p); await p.waitForTimeout(300); assert.equal(await p.locator('[name=group]:checked').getAttribute('value'), 'risk'); assert.equal(await p.locator('#t-wet').count(), 1); assert.equal(await p.locator('#t-flood').count(), +FLOOD_SIM); assert.ok(FLOOD_SIM || !d.list.some(g => g.f), '淹水模擬還沒決定要放，檔裡也不能有')
  await p.locator('.brief').click(); await p.waitForTimeout(300); assert.ok(await p.locator('#risk').evaluate(e => { const y = e.getBoundingClientRect().y; return y > 40 && y < 140 })); await p.goBack(); await done(p) }
{ const t = town('台中市豐原區'), d = await blocks(t), p = await open('/' + t.s[0]), g = [...d.list].sort((a, b) => b.s.length - a.s.length)[0], n = g.s.filter(s => `${2023 + Math.floor((s[0] + 11) / 12)}-${String((s[0] + 11) % 12 + 1).padStart(2, '0')}` < g.y.slice(0, 7)).length; assert.ok(n > 0 && n < g.s.length); assert.match(await text(p, '.pane'), new RegExp(`其中 ${n} 筆是蓋好之前簽的預售約`)); await p.route('**/risk/*.json', r => r.abort()); await p.locator('#a-fault').click(); await p.waitForFunction(() => /沒有載入/.test(document.querySelector('.legend .key').textContent)); await p.unroute('**/risk/*.json'); await p.locator('#a-slide').click(); await p.waitForTimeout(400); await p.locator('#a-fault').click(); assert.match(await text(p, '.legend .key'), /三義斷層[\s\S]*個社區在範圍裡/); assert.equal(await p.locator('#a-slide').getAttribute('aria-pressed'), 'false'); await p.locator('#a-fault').click(); assert.equal(await p.locator('.legend .key').count(), 0); await p.context().close() }
// 放 Airbnb 的也走得進每一區：沒有社區的看得到週邊；在裡面換做法留在那一區；沒有登記的民宿就說
{ const p = await open('/?at=yilan/luodong', PHONE), at = () => new URL(p.url()).pathname + new URL(p.url()).search; assert.match(await p.title(), /羅東鎮，週邊有什麼？/); assert.equal(await p.locator('.tile[aria-pressed=true]').getAttribute('id'), 't-inn'); assert.ok(await inPhone(p) >= .65); await p.locator('.back').click(); await p.waitForTimeout(400); assert.equal(at(), '/'); assert.equal(await p.locator('.spot h2').innerText(), '宜蘭縣羅東鎮'); await p.reload(); await ready(p); assert.equal(at(), '/'); await p.locator('.spot .into').click(); await p.waitForFunction(() => /luodong/.test(location.search)); await p.goBack(); await p.waitForFunction(() => !location.search); assert.equal(await p.title(), WAYS['buy-any'].title); await done(p)
  const q = await open('/?at=taipei/daan'), url = () => new URL(q.url()).pathname + new URL(q.url()).search; assert.equal(await text(q, 'h1'), '大安區，週邊有什麼？'); assert.match(await text(q, '.pane'), /買到以後可以怎麼租[\s\S]*不能登記民宿/); await q.locator('#reg').selectOption('1'); assert.match(await text(q, '.head h2'), /^0 個社區符合$/); assert.equal(await text(q, '.note'), '大安區還沒有登記的民宿'); await q.locator('#reg').selectOption('')
  await set(q, 'own', 'rent'); await q.waitForFunction(() => location.pathname === '/rent'); assert.equal(url(), '/rent?at=taipei/daan'); assert.doesNotMatch(await text(q, '.pane'), /買到以後/); await done(q)
  const s = await open('/?at=taipei/shilin'); await s.locator('#reg').selectOption('1'); assert.equal(num((await text(s, '.head h2')).match(/[\d,]+/)[0]), (await blocks(town('台北市士林區'))).list.filter(g => g.k === 'h').length); await done(s) }
// 放大到一區自己讀那一區的社區，筆數跟外面寫的一樣；滑到隔壁換隔壁的，縮小退回選區
for (const [start, sub] of [['home', ''], ['buy-any', '/?at=']]) { const p = await open(start), url = () => new URL(p.url()).pathname + new URL(p.url()).search, to = sub || '/', box = await p.locator('.land').boundingBox(), at = name => p.evaluate(k => { const b = [...document.querySelectorAll('.t')].find(e => e.t.c + e.t.t === k).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] }, name)
  await p.keyboard.press('Escape'); await dial(p, { total: 2000 }); await p.waitForFunction(() => /符合/.test(document.querySelector('.legend').textContent))
  for (let i = 0; i < 40 && url().length <= WAYS[start].path.length; i++) { await p.mouse.move(...await at('台北市大安區')); await p.mouse.wheel(0, -100); await p.waitForTimeout(220) } assert.equal(url(), to + 'taipei/daan', start); assert.ok((await p.locator('.go b').textContent()).startsWith(int(cnt(town('台北市大安區'), s => s[1] <= 2000))))
  const mid = [box.x + 300, box.y + 400]; for (let i = 0; i < 12 && url() === to + 'taipei/daan'; i++) { await p.mouse.move(...mid); await p.mouse.down(); await p.mouse.move(mid[0], mid[1] - 160, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(400) } assert.ok(['taipei/wenshan', 'new-taipei/xindian'].includes(url().slice(to.length)), start + ' 往南滑到 ' + url()); assert.match(await p.title(), /^(台北市文山區|新北市新店區)，/)
  for (let i = 0; i < 40 && url() !== WAYS[start].path; i++) { await p.mouse.move(...mid); await p.mouse.wheel(0, 100); await p.waitForTimeout(120) } assert.equal(url(), WAYS[start].path); assert.equal(await p.title(), WAYS[start].title); await done(p) }
// 網路慢的時候：那一區還沒到，不先閃一下「選哪一區」
{ const c = await browser.newContext(), p = await c.newPage(); await p.route('**/blocks/*.json', async r => { await new Promise(s => setTimeout(s, 900)); await r.continue() }); await p.goto(`${BASE}/${town('桃園市中壢區').s[0]}`); await p.waitForFunction(() => document.querySelectorAll('.t').length > 300); assert.equal(await text(p, 'h1'), '中壢區，選哪個社區？'); assert.equal(await p.locator('.panel').isVisible(), false); await ready(p); assert.equal(await text(p, 'h1'), '中壢區，選哪個社區？'); assert.ok(await p.locator('.panel').isVisible()); await c.close() }
{ const c = await browser.newContext(PHONE), p = await c.newPage(); await p.route('**/blocks/*.json', r => r.abort()); await p.goto(`${BASE}/${town('新北市板橋區').s[0]}`); await ready(p); await p.waitForTimeout(300); assert.equal(path(p), '/'); assert.equal(await p.title(), WAYS.home.title); assert.equal(await p.locator('.spot h2').innerText(), '新北市板橋區'); assert.equal(await p.locator('.spot .into').innerText(), '再試一次'); await p.unroute('**/blocks/*.json'); await p.locator('.spot .into').click(); await p.waitForFunction(() => /banqiao/.test(location.pathname)); await c.close() } // 讀不到那一區就停在選區
console.log('選社區：清單、走進走出、重新整理都對')
// 外國客去過的景點：各種旅客的比例用人數加權，要等於全部旅客的；名單、連結、離多遠都拿 visitors.json 另外算一次
const { n: asked, lands, list: spots, src: from } = JSON.parse(read('data/visitors.json')), pc = (o, i) => Math.round(o.p[i]), slug = o => live[o.t].s[0]
{ assert.equal(lands.reduce((s, l) => s + l[1], 0), asked); for (const o of spots) { assert.equal(o.p.length, lands.length + 1, o.n); assert.ok(o.p.every(v => v >= 0 && v <= 100) && Math.abs(lands.reduce((s, l, i) => s + l[1] * o.p[i + 1], 0) / asked - o.p[0]) < .02, o.n); assert.ok(o.x === undefined || live[o.t], o.n + ' 有位置沒有鄉鎮') }
  // 中心點或範圍上的任何一點，在寫的那一區裡（差 500 公尺以內都算，界線簡化過；基隆港的中心點在水面上）
  const p = await open('buy-any'), off = await p.evaluate(l => { const s = document.querySelector('.land'), T = [...document.querySelectorAll('.t')], around = [[0, 0], ...[2, 5].flatMap(r => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [r * Math.cos(i * Math.PI / 4), r * Math.sin(i * Math.PI / 4)]))]; return l.filter(([, name, pts]) => { const e = T.find(e => e.t.c + e.t.t === name), q = s.createSVGPoint(); return !pts.some(([x, z]) => around.some(([a, b]) => { q.x = x + a; q.y = z + b; return e.isPointInFill(q) })) }).map(o => o[0]) }, spots.filter(o => o.x !== undefined && !o.wide).map(o => { const t = live[o.t], [f, x, y, u, v] = islands(t), g = (o.g ?? []).flat(); return [o.n, t.c + t.t, [[o.x, o.z], ...g.filter((_, i) => i % 2 === 0).map((a, i) => [a, g[i * 2 + 1]])].map(([a, b]) => [(a - x) * f + u, (b - y) * f + v])] })); assert.deepEqual(off, [], '不在那一區裡'); await done(p) }
// 兩頁文字：每一種寬度與深淺色
for (const [name, o] of [['桌機', {}], ['桌機深色', { colorScheme: 'dark' }], ['手機', PHONE], ['手機深色', { ...PHONE, colorScheme: 'dark' }], ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }]]) for (const at of ['/rules', '/attractions']) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o }), p = await c.newPage(); p.bad = []; p.on('pageerror', e => p.bad.push(e.message)); p.on('console', m => { if (m.type() === 'error') p.bad.push(m.text()) }); await p.goto(on.rent + at); await p.waitForTimeout(200)
  assert.match(await p.title(), /｜安盈收租$/); assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), SITES.rent.host + at); assert.equal(await p.locator('h1').count(), 1); assert.equal(await p.locator('nav [aria-current=page], header [aria-current=page]').getAttribute('href'), at); assert.doesNotMatch(await text(p, 'body'), /undefined|NaN|\{\{/)
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && new Set([...document.querySelectorAll('header a')].map(a => Math.round(a.getBoundingClientRect().top + a.getBoundingClientRect().height / 2))).size === 1), name + at + ' 橫向捲動或頁首折行')
  const r = await new AxeBuilder({ page: p }).analyze(); assert.deepEqual(r.violations.map(v => `${v.id} ${v.nodes[0].target}`), [], name + at)
  if (at === '/rules') for (const w of Object.values(WAYS)) assert.equal(await p.locator(w.law || 'h1').count(), 1, w.path)
  else for (const i of name === '手機' ? [0, 1, 3, lands.length] : [0]) { await p.locator('.from').selectOption({ index: i }); const w = spots.filter(o => pc(o, i) >= 1), rows = await p.locator('.seen tbody tr:not([hidden])').evaluateAll(l => l.map(r => [r.querySelector('th').firstChild.textContent, +r.cells[1].textContent, r.querySelector('a[href]')?.getAttribute('href') ?? null]))
    assert.deepEqual(rows.map(r => r[1]), w.map(o => pc(o, i)).sort((a, b) => b - a)); assert.equal(num((await text(p, '.count')).match(/有 (\d+) 個/)[1]), w.length); const land = i ? lands[i - 1][0] : ''; assert.deepEqual(rows.filter(r => r[2]).map(r => decodeURI(r[2])).sort(), w.filter(o => pc(o, i) >= 5 && o.x !== undefined && !o.wide).map(o => `/?at=${slug(o)}&from=${land}`).sort()); assert.equal(new URL(p.url()).search, land && `?from=${encodeURIComponent(land)}`) }
  if (at === '/attractions') { assert.equal(await p.locator('.doc > ul.small li').count(), from.length + 1); /* 多的那一筆是問卷 */ assert.equal(await p.locator('.doc details li').count(), spots.filter(o => o.g).length); assert.equal(await p.locator('.doc a[href="https://www.openstreetmap.org/copyright"]').innerText().then(s => /© OpenStreetMap contributors/.test(s)), true); await p.goto(on.rent + at + '?from=' + encodeURIComponent(lands[2][0])); assert.equal(await p.locator('.from').inputValue(), lands[2][0]) } await done(p)
}
{ const blue = p => p.evaluate(() => { const c = document.querySelector('.map canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i + 2] - d[i] > 60 && d[i] < 90) n++; return n }), p = await open('buy-any'), before = await p.locator('.go b').textContent(); assert.ok(await blue(p) < 50); await p.locator('#a-seen').click(); await p.locator('.whose .from').waitFor(); await p.waitForTimeout(200); assert.ok(await blue(p) > 1000); assert.match(await text(p, '.legend'), /受訪旅客去過幾 %[\s\S]*© OpenStreetMap/); assert.equal(await p.locator('.go b').textContent(), before, '打開景點不能改結果')
  await p.locator('.from').selectOption({ index: 1 }); assert.match(await p.locator('.whose .brief').getAttribute('href'), new RegExp('from=' + encodeURIComponent(lands[0][0]))); await p.reload(); await ready(p); await p.locator('.whose .from').waitFor(); assert.equal(await p.locator('.from').inputValue(), '1'); await p.locator('#a-seen').click(); await p.waitForTimeout(150); assert.ok(await blue(p) < 50); await done(p) }
{ const p = await open('buy-day', PHONE), map = () => inPhone(p); await p.route('**/visitors.json', r => r.abort()); await p.locator('#t-seen').click(); await p.waitForFunction(() => /沒有載入，請再按一次/.test(document.querySelector('.edit').textContent)); await p.unroute('**/visitors.json'); await p.locator('#t-seen').click(); await p.locator('.edit .from').waitFor(); assert.ok(await map() >= .65); await p.locator('.from').selectOption({ index: 3 }); await p.locator('.brief').click(); await p.waitForURL('**/attractions?from=*'); assert.equal(await p.locator('.from').inputValue(), lands[2][0]); await p.goBack(); await ready(p); await p.locator('.edit .from').waitFor(); assert.equal(await p.locator('.tile[aria-pressed=true]').getAttribute('id'), 't-seen'); assert.equal(await p.locator('.from').inputValue(), '3'); await p.context().close() }
// 名單點進那一區：塗層開著、選的旅客跟著；離景點走路 8 分鐘內有幾筆
for (const [name, i, size] of [['台北市萬華區', 0, null], ['新北市瑞芳區', 1, [390, 664]], ['台中市西屯區', 3, null], ['台中市北區', 3, null], ['高雄市鹽埕區', 0, null]]) { const t = town(name), d = await blocks(t, 'rent'), p = await open(`/?at=${t.s[0]}&from=${i ? encodeURIComponent(lands[i - 1][0]) : ''}`, size ? PHONE : {}), dialled = v => p.locator(size ? '.edit input' : '#c-seen').evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })) }, v), now = async () => { await p.waitForTimeout(480); return num((await p.locator('[role=status]').textContent()).match(/([\d,]+) 筆/)[1]) }
  await p.locator('.from').waitFor(); assert.equal(await p.locator('.from').inputValue(), String(i)); assert.equal(await now(), t.s[2], name + '只是打開不能改結果'); const near = d.walk.seen.filter(w => pc(spots.find(o => o.n === w.n), i) >= 5)
  await dialled(8); const n = total(d.list.filter((g, j) => near.some(w => w.m[j] <= 8)).map(g => g.s.length)); assert.ok(n > 0); assert.equal(await now(), n, name + ' 離景點走路 8 分鐘內'); if (size) assert.ok(await inPhone(p) >= .65); await done(p) }
console.log('外國客去過的景點：名單、塗層、離多遠都跟另外算的一樣')
// 9. 無障礙與窄螢幕：每一頁、每個分頁、手機的每個畫面
const TWO = ['home', 'buy-any'], folded = p => p.evaluate(() => [...document.querySelectorAll('.edit label')].filter(l => { const r = document.createRange(); r.selectNode(l.lastChild); return r.getClientRects().length > 1 }).map(l => l.textContent)) // 選項的字折成兩行的
for (const [name, o, ways = Object.keys(want)] of [['桌機淺色', {}], ['桌機深色', { colorScheme: 'dark' }, TWO], ['手機', PHONE], ['手機深色', { ...PHONE, colorScheme: 'dark' }, TWO], ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }, TWO], ['手機橫放', { ...PHONE, viewport: { width: 750, height: 330 } }, TWO]]) for (const way of ways) {
  const p = await open(way, o), look = async (at) => {
    const r = await new AxeBuilder({ page: p }).analyze(); assert.deepEqual(r.violations.map(v => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 160)}`), [], `${name} ${way} ${at}`)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), `${name} ${way} ${at} 整頁捲動`)
  }
  await look('打開')
  if (o.viewport) {
    for (const t of await p.locator('.tile[aria-pressed]').all()) { await t.click(); await p.waitForTimeout(30); assert.deepEqual(await folded(p), [], `${name} ${way} 選項折行`) } await p.locator('.tile[aria-pressed]').first().click()
    await p.locator('.legend a').click(); await p.waitForTimeout(250); await look('來源'); await p.goBack(); if (await p.locator('#t-seen').count()) { await p.locator('#t-seen').click(); await p.locator('.edit .from').waitFor(); await p.waitForTimeout(150); await look('外國客景點') }
    await p.locator('.tile[aria-pressed]').last().click(); await p.waitForTimeout(350); await look('拉桿'); await p.locator('.go').click(); await p.waitForTimeout(250); await look('清單'); await p.locator('.hits tbody button').first().click(); await p.waitForTimeout(400); await look('一個地方'); await p.locator('.more-of:not(.into)').click(); await p.waitForTimeout(250)
  }
  for (const tab of way === 'home' || way.endsWith('any') ? ['area'] : ['area', 'sum', 'visit']) { if (WAYS[way].fields) await set(p, 'tab', tab); await look(tab) }
  await done(p)
}
for (const [name, o] of [['桌機淺色', {}], ['桌機深色', { colorScheme: 'dark' }], ['手機', PHONE], ['手機深色', { ...PHONE, colorScheme: 'dark' }], ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }], ['手機橫放', { ...PHONE, viewport: { width: 750, height: 330 } }]]) {
  const p = await open('/' + town('新北市板橋區').s[0], o), look = async at => { const r = await new AxeBuilder({ page: p }).analyze(); assert.deepEqual(r.violations.map(v => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 160)}`), [], `選社區 ${name} ${at}`); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), `選社區 ${name} ${at} 整頁捲動`) }
  await look('打開'); if (o.viewport) { for (const t of await p.locator('.tile[aria-pressed]').all()) { await t.click(); await p.waitForTimeout(40); assert.deepEqual(await folded(p), [], `選社區 ${name} 選項折行`) } for (const g of ['near', 'far', 'risk']) { await set(p, 'group', g); await p.waitForTimeout(80); await look(g) } await p.locator('.go').click(); await p.waitForTimeout(250); await look('清單') } else { for (const k of ['tomb', 'sub']) await p.locator('#a-' + k).click(); await dial(p, { tomb: 8 }); await look('嫌惡設施'); await p.locator('#a-wet').click(); await p.waitForTimeout(400); await look('淹水') }
  await p.locator('.hits tbody button').first().click(); await p.waitForTimeout(400); await look('一個社區'); if (o.viewport) { await p.locator('.more-of:not(.into)').click(); await p.waitForTimeout(250); await look('細節') } await done(p)
}
console.log('axe 沒有違規，每一種寬度與深淺色都不用整頁捲'); await browser.close(); server?.close()
