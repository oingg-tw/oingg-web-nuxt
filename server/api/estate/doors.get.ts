import { WAYS, quarters, state } from '~/utils/estate/ways'
import type { County, Town, Way } from '~/utils/estate/types'
import data from '~~/shared/data/estate/towns.json'

const { towns, county } = data as unknown as { towns: Town[]; county: County[] }

// 安盈收租首頁的兩張小地圖，顏色跟點進去的那張一樣（還沒篩選時照第一個條件分四階）。座標併成 8 公尺一格的整數，本島和旁邊的小島才畫得下，離島要進去看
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

function door(way: Way, key: string, name: string) {
  const c = WAYS[way].conds[key]!
  const cuts = quarters(towns.map(c.get), c.range[2])
  const steps: string[][] = [[], [], [], []]
  for (const t of main(towns)) {
    const v = c.get(t)
    if (v !== null) steps[cuts.filter((x) => v >= x).length]!.push(outline(t.d))
  }
  return { path: WAYS[way].path, name, what: `${c.short}（${c.unit}）`, cuts, steps: steps.map((list) => list.join('')) }
}

export default defineEventHandler(() => {
  state.way = 'home' // 還沒選條件的樣子
  return { land: all(towns), edge: all(county), doors: [door('buy-any', 'yield', '買來收租'), door('rent-any', 'times', '當二房東')] }
})
