// towns.json 公司官網（scripts/company/make.mjs）也讀：c、t、d、i、e、p、h 與 county 的 d 改形狀或順序，要一起改那邊
// 原始檔（in/，不進版控：民宿營運報表是觀光署的整份報表，不放到公開的 repo）→ towns.json（地圖、卡片、試算）、dots.json（每一家登記的民宿）。
// 用法：node scripts/estate/make/make.mjs。in/ 裡有：map.json（鄉鎮界線、人口、所得；裡面的買賣行情 h 混進預售，不用了）、homestays.json（觀光署民宿名冊，只留用到的欄位）、
// occupancy-2025.txt（民宿營運報表 PDF 轉的文字）、homestay-zones.csv（民宿在哪種土地），還有房價與月租，都從實價登錄算，排掉預售約和社會住宅：
// hm-2026-08.json、rents-2026-08.json 是數據核心中臺的端點 /housing/township-metrics、/housing/township-rents 原樣，2025-09～2026-08，大樓、公寓的每坪（買和租）只算樓上，租約不到 10 份的改看三年。
// 新竹市、嘉義市的來源只寫整個市，各區是用門牌坐標分的，分不出區的只在全市那一列（townshipUnassignedCount）。換下一期：放新的兩份、改 PERIOD，check.mjs 會說頁面上哪些字要跟著改。
import { file } from '../files.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
const IN = file('in/')
const text = (f) => readFileSync(new URL(f, IN), 'utf8').replace(/^\uFEFF/, '')
// 不到 10 家、10 筆的只留筆數，不寫數字：這兩個 json 是公開的，一兩家民宿的收入就是那一家的收入。跟 app/utils/estate/ways.ts 的 FEW 一樣
const FEW = 10
const few = (a) => (a[0] < FEW ? [a[0]] : a)
const n = (s) => s.replaceAll('臺', '台')
const num = (s) => Number(s.replaceAll(',', '').replace('%', ''))

const town = new Map()
const total = new Map()
const year = new Map()
const month = new Map()
let county
let from
let to
let mode
for (const line of text('occupancy-2025.txt').split(/\r?\n/)) {
  const t = line.match(/^\f?\s*(\S+)\s+各鄉鎮民宿\s+營運報表/)
  if (t) {
    county = n(t[1])
    mode = 'town'
    continue
  }
  if (/各縣市民宿營運報表/.test(line)) {
    mode = 'county'
    continue
  }
  const p = line.match(/資料期間：\s*\d+\s*年\s*(\d+)\s*月\s*至\s*\d+\s*年\s*(\d+)\s*月/)
  if (p) {
    from = +p[1]
    to = +p[2]
    continue
  }
  const r = line.match(/^\f?\s*([\d.]+%)\s+(\S+)\s+([\d,]+)\s+([\d,]+)\s+([\d.]+%)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)/)
  if (!r) continue
  const row = { avail: num(r[3]), sold: num(r[4]), occ: num(r[5]), adr: num(r[7]), rev: num(r[8]) }
  const name = n(r[2])
  if (mode === 'town' && from === 1 && to === 12) {
    if (name === '全台合計') total.set(county, row)
    else town.set(county + name, row)
  }
  if (mode === 'county' && from === 1 && to === 12) year.set(name, row)
  if (mode === 'county' && from === to) (month.get(name) ?? month.set(name, Array(12).fill(null)).get(name))[from - 1] = row
}
// 自己對帳：鄉鎮加總＝縣市合計＝縣市表；十二個月加總＝全年
for (const [c, t] of total) {
  const sum = (k) => [...town].filter(([key]) => key.startsWith(c)).reduce((a, [, v]) => a + v[k], 0)
  for (const k of ['avail', 'sold', 'rev']) {
    if (sum(k) !== t[k]) throw new Error(`${c} 鄉鎮加總 ${k} ${sum(k)} ≠ ${t[k]}`)
    if (year.get(c)[k] !== t[k]) throw new Error(`${c} 縣市表 ${k} 不同`)
  }
  const months = month.get(c)
  if (months.includes(null)) throw new Error(`${c} 少了月份`)
  const s = months.reduce((a, m) => a + m.sold, 0)
  if (s !== t.sold) console.log('十二個月加總跟全年差', c, s, t.sold)
}
console.log('鄉鎮', town.size, '縣市', total.size, '全台', year.get('全台合計'))

