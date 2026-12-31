// 觀光客去的景點：觀光署逐筆問卷算的比例（數據核心中臺）＋景點範圍（政府資料後台）→ data/visitors.json
// 用法：node scripts/estate/make/make-visitors.mjs <inbound-2025.json> <inbound-2025-by-residence.json> <attraction-shapes.geojson> <domestic-2025.json> <inbound-2025-homestay.json> <inbound-2025-counties.json>
// 一個景點 p 是去過的比例、f 是最喜歡的比例（第一個是全部旅客，後面照 lands，最後一種是有住民宿的）；shires 是各縣市去過的比例；home 是台灣人國內旅遊去過的，每 100 趟有幾趟
import { file, json } from '../files.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
const [all, by, geo, trips, inn, shires] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')))
const { towns } = json('towns.json')
const K = 1113.2
const COS = Math.cos((23.8 * Math.PI) / 180)
const X = (lon) => (lon - 119.3) * K * COS
const Y = (lat) => (25.4 - lat) * K
const r2 = (v) => Math.round(v * 100) / 100 // 跟 make-blocks.mjs 同一個投影，一單位 100 公尺
const n = (s) => s.replaceAll('臺', '台').replaceAll('(', '（').replaceAll(')', '）').replace(/[<>&]/g, '')
const WIDE = new Set(['235', '339', '178', '188', '198', '110', '274']) // 阿里山、太平山、武陵、溪頭、杉林溪、東北角海岸、柴山：範圍是整片山林或海岸，不拿來量房子離多遠
// 問卷寫的是整個地方，沒有位置：標在那一區中間，也不拿來量。東北角海岸問卷列在基隆，範圍其實在新北和宜蘭
const SPOT = { 88: '新北市林口區', 129: '桃園市中壢區', 191: '南投縣埔里鎮', 110: '新北市貢寮區' }
const ELSE = { 110: '新北市、宜蘭縣' }
// 畫得出來的只是其中一塊的（來源的 note 寫了漏什麼），畫面上寫「走到老街 8 分鐘」，不寫成走到整個景點
const PART = {
  65: '老街',
  66: '老街',
  69: '老街',
  71: '老街',
  126: '老街',
  77: '老街或瀑布',
  112: '水邊',
  185: '湖邊',
  270: '河邊',
  272: '潭邊',
  135: '新竹、寶山園區',
  187: '農場園區',
  240: '古堡',
  331: '親水公園',
  78: '陶瓷老街',
  127: '水邊',
  280: '港邊',
  804: '龍泉街'
}
// 只差不到 3 公尺的轉角拿掉（一單位 100 公尺）；整片山林不量距離，放寬到 30 公尺
function thin(l, e = 0.03) {
  if (l.length < 3) return l
  const [a, b] = [l[0], l.at(-1)]
  let m = 0
  let at = 0
  for (let i = 1; i < l.length - 1; i++) {
    const u = b[0] - a[0]
    const v = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((l[i][0] - a[0]) * u + (l[i][1] - a[1]) * v) / (u * u + v * v || 1)))
    const d = Math.hypot(a[0] + t * u - l[i][0], a[1] + t * v - l[i][1])
    if (d > m) {
      m = d
      at = i
    }
  }
  return m <= e ? [a, b] : [...thin(l.slice(0, at + 1), e).slice(0, -1), ...thin(l.slice(at), e)]
}
const flat = (l, e) =>
  thin(
    l.map(([a, b]) => [X(a), Y(b)]),
    e
  )
    .flat()
    .map(r2)
const shape = new Map(geo.features.map((f) => [f.properties.survey_attraction_code, f]))
// 路徑只有 M、l、z：M 是起點，後面每一點都是跟上一點差多少
const rings = (d) =>
  d
    .split('M')
    .slice(1)
    .map((p) => {
      const q = p.match(/-?[\d.]+/g).map(Number)
      const o = [[q[0], q[1]]]
      for (let i = 2; i < q.length; i += 2) o.push([o.at(-1)[0] + q[i], o.at(-1)[1] + q[i + 1]])
      return o
    })
