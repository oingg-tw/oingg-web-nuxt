// 兩張試算（安盈收租 /compare、安盈轉租 /payback）怎麼算：附近租多少、自己租和交給業者一年各拿多少、租來再分租多久回本。
// 只有算式，不碰畫面；check/letting.test.mjs 直接載入。稅的規定是政府資料後台 2026-12-31 對過原文的（它的 lease-tax-rules.json），稅率每年可能改，隔半年請它重查；條文的連結在兩頁的說明裡
import type { Kind } from './types.ts'

/* ---------- 附近租多少（build.mjs 的 rents/<縣市>-<鄉鎮>.json） ---------- */
export type Leases = [x: number, z: number, k: Kind, list: [what: number, beds: number, rent: number][]][] // 一個門牌一列，單位 100 公尺；what 是 KINDS 的第幾個
export interface Near {
  rent: number // 中位數
  list: number[] // 每一份的月租，小的在前
  close: boolean // 500 公尺內的；不是的話是整個鄉鎮市區
}
const median = (l: number[]) => (l[(l.length - 1) >> 1]! + l[l.length >> 1]!) / 2
// 不到 10 份的、同一個門牌占三分之一以上的（中位數只是那一棟的價錢），不當行情。先看 500 公尺內，不夠再看整個鄉鎮市區，還是不夠就沒有
export function nearby(doors: Leases, fits: (k: Kind, what: number, beds: number) => boolean, at?: [x: number, z: number]): Near | null {
  for (const close of at ? [true, false] : [false]) {
    const by = doors
      .filter(([x, z]) => !close || Math.hypot(x - at![0], z - at![1]) <= 5)
      .map(([, , k, l]) => l.filter(([what, beds]) => fits(k, what, beds)).map((s) => s[2]))
    const list = by.flat().sort((a, b) => a - b)
    if (list.length >= 10 && Math.max(...by.map((l) => l.length)) * 3 < list.length) return { rent: Math.round(median(list)), list, close }
  }
  return null
}
// 一格填的數字：還沒填的是預設的那一個；清空、不是數字、負的都是 null
export const amount = (typed: string | undefined, of?: number | null) => {
  if (typed === undefined) return of ?? null
  const s = typed.replaceAll(',', '').trim()
  return s !== '' && Number(s) >= 0 ? Number(s) : null
}
// 還不知道對方開多少的時候先放的：附近的八折，取整到百元
export const offered = (rent: number) => Math.round((rent * 0.8) / 100) * 100

/* ---------- 自己租，還是交給業者 ---------- */
export const RATES = [5, 12, 20, 30, 40] // 綜合所得稅的五級稅率
export interface Own {
  rent: number // 自己租，一個月收多少
  offer: number // 業者一個月付多少，空著也付
  empty: number // 自己租，一年空幾個月
  rate: number // 所得稅率，%
  hold: number // 一年的房屋稅加地價稅
  county: string // 房子在哪個縣市
  fix: number // 自己租，一年的修繕
  fix2: number // 交給業者，一年的修繕
}
// 房租的必要費用不列舉，照 43% 減；交給登記的業者包租、租約一年以上的，每月 6,000 元以下免稅，6,000～20,000 元的部分減 53%，超過的照 43%（租賃住宅市場發展及管理條例第 17 條）
const TAXED = 0.57
// 個人的房子交給包租代管業者，縣市可以再減房屋稅、地價稅（同條例第 18 條）。查得到有訂的只有台北市：各減四成，每屋各最多 1 萬元
export const CUTS: Record<string, number> = { 台北市: 0.4 }
// 房屋稅的稅率：不算進名下的戶數，一律 2%，申報的租金達到當地標準的 1.5%。新竹縣的條文只有 2%；台東縣的條文從哪一天起算，查不到
export const flatRate = (county: string) => (county === '新竹縣' ? '2%' : '2%，申報的租金達到當地標準的是 1.5%')
export function landlord({ rent, offer, empty, rate, hold, county, fix, fix2 }: Own) {
  const own = (months: number) => {
    const got = rent * (12 - months)
    const tax = (got * TAXED * rate) / 100
    return { got, tax, hold, fix, left: got - tax - hold - fix }
  }
  const got = offer * 12
  const tax = ((Math.max(0, Math.min(offer, 20000) - 6000) * 0.47 + Math.max(0, offer - 20000) * TAXED) * 12 * rate) / 100
  const less = hold - Math.min(hold * (CUTS[county] ?? 0), 20000) // shortcut: 兩種稅合填一格，上限也合著算；其中一種超過 25,000 元的會少減一點，要準就拆成兩格
  const firm = { got, tax, hold: less, fix: fix2, left: got - tax - less - fix2 }
  const full = own(0)
  // 自己租空幾個月，兩邊剛好一樣多；小於 0 是一個月都沒空，交給業者還是比較多
  return { own: own(empty), firm, even: rent ? (full.left - firm.left) / (full.left - own(1).left) : 0 }
}

/* ---------- 租來再分租 ---------- */
export interface Sublet {
  pay: number // 付給房東的月租
  years: number // 租約幾年
  fit: number // 裝修和家具，元
  rooms: number // 分租幾間
  each: number // 一間收多少
  empty: number // 每間一年空幾個月
  fix: number // 每個月固定要花的
}
export function sublet(v: Sublet) {
  const months = v.years * 12
  // 平均一個月剩多少：收的租金扣掉房租、固定花費，和營業稅。有許可的包租業用收付的差額算，內含 5%（財政部台財稅字第 10700541050 號令）
  const month = (empty: number) => {
    const got = (v.rooms * v.each * (12 - empty)) / 12
    return got - v.pay - v.fix - (Math.max(0, got - v.pay) * 5) / 105
  }
  const at = (empty: number) => {
    const left = month(empty)
    const back = v.fit === 0 && left >= 0 ? 0 : left > 0 ? Math.ceil(v.fit / left - 1e-9) : Infinity
    return { empty, month: left, back: back <= months ? back : null, end: left * months - v.fit } // back：第幾個月回本，租約內收不回來是 null；end：租約到期剩多少
  }
  // 每間一年空幾個月以內，才收得回裝修；一個月都沒空也收不回來的是 null
  let limit: number | null = null
  if (at(0).end >= 0) {
    let [lo, hi] = [0, 12]
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2
      if (at(mid).end >= 0) lo = mid
      else hi = mid
    }
    limit = lo
  }
  return { at, limit, months, saved: (n: number) => month(v.empty) * n - v.fit } // saved：到第幾個月，扣掉裝修剩多少
}

// 座標軸的刻度：四、五條，1、2、5 的倍數
export function ticks(lo: number, hi: number) {
  const raw = (hi - lo) / 4 || 1
  const base = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((n) => n * base).find((n) => n >= raw)!
  const first = Math.ceil(lo / step - 1e-9)
  return Array.from({ length: Math.floor(hi / step + 1e-9) - first + 1 }, (_, i) => (first + i) * step)
}