const K = 1113.2
const C = Math.cos((23.8 * Math.PI) / 180) // 跟地圖原型同一個投影
const PLACE = {
  金門縣: [1.6, -950, 1080, 330, 900],
  烏坵鄉: [3, 154, 454, 640, 700],
  連江縣: [2.6, 646, -841, 620, 400],
  東引鄉: [2.6, 1213, -1079, 1150, 300],
  莒光鄉: [2.6, 687, -624, 960, 640]
}
const list = JSON.parse(text('homestays.json'))
const homes = list.Hotels.filter((h) => h.HotelClasses.includes(4))
const by = Map.groupBy(homes, (h) => n(h.PostalAddress.City + h.PostalAddress.Town))
const map = JSON.parse(text('map.json'))
const csv = (f) =>
  text(f)
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.split(','))
const PERIOD = '2026-08'
const PING = 3.305785
const KIND = { elevator_building: '電梯大樓', apartment: '公寓', townhouse: '透天' }
const ROOM = { private_suite: '獨立套房', shared_suite: '分租套房', shared_room: '分租雅房' }
const BED = { bedroom_2: '2房', bedroom_3: '3房', bedroom_4_over: '4房以上' }
const wan = (v, p = 0) => +(v / 1e4).toFixed(p)
const alone = (r) => r === 'concentrated_samples' // 同一個門牌占三分之一以上，中位數只是那一棟的價錢：筆數寫 -1
const deals = new Map()
const rent = new Map()
const ping = new Map()
const zone = new Map() // 成交 [筆數, 每坪的第 25 百分位, 中位數, 第 75 百分位, 透天總價]，萬元；月租 [份數, 元, 看幾年]；每坪月租；透天依土地 [筆數, 總價]
const core = (f) => {
  const d = JSON.parse(text(`${f}-${PERIOD}.json`))
  if (d.yearMonth !== PERIOD) throw new Error(f + ' 的月份不對')
  return d.townships.filter((t) => t.townshipName).map((t) => [n(t.countyName + t.townshipName), t])
}
const code = new Map(core('hm').map(([key, t]) => [key, t.townshipCode])) // 鄉鎮市區代碼（8 碼），會員收藏的社區用它記是哪一區
for (const [key, t] of core('hm'))
  for (const z of t.townhouseZoningGroups)
    zone.set(
      key + { urban: '都市', non_urban: '非都市' }[z.zoningGroup],
      alone(z.medianTotalPriceNtdNullReason) ? [-1] : [z.totalPriceSampleCount, wan(z.medianTotalPriceNtd ?? 0)]
    )
for (const [key, t] of core('hm'))
  for (const b of t.buildingGroups) {
    const k = KIND[b.buildingGroup]
    if (!k) continue
    const land = k === '透天'
    const p = b.medianPricePerSqm
    const all = b.medianTotalPriceNtd
    deals.set(
      key + k,
      alone(b.medianPricePerSqmNullReason)
        ? [-1]
        : p && (!land || all)
          ? [
              land ? b.totalPriceSampleCount : b.pricePerSqmSampleCount,
              ...[b.p25PricePerSqm, p, b.p75PricePerSqm].map((v) => wan(v * PING, 1)),
              land ? wan(all) : 0
            ]
          : [land ? Math.min(b.pricePerSqmSampleCount, b.totalPriceSampleCount) : b.pricePerSqmSampleCount]
    )
    if (b.medianRentPerSqm) ping.set(key + k, Math.round(b.medianRentPerSqm * PING))
  }
for (const [key, t] of core('rents'))
  for (const r of t.rents) {
    const k = ROOM[r.rentalType] ?? KIND[r.buildingGroup] + (r.bedroomGroup === 'total' ? '' : BED[r.bedroomGroup])
    const v = r.medianMonthlyRentNtd
    rent.set(key + k, [alone(r.medianMonthlyRentNtdNullReason) ? -1 : r.rentSampleCount, v ? Math.round(v) : 0, v ? r.rentWindowMonths / 12 : 3]) // 沒有月租的，份數是三年的
  }