const inTown = (x, y) =>
  towns.findIndex((t) => {
    let c = false
    for (const q of rings(t.d))
      for (let i = 0, j = q.length - 1; i < q.length; j = i++)
        if (q[i][1] > y !== q[j][1] > y && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c
    return c
  })
const lands = [...by.residenceRegions, { ...inn, residenceRegionName: '有住民宿' }]
const of = lands.map((l) => new Map(l.attractions.map((a) => [a.surveyAttractionCode, a]))) // 每一種旅客自己排過順序，用代碼對
for (const a of all.attractions)
  for (const [i, m] of of.entries())
    if (typeof m.get(a.surveyAttractionCode)?.visitedRespondentPct !== 'number')
      throw new Error(`${a.attractionName} 沒有${lands[i].residenceRegionName}旅客去過的比例`)
const at = new Map(towns.map((t, i) => [t.c + t.t, i]))
const list = all.attractions
  .filter((a) => !/其他/.test(a.attractionName))
  .map((a) => {
    const f = shape.get(a.surveyAttractionCode)
    const g = f?.geometry
    const o = {
      n: n(a.attractionName),
      c: n(a.countyName),
      p: [a.visitedRespondentPct, ...of.map((m) => m.get(a.surveyAttractionCode).visitedRespondentPct)],
      f: [a.favoriteRespondentPct, ...of.map((m) => m.get(a.surveyAttractionCode).favoriteRespondentPct)]
    }
    let pos = a.longitude === null ? null : [a.longitude, a.latitude]
    if (g?.type === 'Point') pos = g.coordinates
    else if (g) {
      const rings = g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : g.coordinates
      o.g = rings.map((l) => flat(l, WIDE.has(a.surveyAttractionCode) ? 0.3 : 0.03))
      o.k = g.type === 'MultiPolygon' ? 'area' : 'line'
      const to = f.properties.is_urban_planning_zone ? '計畫用地' : PART[a.surveyAttractionCode]
      if (to) o.to = to
      o.note = n(f.properties.note).replace('線是 gov 用', '線是用')
      if (WIDE.has(a.surveyAttractionCode)) o.wide = 1
      const b = rings
        .flat()
        .reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [999, 999, -999, -999])
      pos = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
    }
    if (pos) {
      o.x = r2(X(pos[0]))
      o.z = r2(Y(pos[1]))
    }
    const mid = at.get(SPOT[a.surveyAttractionCode])
    if (mid !== undefined) {
      ;[o.x, o.z] = towns[mid].x
      o.t = mid
      o.wide = 1
      if (ELSE[a.surveyAttractionCode]) o.at = ELSE[a.surveyAttractionCode]
      return o
    }
    const t = at.get(n(a.countyName) + n(a.townshipName ?? '')) ?? (pos ? inTown(o.x, o.z) : -1)
    if (t >= 0) o.t = t
    return o
  })
  .sort((a, b) => b.p[0] - a.p[0])
// 各縣市：[這種旅客去過的比例, 其他旅客去過的比例, 是不是比其他旅客常去]，順序跟 p 一樣。常去：去過的至少 10 位，差距超過抽樣誤差的三倍
const group = (k) =>
  shires.groups.find((g) =>
    k === undefined ? g.group === 'all' : k === '有住民宿' ? g.group === 'homestay' : g.residenceRegionName && n(g.residenceRegionName) === k
  )
const crowd = [undefined, ...lands.map((l) => n(l.residenceRegionName))].map((k) => {
  const g = group(k)
  if (!g) throw new Error(k + ' 沒有縣市的數字')
  return g
})
const every = crowd[0]
for (const [i, l] of lands.entries())
  if (crowd[i + 1].respondentCount !== l.respondentCount) throw new Error(`${l.residenceRegionName} 兩份的人數不一樣`)
const went = Object.fromEntries(
  every.counties.map((c) => [
    n(c.countyName),
    crowd.map((g, i) => {
      const k = g.counties.find((o) => o.countyCode === c.countyCode).visitedRespondentCount
      const m = g.respondentCount
      const p = k / m
      if (!i) return [r2(p * 100)]
      const M = every.respondentCount - m
      const q = (c.visitedRespondentCount - k) / M
      return [r2(p * 100), r2(q * 100), +(k >= 10 && p - q > 3 * Math.sqrt((p * (1 - p)) / m + (q * (1 - q)) / M))]
    })
  ])
)
// 出處：位置和範圍用到的每一個資料集
const src = [
  ...new Map(
    geo.features
      .filter((f) => f.geometry && all.attractions.some((a) => a.surveyAttractionCode === f.properties.survey_attraction_code))
      .map(({ properties: p }) => [
        p.source_url,
        [p.source_agency, (p.data_date ?? p.updated_at).slice(0, 4), p.source_dataset_name, p.source_url, p.source_license]
      ])
  ).values()
]
writeFileSync(
  file('visitors.json'),
  JSON.stringify({
    year: all.year,
    n: all.respondentCount,
    liked: all.favoriteAnsweredRespondentCount,
    lands: lands.map((l) => [n(l.residenceRegionName), l.respondentCount, l.favoriteAnsweredRespondentCount]),
    shires: went,
    src,
    list,
    trips: trips.tripCount,
    home: trips.attractions
      .filter((a) => a.visitedTripPct >= 0.5)
      .sort((a, b) => b.visitedTripPct - a.visitedTripPct)
      .map((a) => [n(a.attractionName), n(a.countyName), a.visitedTripPct])
  })
)
console.log(
  list.length,
  '個，有位置',
  list.filter((o) => o.x !== undefined).length,
  '，有範圍',
  list.filter((o) => o.g).length,
  '，有位置卻沒有鄉鎮',
  list.filter((o) => o.x !== undefined && o.t === undefined).map((o) => o.n),
  '不列',
  all.attractions
    .filter((a) => /其他/.test(a.attractionName))
    .map((a) => a.attractionName + a.visitedRespondentPct)
    .join('、')
)
