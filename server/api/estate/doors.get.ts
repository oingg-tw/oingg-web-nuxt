import { WAYS, quarters, state } from '~/utils/estate/ways'
import type { County, Town, Way } from '~/utils/estate/types'
import data from '~~/shared/data/estate/towns.json'

const { towns, county } = data as unknown as { towns: Town[]; county: County[] }

// 安盈收租、安盈轉租首頁的兩張小地圖，顏色跟地圖上那一個條件一樣（還沒篩選時照第一個條件分四階）。座標併成 8 公尺一格的整數，本島和旁邊的小島才畫得下，離島要進去看
const GRID = 8
const main = <T extends { c: string }>(list: T[]) => list.filter((t) => !/澎湖|金門|連江/.test(t.c))
function outline(d: string) {
  const rings: [number, number][][] = []
  let x = 0
  let y = 0
  for (const [, c, a, b] of d.matchAll(/([Ml]?)(-?[\d.]+),(-?[\d.]+)/g)) {
    if (c === 'M') {
      x = +a!
      y = +b!
      rings.push([])
    } else {
      x += +a!
      y += +b!
    }
    const p: [number, number] = [Math.round(x / GRID), Math.round(y / GRID)]
    const ring = rings.at(-1)!
    const last = ring.at(-1)
    if (last?.[0] !== p[0] || last[1] !== p[1]) ring.push(p)
  }
  return rings
    .filter((r) => r.length > 3)
    .map((r) => `M${r.map(([a, b], i) => (i ? `${a - r[i - 1]![0]},${b - r[i - 1]![1]}` : `${a},${b}`)).join('l')}z`)
    .join('')
}
const all = (list: { c: string; d: string }[]) =>
  main(list)
    .map((t) => outline(t.d))
    .join('')

function door(name: string, path: string, way: Way, key: string) {
  const c = WAYS[way].conds[key]!
  const cuts = quarters(towns.map(c.get), c.range[2])
  const steps: string[][] = [[], [], [], []]
  for (const t of main(towns)) {
    const v = c.get(t)
    if (v !== null) steps[cuts.filter((x) => v >= x).length]!.push(outline(t.d))
  }
  const yuan = c.unit === '元' // 五位數的寫成幾萬元，圖例才排得下
  return {
    path,
    name,
    what: `${key === 'room' ? c.name() : (c.short ?? c.name())}（${yuan ? '萬元' : c.unit}）`,
    cuts: yuan ? cuts.map((v) => v / 1e4) : cuts,
    steps: steps.map((list) => list.join(''))
  }
}
const DOORS = {
  estate: () => [door('我有房子要出租', '/estate/compare', 'buy-month', 'rent'), door('我想買來收租', '/estate/buy', 'buy-any', 'yield')],
  lease: () => [door('手上有一間在談', '/lease/payback', 'rent-month', 'room'), door('還在找哪一區', '/lease/rent', 'rent-any', 'times')]
}

export default defineEventHandler((event) => {
  state.way = 'home' // 還沒選條件的樣子
  return { land: all(towns), edge: all(county), doors: DOORS[getQuery(event).site === 'lease' ? 'lease' : 'estate']() }
})
