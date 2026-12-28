// 原始檔（in/，不進版控：民宿營運報表是觀光署的整份報表，不放到公開的 repo）→ towns.json（地圖、卡片、試算）、dots.json（每一家登記的民宿）。
// 用法：node estate/data/make.mjs。in/ 裡有：map.json（鄉鎮界線、人口、所得；裡面的買賣行情 h 混進預售，不用了）、homestays.json（觀光署民宿名冊，只留用到的欄位）、
// occupancy-2025.txt（民宿營運報表 PDF 轉的文字）、七份 csv（政府資料後台從實價登錄算的房價、透天與租金摘要，2025-12～2026-11，房價排掉了預售；和買賣、租約各一份同一個門牌占太多的格子）。
// 新竹市、嘉義市的來源只寫整個市，各區是它用門牌坐標分的，沒有坐標的不在裡面。
import { readFileSync, writeFileSync } from 'node:fs'
const IN = new URL('in/', import.meta.url), HERE = new URL('.', import.meta.url), text = f => readFileSync(new URL(f, IN), 'utf8').replace(/^\uFEFF/, '')
// 不到 10 家、10 筆的只留筆數，不寫數字：這兩個 json 是公開的，一兩家民宿的收入就是那一家的收入。跟 src/ways.js 的 FEW 一樣
const FEW = 10, few = a => a[0] < FEW ? [a[0]] : a
const n = s => s.replaceAll('臺', '台'), num = s => Number(s.replaceAll(',', '').replace('%', ''))

const town = new Map(), total = new Map(), year = new Map(), month = new Map(); let county, from, to, mode
for (const line of text('occupancy-2025.txt').split(/\r?\n/)) {
  const t = line.match(/^\f?\s*(\S+)\s+各鄉鎮民宿\s+營運報表/); if (t) { county = n(t[1]); mode = 'town'; continue }
  if (/各縣市民宿營運報表/.test(line)) { mode = 'county'; continue }
  const p = line.match(/資料期間：\s*\d+\s*年\s*(\d+)\s*月\s*至\s*\d+\s*年\s*(\d+)\s*月/); if (p) { from = +p[1]; to = +p[2]; continue }
  const r = line.match(/^\f?\s*([\d.]+%)\s+(\S+)\s+([\d,]+)\s+([\d,]+)\s+([\d.]+%)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)/); if (!r) continue
  const row = { avail: num(r[3]), sold: num(r[4]), occ: num(r[5]), adr: num(r[7]), rev: num(r[8]) }, name = n(r[2])
  if (mode === 'town' && from === 1 && to === 12) { if (name === '全台合計') total.set(county, row); else town.set(county + name, row) }
  if (mode === 'county' && from === 1 && to === 12) year.set(name, row)
  if (mode === 'county' && from === to) (month.get(name) ?? month.set(name, Array(12).fill(null)).get(name))[from - 1] = row
}
// 自己對帳：鄉鎮加總＝縣市合計＝縣市表；十二個月加總＝全年
for (const [c, t] of total) {
  const sum = k => [...town].filter(([key]) => key.startsWith(c)).reduce((a, [, v]) => a + v[k], 0)
  for (const k of ['avail', 'sold', 'rev']) { if (sum(k) !== t[k]) throw new Error(`${c} 鄉鎮加總 ${k} ${sum(k)} ≠ ${t[k]}`); if (year.get(c)[k] !== t[k]) throw new Error(`${c} 縣市表 ${k} 不同`) }
  const months = month.get(c); if (months.includes(null)) throw new Error(`${c} 少了月份`)
  const s = months.reduce((a, m) => a + m.sold, 0); if (s !== t.sold) console.log('十二個月加總跟全年差', c, s, t.sold)
}
console.log('鄉鎮', town.size, '縣市', total.size, '全台', year.get('全台合計'))

