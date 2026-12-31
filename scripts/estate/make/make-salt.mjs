// 台北市列管的海砂屋（188 案）：畫圖的點寫進 risk/ 的 salt、每區幾案寫進 blocks/ 的 salt，每個社區寫 salt：[離最近一案幾公尺, 1 要拆除重建 0 可以補強, 名冊上的門牌, 1 是門牌就在名冊上]
// 用法：node scripts/estate/make/make-salt.mjs <taipei-high-chloride-YYYY-MM-DD.csv>。make-risk.mjs 重跑過就要再跑這一支；換名冊時 EstateSources.vue 的案數和日期要跟著改
// 只有台北市，沒列的不代表不是。一案好幾個門牌寫在同一格，坐標只有第一個門牌的，所以先用門牌對，對不到才看離多遠
import { file, json } from '../files.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const K = 1113.2
const COS = Math.cos((23.8 * Math.PI) / 180)
const P = (lon, lat) => [(lon - 119.3) * K * COS, (25.4 - lat) * K] // 跟 make-blocks.mjs 同一個投影，一單位 100 公尺
const cells = (l) => [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replaceAll('""', '"') ?? m[2])
// 「江南街71巷95號至101號(單號)、93弄1至23號(單號)、陽光街204至218號(雙號)」→ 每一個門牌。省略的路、巷沿用前一段；沒寫單雙號的範圍，只算跟頭尾同一邊的
export function doors(text) {
  const out = new Set()
  let road = ''
  let lane = ''
  let alley = ''
  const s = text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
    .replace(/臺/g, '台')
    .replace(/\s/g, '')
    .replace(/([路街段])[:：]/g, '$1')
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/\((?!單號|雙號|單|雙)[^)]*\)/g, '')
  for (const part of s.split(/[、,，；;。:：]|及|與/)) {
    const m = part.match(
      /^([^\d()]*?(?:路|街|大道)(?:[一二三四五六七八九十]段)?)?(?:(\d+)巷)?(?:(\d+)弄)?(\d+)(之\d+)?(?:號(之\d+)|號)?(?:(?:至|~|～|-|－)(?:\d+巷)?(?:\d+弄)?(\d+)號?)?(?:\((單|雙)號?\))?(樓)?/
    )
    if (!m || m[9]) continue // 樓層不是門牌
    if (m[1]) {
      road = m[1]
      lane = alley = ''
    }
    if (m[2]) {
      lane = m[2]
      alley = ''
    }
    if (m[3]) alley = m[3]
    if (!road) continue
    const at = road + (lane && lane + '巷') + (alley && alley + '弄')
    const [a, b] = [+m[4], +(m[7] ?? m[4])]
    const tail = m[5] ?? m[6] ?? ''
    if (b < a || b - a > 200) {
      out.add(at + a + tail + '號')
      continue
    }
    for (let i = a; i <= b; i++)
      if (i === a || i === b || (m[8] ? i % 2 === +(m[8] === '單') : a % 2 === b % 2 && i % 2 === a % 2))
        out.add(at + i + (i === a ? tail : '') + '號')
  }
  return out
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [head, ...rows] = readFileSync(process.argv[2], 'utf8')
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .map(cells)
  const save = (f, o) => writeFileSync(file(f), JSON.stringify(o))
  const list = rows.map((r) => {
    if (r.length !== head.length) throw new Error('欄數不對：' + r)
    const o = Object.fromEntries(head.map((k, i) => [k, r[i]]))
    const a = o.門牌.replace(/^..區/, '')
    if (!/^(須拆除重建|可加勁補強)$/.test(o.列管結果)) throw new Error('沒看過的結果：' + o.列管結果)
    return {
      t: o.鄉鎮市區,
      at: o.經度 && P(+o.經度, +o.緯度),
      pull: +(o.列管結果 === '須拆除重建'),
      a,
      doors: doors(a),
      y: 1911 + parseInt(o.使用執照, 10)
    }
  })
  const dots = list.filter((s) => s.at)
  const index = json('blocks/index.json').towns
  const count = { 案: list.length, 有位置: dots.length, 門牌在名冊上: 0, 一百公尺內: 0, 年份對不上: 0 }
  for (const [i, t] of json('towns.json').towns.entries())
    if (t.c === '台北市') {
      const f = index[i][0].replace('/', '-') + '.json'
      const d = json('blocks/' + f)
      const h = json('risk/' + f)
      const here = list.filter((s) => s.t === t.t)
      const [x1, y1, x2, y2] = d.box
      const more = Math.max(x2 - x1, y2 - y1) * 0.8
      for (const g of d.list) {
        delete g.salt
        const far = (s) => Math.hypot(s.at[0] - g.x, s.at[1] - g.z)
        const all = here.filter((s) => s.doors.has(g.a.replace(/臺/g, '台')) && (!s.at || far(s) < 6))
        const on = all.find((s) => !g.y || !s.y || Math.abs(+g.y.slice(0, 4) - s.y) <= 4)
        if (all.length && !on) count.年份對不上++ // 同一個門牌、完工年份差很多的，是拆掉以後蓋的新房子
        const best = on ?? dots.reduce((a, s) => (far(s) <= 1 && (!a || far(s) < far(a)) ? s : a), null)
        if (!best) continue
        g.salt = [best.at ? Math.round(far(best) * 10) * 10 : 0, best.pull, best.a, +!!on]
        count[on ? '門牌在名冊上' : '一百公尺內']++
      }
      d.salt = here.length
      d.risk = [...d.risk.filter((k) => k !== 'salt'), 'salt']
      h.salt = dots
        .filter(({ at: [x, y] }) => x > x1 - more && x < x2 + more && y > y1 - more && y < y2 + more)
        .map(({ at: [x, y] }) => [Math.round((x - h.at[0]) * 100), Math.round((y - h.at[1]) * 100)])
      save('blocks/' + f, d)
      save('risk/' + f, h)
    }
  console.log(
    count,
    '讀不出門牌的',
    list.filter((s) => !s.doors.size).map((s) => s.a)
  )
}
