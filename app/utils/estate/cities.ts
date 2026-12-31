// 一區一區的檔：讀進來、整理成畫得出來的樣子、看得到的幾區合成一張圖；下載整個城市的，存在瀏覽器裡
import { nextTick } from 'vue'
import { count, refocus, sift, update } from './found.ts'
import { join, look, prepare, setRings } from './map/draw.js'
import { closeUp, hold, lies, overview, renew, stray, view } from './map/map.js'
import { $, abroad, focus, fresh, get, inns, inside, isle, load, mapped, sel, ui } from './store.ts'
import type { City, Job, Place, Scene, Town } from './types.ts'
import { from, islands, renting, state } from './ways.ts'
import { leasing } from './homes.ts'

export const RENTAL: City = { c: null, box: [-1e6, -1e6, 1e6, 1e6], parts: [] } // 二房東的租金地圖不分區：看得到哪幾區就讀哪幾區
const SHELF = 'estate-cities'
export const area = (t: Town) => t.s[0].split('/')[0]!
export const code = (c: string) => area(ui.towns.find((t) => t.c === c)!)
export const file1 = (slug: string) => slug.replace('/', '-')
const filed = (t: Town) => `/blocks/${file1(t.s[0])}.json`
const mates = (c: string) => ui.towns.filter((t) => t.c === c && mapped(t))
export const mb = (kb: number) => (kb / 1000).toFixed(1)
export const heft = (c: string) => mates(c).reduce((n, t) => n + t.s[4], 0)

/* ---------- 讀一區 ---------- */
// 有存就用，沒有就跟網站拿
let shelf: Promise<Cache | null>
export const openShelf = () => {
  shelf = (async () => caches.open(SHELF))().catch(() => null) // 不給存的瀏覽器就沒有這個按鈕
  return shelf
    .then(async (box) => {
      for (const { url } of (await box?.keys()) ?? []) {
        const { pathname: p, search } = new URL(url)
        if (p.startsWith('/city/')) ui.have.set(p.slice(6), search.slice(1))
      }
      ui.storable = !!box
    })
    .catch(() => {})
}
const leaseOf = (slug: string) => get(`/lease/${file1(slug)}.json`)
export const file = async (t: Town, lets = renting()) => {
  if (lets) return leaseOf(t.s[0])
  const v = ui.have.get(area(t))
  const r = v && (await (await shelf)?.match(`${filed(t)}?${v}`))
  return r ? r.json() : get(filed(t))
}
// 直接打開某一區的網址：總表還沒到，先照網址讀
export const fileAt = (slug: string, stocked: Promise<unknown>): Promise<any> => {
  const got = renting() ? leaseOf(slug) : stocked.then(() => (ui.have.has(slug.split('/')[0]!) ? null : get(`/blocks/${file1(slug)}.json`)))
  got.catch(() => {})
  return got
}
let centers: Promise<unknown> | null = null
export const ringed = () =>
  (centers ??= get('/rings.json')
    .then(setRings)
    .catch((e) => {
      centers = null
      throw e
    })) // 合成圈的中心
// 還在放大就先把對著的那一區讀好，夠近了馬上換，不等手停下來
let ahead: { t: Town; way: string; got: Promise<any> } | null = null
export const prefetch = (t: Town) => {
  if (ui.have.has(area(t)) || (ahead?.t === t && ahead.way === from())) return
  ahead = { t, way: from(), got: file(t) }
  ahead.got.catch(() => {})
  ringed().catch(() => {})
}
export const prefetched = (t: Town) => {
  const a = ahead
  ahead = null
  return a?.t === t && a.way === from() ? a.got.catch(() => file(t)) : null
}

// 整理成可以畫、可以篩的樣子；有在看日租的，登記的民宿也是一層
export function unpack(d: any, t: Town, day = inns()): Place {
  if (day) {
    const l = ui.dots[d.i]!
    const [f, x, y, u, v] = islands(t)
    const p: unknown[] = (d.poi.inn = [])
    for (let i = 0; i < l.length; i += 2) p.push(['登記的民宿', (l[i]! - u) / f + x, (l[i + 1]! - v) / f + y])
    if (!p.length) delete d.poi.inn
  }
  if (!isle(t))
    d.names = d.names.map(([n, big, l]: [string, number, [number, number][]]) => [
      n,
      big,
      l.filter(([x, y]) => {
        const o = lies(x, y)
        return !o || o === t || !mapped(o)
      })
    ]) // 檔裡多收了邊上一公里：隔壁區的地方由隔壁自己寫路名
  return Object.assign(prepare(d), { town: t })
}
// 照區的順序排，不照讀進來的先後：同一個地方，路名、圈圈才會每次都一樣
export const compose = (l: Place[]) => {
  const place = ui.place!
  const scene = join([place, ...l].sort((a, b) => a.i - b.i)) as unknown as Scene
  scene.step = place.step ?? scene.step
  ui.sides = l
  ui.scene = scene
}
export const relook = () => {
  for (const p of [ui.place!, ...ui.sides])
    if (p.saw !== state.block.land) {
      look(p, ui.visitors!)
      p.lands = ui.visitors!.lands
      p.saw = state.block.land
    }
  compose(ui.sides)
} // 算過的、旅客沒換的不用再算