const K = 1113.2, C = Math.cos(23.8 * Math.PI / 180) // 跟地圖原型同一個投影
const PLACE = { 金門縣: [1.6, -950, 1080, 330, 900], 烏坵鄉: [3, 154, 454, 640, 700], 連江縣: [2.6, 646, -841, 620, 400], 東引鄉: [2.6, 1213, -1079, 1150, 300], 莒光鄉: [2.6, 687, -624, 960, 640] }
const list = JSON.parse(text('homestays.json')), homes = list.Hotels.filter(h => h.HotelClasses.includes(4))
const by = Map.groupBy(homes, h => n(h.PostalAddress.City + h.PostalAddress.Town))
const map = JSON.parse(text('map.json'))
// 政府資料後台給的兩份實價登錄摘要（2025-12～2026-11）：透天依土地分、租約依類型分
const csv = f => text(f).trim().split(/\r?\n/).slice(1).map(l => l.split(','))
const deals = new Map(csv('township-12m.csv').map(r => [n(r[1] + r[2]) + r[3], r.slice(4).map(Number)])) // [筆數, 每坪的第 25 百分位, 中位數, 第 75 百分位, 總價中位數]，萬元
for (const [c, t, type] of csv('same-door-plate.csv')) { const key = n(c + t) + type; if (!deals.has(key)) throw new Error('對不到的格子：' + key); deals.set(key, [-1]) } // 跟租約同一條規則：同一個門牌占三分之一以上的不當行情
const zone = new Map(csv('townhouse-zone-12m.csv').map(r => [n(r[0] + r[1]) + r[2], [+r[3], +r[4]]]))
const rent = new Map(csv('rent-12m.csv').map(r => [n(r[0] + r[1]) + r[2], [+r[8], +r[9], +r[10]]])) // 不含社會住宅：份數、月租中位數、每坪月租中位數
const at = (m, t, k) => m.get(t.c + t.t + k) ?? 0
const used = new Set(); for (const k of [...deals.keys(), ...zone.keys(), ...rent.keys()]) if (!map.towns.some(t => k.startsWith(t.c + t.t))) used.add(k)
if (used.size) throw new Error('摘要對不到鄉鎮：' + [...used])
// 一種房子：[成交筆數, 每坪單價, 總價, 租約份數, 每坪月租, 整戶月租]，萬元與元
const kind = (t, name) => { const h = few(at(deals, t, name) || [0]), r = few(at(rent, t, name) || [0]); return [h[0], h[2] ?? 0, h[4] ?? 0, r[0], r[2] ?? 0, r[1] ?? 0] }
// 二房東用的：整戶依房數、分租雅房（一年）、透天整棟（三年）
const rooms = new Map(csv('rent-rooms-12m.csv').map(r => [n(r[0] + r[1]) + r[2] + r[3], [+r[4], +r[5]]]))
const house = new Map(csv('rent-house-36m.csv').map(r => [n(r[0] + r[1]), [+r[2], +r[3]]]))
// 同一個門牌占三分之一以上的格子（多半是套房），中位數只是那一棟的價錢，不當行情：筆數寫 -1
for (const [f, c, t, type, n2] of csv('rent-one-address.csv')) {
  const [m, k] = { 'rent-12m': [rent, type], 'rent-rooms-12m': [rooms, type + n2], 'rent-house-36m': [house, ''] }[f], key = n(c + t) + k
  if (!m.has(key)) throw new Error('對不到的格子：' + f + key); m.set(key, [-1])
}
const byRooms = (t, name) => ['2房', '3房', '4房以上'].map(r => few(at(rooms, t, name + r) || [0]))
// 登記的民宿在哪種土地（名冊的坐標對照分區圖）：[非都市土地, 國家公園, 休閒農業區, 國家風景區, 都不在]，一家可以同時在好幾種。金門、連江沒有非都市土地的圖，不列
const land = new Map(csv('homestay-zones.csv').map(r => [n(r[1] + r[3]), r.slice(4)]))
const towns = map.towns.map(t => {
  const l = by.get(t.c + t.t) ?? [], s = town.get(t.c + t.t), o = land.get(t.c + t.t)
  if (+(o?.[0] ?? 0) !== l.length) throw new Error(`${t.c}${t.t} 民宿家數不同：${l.length}、${o?.[0]}`)
  return { c: t.c, t: t.t, d: t.d, x: t.x, n: t.n,
    a: [t.n5, t.y, t.m, t.o], i: t.i, // 五年前的人口、0～14 歲、30～39 歲、65 歲以上；所得中位數（千元）
    k: Object.fromEntries([['e', '電梯大樓'], ['p', '公寓'], ['h', '透天']].flatMap(([a, b]) => { const h = at(deals, t, b); return h && h[0] >= FEW ? [[a, [h[1], h[3]]]] : [] })), // 每坪單價的第 25、75 百分位
    e: kind(t, '電梯大樓'), p: kind(t, '公寓'), h: kind(t, '透天'), u: few(at(rent, t, '獨立套房') || [0]), g: few(at(rent, t, '分租套房') || [0]), r: few(at(rooms, t, '分租雅房') || [0]), y: few(at(house, t, '') || [0]),
    q: { e: byRooms(t, '電梯大樓'), p: byRooms(t, '公寓'), h: byRooms(t, '透天') },
    z: ['非都市', '都市'].map(k => few(at(zone, t, k) || [0])),
    ...(l.length >= FEW && o[1] && { o: o.slice(1).map(Number) }),
    b: [l.length, l.reduce((a, h) => a + (h.TotalRooms || 0), 0), ...(l.length >= FEW && s?.avail ? [s.occ, s.adr, +(s.rev / (s.avail / 365) / 1e4).toFixed(1)] : [])] }
})
const county2 = map.county.map(c => { const k = homes.filter(h => n(h.PostalAddress.City) === c.c).length; return { ...c, k, m: k < FEW ? [] : month.get(c.c).map(m => m.occ) } }) // k 家數、m 十二個月的住用率
writeFileSync(new URL('towns.json', HERE), JSON.stringify({ towns, county: county2 }))
let out = 0
const inside = new Map(map.towns.map(t => { let x = 0, y = 0; const p = t.d.split('z').filter(Boolean).flatMap(r => r.slice(1).split('l').map((v, i) => { const [a, b] = v.split(',').map(Number); if (i) { x += a; y += b } else { x = a; y = b } return [x, y] })); return [t.c + t.t, [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))]] }))
const dots = map.towns.map(() => []) // 跟 towns.json 同順序，一區一串 x,y
for (const h of homes) {
  const c = n(h.PostalAddress.City), t = n(h.PostalAddress.Town), k = PLACE[t] ?? PLACE[c]
  let x = (h.PositionLon - 119.3) * K * C, y = (25.4 - h.PositionLat) * K
  if (k) { x = (x - k[1]) * k[0] + k[3]; y = (y - k[2]) * k[0] + k[4] }
  const b = inside.get(c + t); if (x < b[0] - 40 || y < b[1] - 40 || x > b[2] + 40 || y > b[3] + 40) { out++; continue } // 坐標不在自己的鄉鎮附近（填錯的）不畫
  dots[map.towns.findIndex(m => m.c === c && m.t === t)].push(Math.round(x * 2) / 2, Math.round(y * 2) / 2)
}
writeFileSync(new URL('dots.json', HERE), JSON.stringify(dots))
console.log('名冊', homes.length, '家；坐標不合的', out, '；畫', dots.flat().length / 2, '點')
for (const c of ['澎湖縣', '屏東縣', '宜蘭縣', '台南市', '台北市']) console.log(c, county2.find(x => x.c === c).k, '家', county2.find(x => x.c === c).m.join(' '))
