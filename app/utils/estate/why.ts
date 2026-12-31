// 一個鄉鎮市區的數字怎麼寫，沒有數字的時候為什麼沒有
import type { Town } from './types.ts'
import { conds } from './homes.ts'
import { areas, picky, towny, used } from './store.ts'
import { FEW, ROOMS, TYPES, WAYS, floor, int, layer, leased, rent, renting, sole, state, sublet, wanted } from './ways.ts'

export const PRICED = '筆樓上的成交算得出單價'
export const span = (y?: number) => (y === 3 ? '近三年' : '一年')
export const leases = (n: number, y?: number) => `${y === 3 ? '近三年' : '近一年'} ${int(n)} 份租約`
// 一筆都沒有、太少，或集中在同一棟
export const lack = (n: number, what: string, over = '一年') =>
  n < 0
    ? `很多是同一棟的${what === PRICED ? '成交' : what.slice(1)}，不列`
    : n
      ? `${over}只有 ${n} ${what}，太少不列`
      : `${over === '一年' ? '這一年' : over}沒有${what.slice(1)}`
const beds = (n: number, y?: number) => lack(n, '份租約', span(y))
const stay = (t: Town) => (t.b[0] ? `登記的民宿只有 ${t.b[0]} 家，不到 ${FEW} 家不列` : '沒有登記的民宿')
const any = (what: string) =>
  `${wanted()
    .map((k) => TYPES[k])
    .join('、')}的${what}，或很多在同一棟`
export const flat = (t: Town) => {
  const a = leased(t)
  return `${TYPES[a]}${t[a][0]! >= FEW ? `樓上的租約不到 ${FEW} 份，算不出每坪` : lack(t[a][0]!, a === 'h' ? '筆成交' : PRICED)}`
}
export const unlet = (t: Town) => {
  const a = leased(t)
  return sole() || t[a][3]! >= FEW ? `${TYPES[a]}${beds(t[a][3]!, t[a][6])}` : any(`租約都不到 ${FEW} 份`)
}
export const unpaid = (t: Town) => {
  const q = t.q[sublet(t)][state.sub.n - 2]!
  return sole() ? `${layer(t)}${beds(q[0]!, q[2])}` : any(` ${state.sub.n} 房租約都不到 ${FEW} 份`)
}
const part = (t: Town) => `${ROOMS[state.sub.as]}${beds(t[state.sub.as][0]!, t[state.sub.as][2])}`
// 一個條件一句
const WHY: Record<string, (t: Town) => string> = {
  years: (t) => {
    const k = sole()
    return k ? `${TYPES[k]}${lack(t[k][0]!, k === 'h' ? '筆成交' : PRICED)}` : any(`成交都不到 ${FEW} 筆`)
  },
  rev: stay,
  inns: stay,
  nights: stay,
  adr: stay,
  pay: unlet,
  rent: unlet,
  lease: (t) => (rent(t) ? `${TYPES[leased(t)]}一年不到 ${FEW} 份租約` : unlet(t)),
  yield: (t) => (rent(t) ? flat(t) : unlet(t)),
  floor: unpaid,
  room: part,
  times: (t) => (floor(t) ? part(t) : unpaid(t))
}
// 還沒篩的時候看哪個數字：上色、寫在地名底下
export const lead = () => WAYS[state.way === 'blocks' ? state.from : state.way].sets?.[0]![0] ?? Object.keys(conds()).find((k) => towny(k) && WHY[k])!
export function why(t: Town) {
  if (t.none === 'reg') return `${t.t}還沒有登記的民宿`
  if (picky() && t.cnt === null) {
    const n = renting() ? t.s[5] : t.s[2]
    const what = renting() ? '租約' : '成交'
    return !n
      ? renting()
        ? '近一年沒有寫了門牌的租約'
        : '近三年的成交太少'
      : state.block.lone && !renting()
        ? '成交沒有門牌位置，算不出離別棟多遠'
        : used('spot')
          ? '算得出車位價錢的地方太少'
          : used('lot') && t.s[1]
            ? `${t.c}沒有公布停車場在哪裡`
            : `${what}沒有門牌位置，算不出走路幾分鐘`
  }
  const c = conds()
  const keys = areas()
  const k = (keys.length ? keys : [lead()]).find((k) => c[k]!.get(t) === null)
  return WHY[k!]?.(t) ?? '資料不夠'
}
