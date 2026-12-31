// 都市計畫的使用分區 → data/zoning.json（不在版控裡），只有台北市、新北市、台中市（ways.ts 的 MAPPED）。一塊一列 [種類, 外圈, 洞, 洞…]：種類 1 住宅區、2 商業區、3 工業區，其他的是分區自己的名字；一圈是 [x, y, x, y…]
// 用法：node scripts/estate/make/make-zones.mjs <原始檔資料夾>，再跑 make-poi.mjs（嫌惡設施的工業區）、make-hazards.mjs（看全台的那張圖）。新的一期圖才要重跑，換社區不用
// 資料夾裡有政府資料後台匯出的 urban-zoning-taipei.geojson（2025 年 1 月）、urban-zoning-new-taipei.geojson（2026 年 2 月）、urban-zoning-taichung.geojson（2025 年）
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { file } from '../files.mjs'
import { X, Y, r2, simplify } from './geo.mjs'
const IN = process.argv[2]
// 沒有人住在上面的不留：社區的點差個幾公尺落在路上、公園裡，改看旁邊那一塊
const PASS = /道路|步道|公路|鐵路|鐵塔|園道|廣場|綠地|公園|遊樂場|河|溝|渠|排水|堤|行水|學校|國小|國中|高中|文小|文中|文高|國校/
// 名字有「產業」但不是工廠的：溫泉旅館、文創、拍片、辦公、原住民文化。學校、研究所的名字裡也有「工業」「商業」
const NOT = /文教|研究所|溫泉|文化創意|影視|商務產業|原住民/
const kindOf = (s) => (NOT.test(s) ? s : /住宅|住商|\(住\)/.test(s) ? 1 : /工業|產業|園區事業|加工出口/.test(s) ? 3 : /商業/.test(s) ? 2 : s)
const turn = (l) => l.reduce((s, [x, y], i) => s + x * l[(i + 1) % l.length][1] - y * l[(i + 1) % l.length][0], 0)
const out = []
const seen = {}
for (const f of ['taipei', 'new-taipei', 'taichung'])
  for (const { properties: p, geometry: g } of JSON.parse(readFileSync(join(IN, `urban-zoning-${f}.geojson`), 'utf8')).features) {
    const s = p.zone_name.replaceAll('臺', '台')
    if (PASS.test(s)) continue
    const k = kindOf(s)
    if (typeof k === 'number') (seen[k] ??= new Set()).add(s)
    for (const c of g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]) {
      // 外圈一個方向、洞另一個方向，疊在一起的兩塊才不會互相挖掉
      const rings = c
        .map((r, i) => {
          const l = simplify(
            r.map(([a, b]) => [X(a), Y(b)]),
            0.03
          ).slice(0, -1)
          return turn(l) > 0 === !i ? l : l.reverse()
        })
        .map((l) => (l.length < 3 ? null : l.flat().map(r2)))
      if (rings[0]) out.push([k, ...rings.filter(Boolean)])
    }
  }
writeFileSync(file('zoning.json'), JSON.stringify(out))
for (const k of [1, 2, 3]) console.log(['', '住宅區', '商業區', '工業區'][k], out.filter((z) => z[0] === k).length, '塊：', [...seen[k]].join('、'))
console.log('其他', out.filter((z) => typeof z[0] === 'string').length, '塊')