/* ---------- 外國客去過的景點 ---------- */
// 打開那一層，或走進一區才讀。安盈收租、安盈轉租每一頁都有。come：從名單那一頁點過來的，是在看哪一種旅客
let asking = false
let come: string | null = null
export const comeFrom = (who: string | null) => {
  come = who
}
export function wantSeen() {
  if (ui.visitors || asking || ui.missed) return // 沒讀到的要再按一次才再讀
  asking = true
  get('/visitors.json')
    .then(
      (v) => {
        ui.visitors = v
        if (come !== null) state.block.land = v.lands.findIndex(([n]: [string]) => n === come) + 1
        if (inside()) relook()
        if (inside() || !ui.arriving) come = null
      },
      () => {
        ui.missed = true
      }
    )
    .then(() => {
      asking = false
      update()
    })
}
export const seenHere = () => {
  if (!abroad()) return
  ui.missed = false
  if (ui.visitors) {
    relook()
    come = null
  } else wantSeen()
}
export const guest = (i: number | string) => {
  state.block.land = +i
  if (inside()) relook()
  update()
}

/* ---------- 下載整個城市 ---------- */
// 一區一個檔存進瀏覽器的 Cache。沒下載完的再按一次，接著下載還沒有的；有新的一期要按了才換，換好之前舊的照用
let kept: City | null = null // 讀過的那個城市，退回選區再進來不用重讀
export async function whole(c: string, had: Place[] = [], day = inns()) {
  const v = ui.have.get(code(c))
  if (kept?.c === c && kept.v === v && kept.day === day) return kept
  const parts: Place[] = []
  for (const t of mates(c)) parts.push(had.find((p) => p.town === t) ?? unpack(await file(t, false), t, day))
  const box = [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...parts.filter((p) => p.list.length).map((p) => p.box[i]!))) as City['box'] // 沒有社區的離島不算，不然本島只剩一點點
  return (kept = { c, v, day, parts, box })
}
// 收拾：過期的、欄位跟現在不一樣的，和 gone 那個縣市的，都丟掉
export async function sweep(gone?: string) {
  const now = new Map(ui.county.filter((c) => c.v).map((c) => [code(c.c), c.v]))
  const form = (v?: string) => v?.split('.')[0]
  for (const [a, v] of ui.have) if (form(v) !== form(now.get(a))) ui.have.delete(a)
  const whose = new Map(
    ui.towns.flatMap(
      (t) =>
        [
          [filed(t), area(t)],
          [`/city/${area(t)}`, area(t)]
        ] as [string, string][]
    )
  )
  const box = await shelf
  for (const r of (await box?.keys()) ?? []) {
    const { pathname: p, search } = new URL(r.url)
    const a = whose.get(p)!
    const v = search.slice(1)
    if (a === gone || (v !== ui.have.get(a) && (v !== now.get(a) || p.startsWith('/city/')))) await box!.delete(r)
  }
}
const holding = () => !!$('.fetch')?.contains(document.activeElement)
export async function take(c: string) {
  const a = code(c)
  const v = ui.county.find((x) => x.c === c)!.v!
  const old = ui.have.get(a)
  const box = (await shelf)!
  const left = mates(c)
  const was = view
  const stop = new AbortController()
  const job: Job = { kb: 0, stop }
  ui.jobs.set(a, job)
  fresh()
  focus('.fetch .x')
  try {
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let t; !stop.signal.aborted && (t = left.shift());) {
          const key = `${filed(t)}?${v}`
          if (!(await box.match(key))) await box.put(key, await load(filed(t), { signal: stop.signal, cache: 'no-cache' }))
          job.kb += t.s[4]
          fresh()
        }
      })
    )
    if (stop.signal.aborted) throw null
    await box.put(`/city/${a}?${v}`, new Response(''))
    ui.have.set(a, v)
    ui.jobs.delete(a)
    sweep().catch(() => {})
  } catch (e) {
    // 自己按停的不用說
    if (ui.jobs.get(a) !== job) return
    const name = (e as Error | null)?.name
    stop.abort()
    job.stop = null
    job.why = !e || name === 'AbortError' ? '' : name === 'QuotaExceededError' ? '這台裝置的空間不夠' : '沒有下載完'
    const had = holding()
    fresh()
    if (had) focus('.fetch .take')
    if (job.why) ui.status = `${c}${job.why}，可以再按一次接著下載`
    return
  }
  ui.status = `${c}下載好了`
  const had = holding()
  await adopt(c, old, was)
  fresh()
  await nextTick()
  if (had && !$('.fetch')) focus(ui.phone ? '.go' : '.head h2')
}
// 下載好的時候還在那個城市：換成整個城市；沒有動過地圖的，拉遠到看得到全部
const still = (c: string) => inside() && !leasing() && ui.place!.town.c === c
async function adopt(c: string, old: string | undefined, was: unknown) {
  if (!still(c)) return
  const w = await whole(c, old ? [] : [ui.place!, ...ui.sides]).catch(() => null)
  await new Promise((r) => setTimeout(r)) // 讓畫面喘一口氣再換
  if (!w || !still(c)) return
  if (old) state.sel = ''
  ui.city = w
  ui.place = w.parts.find((p) => p.town === ui.place!.town)!
  compose(w.parts.filter((p) => p !== ui.place))
  if (ui.visitors && abroad()) relook()
  const wide = !state.sel && (!stray() || view === was)
  renew()
  refocus()
  if (wide) hold(true)
  update()
  await nextTick()
  if (wide) {
    hold(false)
    overview()
  }
}
export async function drop(c: string) {
  const a = code(c)
  ui.jobs.get(a)?.stop?.abort()
  ui.jobs.delete(a)
  ui.have.delete(a)
  if (kept?.c === c) kept = null
  fresh()
  focus('.panel h2')
  await sweep(a).catch(() => {})
  if (ui.city?.c !== c) return fresh()
  ui.city = null
  closeUp()
  renew()
  compose([])
  if (!sel()) state.sel = ''
  update()
}
// 畫面上看得到的變了：清單重算
export const recount = () => {
  if (ui.city && sift()) count()
}
