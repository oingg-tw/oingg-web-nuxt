import { int } from '~/utils/estate/ways'
import type { Town, Visitors, Visits } from '~/utils/estate/types'
import data from '~~/shared/data/estate/towns.json'
import places from '~~/shared/data/estate/places.json'
import survey from '~~/shared/data/estate/visitors.json'

type Survey = Omit<Visitors, 'list'> & {
  list: (Visitors['list'][number] & { c: string; at?: string; f: (number | null)[]; note?: string })[]
  home: [name: string, county: string, share: number][]
  trips: number
  liked: number
  src: [who: string, year: string, name: string, url: string, license: string][]
}
const { towns } = data as unknown as { towns: Town[] }
const v = survey as unknown as Survey
const OPEN: Record<string, boolean> = { gov_open_data_v1: true, odbl_1_0: false }

// 觀光客去的地方（/rent/attractions）。畫不出來的資料就停：縣市、最少人回答的旅客、授權變了，EstateAttractionsPage 的說明要跟著改
function visits(): Visits {
  const last = v.lands.length
  const least = v.lands.reduce((a, b) => (b[2] < a[2] ? b : a))
  const counties = [...new Set(towns.map((t) => t.c))].filter((c) => v.home.some((o) => o[1] === c))
  if (v.home.some((o) => !counties.includes(o[1])) || least[0] !== '印度')
    throw new Error('景點的縣市或最少人回答的旅客變了，EstateAttractionsPage.vue 要跟著改')
  const sources = v.src.map(([who, year, name, url, license]) => {
    if (!(license in OPEN)) throw new Error(`沒看過的授權：${license}`)
    return { who, year, name, url, open: OPEN[license]! }
  })
  const kinds = v.lands.map(([name, n, liked], i) => ({ i: i + 1, name, n, liked }))
  const spots = v.list
    .map((o) => ({ ...o, p: o.p.map(Math.round), f: o.f.map((n) => (n === null ? null : +n.toFixed(1))) }))
    .filter((o) => Math.max(...o.p) >= 1)
  return {
    n: v.n,
    asked: v.trips,
    few: least[2],
    counties,
    sources,
    trips: v.home,
    taipei: int(towns.filter((t) => t.c === '台北市').reduce((n, t) => n + t.b[0]!, 0)),
    drawn: v.list.filter((o) => o.g).map((o) => `${o.n}：${o.note}`),
    kinds: [{ i: 0, name: '', n: v.n, liked: v.liked }, kinds[last - 1]!, ...kinds.slice(0, -1)], // 有住民宿的排第二個
    shires: (Object.entries(v.shires) as unknown as Visits['shires']).sort((a, b) => b[1][0]![0] - a[1][0]![0]),
    // at：地圖上有位置、量得到離多遠的才有
    spots: spots.map((o) => {
      const t = o.t === undefined ? undefined : towns[o.t]
      const slug = places[o.t ?? -1]?.[0] as string
      return {
        name: o.n,
        p: o.p,
        f: o.f,
        at: t && o.x !== undefined && !o.wide ? slug : '',
        where: `${o.at ?? o.c + (t?.t ?? '')}${t && !o.at ? `・民宿 ${int(t.b[0]!)} 家` : ''}${o.x === undefined ? '・地圖上沒有' : ''}`
      }
    })
  }
}

export default defineEventHandler(visits)