const at = (m, t, k) => m.get(t.c + t.t + k) ?? 0
const used = new Set()
for (const k of [...deals.keys(), ...zone.keys(), ...rent.keys()]) if (!map.towns.some((t) => k.startsWith(t.c + t.t))) used.add(k)
if (used.size) throw new Error('摘要對不到鄉鎮：' + [...used])
for (const t of map.towns) if (!deals.has(t.c + t.t + '透天')) throw new Error('沒有房價的區：' + t.c + t.t)
const lease = (t, k) => {
  const [c, v, y] = at(rent, t, k) || [0, 0, 1]
  return c < FEW ? [c, 0, y] : [c, v, y]
}
// 一種房子：[成交筆數, 每坪單價, 透天總價, 租約份數, 每坪月租, 整戶月租, 租約看幾年]，萬元與元
const kind = (t, name) => {
  const h = few(at(deals, t, name) || [0])
  const [c, v, y] = lease(t, name)
  return [h[0], h[2] ?? 0, h[4] ?? 0, c, v ? at(ping, t, name) : 0, v, y]
}
const byRooms = (t, name) => Object.values(BED).map((r) => lease(t, name + r))
// 登記的民宿在哪種土地（名冊的坐標對照分區圖）：[非都市土地, 國家公園, 休閒農業區, 國家風景區, 都不在]，一家可以同時在好幾種。金門、連江沒有非都市土地的圖，不列
const land = new Map(csv('homestay-zones.csv').map((r) => [n(r[1] + r[3]), r.slice(4)]))
const towns = map.towns.map((t) => {
  const l = by.get(t.c + t.t) ?? []
  const s = town.get(t.c + t.t)
  const o = land.get(t.c + t.t)
  if (+(o?.[0] ?? 0) !== l.length) throw new Error(`${t.c}${t.t} 民宿家數不同：${l.length}、${o?.[0]}`)
  if (!/^\d{8}$/.test(code.get(t.c + t.t))) throw new Error('沒有鄉鎮市區代碼：' + t.c + t.t)
  return {
    c: t.c,
    t: t.t,
    code: code.get(t.c + t.t),
    d: t.d,
    x: t.x,
    n: t.n,
    a: [t.n5, t.y, t.m, t.o],
    i: t.i, // 五年前的人口、0～14 歲、30～39 歲、65 歲以上；所得中位數（千元）
    k: Object.fromEntries(
      [
        ['e', '電梯大樓'],
        ['p', '公寓'],
        ['h', '透天']
      ].flatMap(([a, b]) => {
        const h = at(deals, t, b)
        return h && h[0] >= FEW ? [[a, [h[1], h[3]]]] : []
      })
    ), // 每坪單價的第 25、75 百分位
    e: kind(t, '電梯大樓'),
    p: kind(t, '公寓'),
    h: kind(t, '透天'),
    u: lease(t, '獨立套房'),
    g: lease(t, '分租套房'),
    r: lease(t, '分租雅房'),
    q: { e: byRooms(t, '電梯大樓'), p: byRooms(t, '公寓'), h: byRooms(t, '透天') },
    z: ['非都市', '都市'].map((k) => few(at(zone, t, k) || [0])),
    ...(l.length >= FEW && o[1] && { o: o.slice(1).map(Number) }),
    b: [
      l.length,
      l.reduce((a, h) => a + (h.TotalRooms || 0), 0),
      ...(l.length >= FEW && s?.avail ? [s.occ, s.adr, +(s.rev / (s.avail / 365) / 1e4).toFixed(1)] : [])
    ]
  }
})
const county2 = map.county.map((c) => {
  const k = homes.filter((h) => n(h.PostalAddress.City) === c.c).length
  return { ...c, k, m: k < FEW ? [] : month.get(c.c).map((m) => m.occ) }
}) // k 家數、m 十二個月的住用率
writeFileSync(file('towns.json'), JSON.stringify({ towns, county: county2 }))
let out = 0
const inside = new Map(
  map.towns.map((t) => {
    let x = 0
    let y = 0
    const p = t.d
      .split('z')
      .filter(Boolean)
      .flatMap((r) =>
        r
          .slice(1)
          .split('l')
          .map((v, i) => {
            const [a, b] = v.split(',').map(Number)
            if (i) {
              x += a
              y += b
            } else {
              x = a
              y = b
            }
            return [x, y]
          })
      )
    return [
      t.c + t.t,
      [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]
    ]
  })
)
const dots = map.towns.map(() => []) // 跟 towns.json 同順序，一區一串 x,y
for (const h of homes) {
  const c = n(h.PostalAddress.City)
  const t = n(h.PostalAddress.Town)
  const k = PLACE[t] ?? PLACE[c]
  let x = (h.PositionLon - 119.3) * K * C
  let y = (25.4 - h.PositionLat) * K
  if (k) {
    x = (x - k[1]) * k[0] + k[3]
    y = (y - k[2]) * k[0] + k[4]
  }
  const b = inside.get(c + t)
  if (x < b[0] - 40 || y < b[1] - 40 || x > b[2] + 40 || y > b[3] + 40) {
    out++
    continue
  } // 坐標不在自己的鄉鎮附近（填錯的）不畫
  dots[map.towns.findIndex((m) => m.c === c && m.t === t)].push(Math.round(x * 10) / 10, Math.round(y * 10) / 10)
}
writeFileSync(file('dots.json'), JSON.stringify(dots))
console.log('名冊', homes.length, '家；坐標不合的', out, '；畫', dots.flat().length / 2, '點')
for (const c of ['澎湖縣', '屏東縣', '宜蘭縣', '台南市', '台北市'])
  console.log(c, county2.find((x) => x.c === c).k, '家', county2.find((x) => x.c === c).m.join(' '))
