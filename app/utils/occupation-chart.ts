import type { OccupationEntry } from '#shared/types/occupation'

// 職業頁的兩張圖怎麼排（樓層、薪水×加薪），以及搜尋與答句用的算法。只算位置，不碰畫面；scripts/check-occupations.mjs 直接載入

// 一層一種薪水，由高到低（元）
export const PAY_FLOORS = [
  { from: 2e6, to: Infinity, label: '200 萬元以上' },
  { from: 1.5e6, to: 2e6, label: '150～200 萬元' },
  { from: 1e6, to: 1.5e6, label: '100～150 萬元' },
  { from: 8e5, to: 1e6, label: '80～100 萬元' },
  { from: 6e5, to: 8e5, label: '60～80 萬元' },
  { from: 5e5, to: 6e5, label: '50～60 萬元' },
  { from: 0, to: 5e5, label: '不到 50 萬元' }
]

export const flatName = (name: string) => name.replace('|', '')
export const payText = (yuan: number) => (yuan / 1e4).toFixed(1)
export const changeText = (pct: number) => `${pct > 0 ? '+' : ''}${minusSign(pct.toFixed(1))}%`
export const changeWords = (pct: number) => `${pct < 0 ? '少' : '加'}了 ${Math.abs(pct).toFixed(1)}%`
export const peopleText = (people: number) => (people >= 1e4 ? `${Number((people / 1e4).toFixed(people >= 1e5 ? 0 : 1))} 萬人` : `${groupThousands(String(people))} 人`)

const total = (rows: OccupationEntry[], value: (row: OccupationEntry) => number) => rows.reduce((sum, row) => sum + value(row), 0)
// 照人數加權的平均
export function average(rows: OccupationEntry[], value: (row: OccupationEntry) => number | null): number {
  const known = rows.filter(row => value(row) !== null)
  return total(known, row => value(row)! * row.people) / total(known, row => row.people)
}
// 100 個人裡有幾個做的工作薪水比這個低
export const shareBelow = (rows: OccupationEntry[], me: OccupationEntry) => Math.round(total(rows.filter(row => row.pay < me.pay), row => row.people) / total(rows, row => row.people) * 100)

export interface PayFloor { label: string; rows: OccupationEntry[]; share: number; width: number }
export function payFloors(rows: OccupationEntry[]): PayFloor[] {
  const all = total(rows, row => row.people)
  const floors = PAY_FLOORS.map(({ from, to, label }) => {
    const inside = rows.filter(row => row.pay >= from && row.pay < to).sort((a, b) => b.people - a.people)
    return { label, rows: inside, people: total(inside, row => row.people) }
  })
  const most = Math.max(...floors.map(floor => floor.people))
  return floors.map(({ label, rows: inside, people }) => ({ label, rows: inside, share: Math.round(people / all * 100), width: people / most }))
}

// 薪水跟我最接近的幾種（上下各 count 種），我在裡面。人數少的不拿來比，我自己一定在
export const MIN_COMPARED_PEOPLE = 1000
export function neighbours(rows: OccupationEntry[], me: OccupationEntry, count = 4) {
  const line = rows.filter(row => row.people >= MIN_COMPARED_PEOPLE || row === me)
  const start = Math.max(0, Math.min(line.indexOf(me) - count, line.length - count * 2 - 1))
  const end = start + count * 2 + 1
  return { rows: line.slice(start, end), top: start === 0, bottom: end >= line.length }
}

// 每一格的面積照人數，盡量接近正方形（squarified treemap）
export interface Room { row: OccupationEntry; x: number; y: number; w: number; h: number }
export function rooms(rows: OccupationEntry[], width: number, height: number): Room[] {
  const out: Room[] = []
  let left = [...rows], sum = total(left, row => row.people), x = 0, y = 0, w = width, h = height
  while (left.length) {
    const upright = w >= h, side = upright ? h : w
    let taken = 0, people = 0, best = Infinity
    for (const row of left) {
      const next = people + row.people
      const thick = next / sum * (w * h) / side
      const worst = Math.max(...left.slice(0, taken + 1).map(({ people: own }) => { const long = own / next * side; return Math.max(long / thick, thick / long) }))
      if (worst > best) break
      best = worst
      people = next
      taken++
    }
    const thick = people / sum * (w * h) / side
    let at = upright ? y : x
    for (const row of left.slice(0, taken)) {
      const long = row.people / people * side
      out.push(upright ? { row, x, y: at, w: thick, h: long } : { row, x: at, y, w: long, h: thick })
      at += long
    }
    if (upright) { x += thick; w -= thick } else { y += thick; h -= thick }
    sum -= people
    left = left.slice(taken)
  }
  return out
}

// 中文一個字一個字寬，英文、數字約 0.56
export const textWidth = (text: string, px: number) => [...text].reduce((width, char) => width + (char.charCodeAt(0) > 255 ? px : px * 0.56), 0)
// 名稱放進一格：一行放得下寫一行，不行就從「|」折成兩行，再不行就不寫
export function fitName(name: string, w: number, h: number, px: number): string[] | null {
  if (h >= px * 1.3 && textWidth(flatName(name), px) <= w - 4) return [flatName(name)]
  const lines = name.split('|')
  return lines.length > 1 && h >= px * 2.5 && Math.max(...lines.map(line => textWidth(line, px))) <= w - 4 ? lines : null
}

// 薪水 × 加薪：薪水用對數（幾十萬到幾百萬），超出範圍的畫在邊上
const PAY_RANGE = [3.8e5, 3e6] as const, CHANGE_RANGE = [-6, 34] as const
const clamp = (value: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, value))
export interface Dot { row: OccupationEntry; x: number; y: number; r: number; lines: string[] | null; label: { x: number; y: number } | null }
export function payChangeChart(rows: OccupationEntry[], me: OccupationEntry | null, width: number, height: number, px: number, narrow: boolean) {
  const left = px * 2.4, right = width - 6, top = px * 1.6, bottom = height - px * 2.1
  const x = (pay: number) => left + Math.log(clamp(pay, PAY_RANGE) / PAY_RANGE[0]) / Math.log(PAY_RANGE[1] / PAY_RANGE[0]) * (right - left)
  const y = (change: number) => bottom - (clamp(change, CHANGE_RANGE) - CHANGE_RANGE[0]) / (CHANGE_RANGE[1] - CHANGE_RANGE[0]) * (bottom - top)
  // 全部兩百種擠在一起看不清楚：留人多的和特別高、特別多的，手機再少一點
  const [people, pay, change] = narrow ? [5e4, 1.2e6, 12] : [2e4, 1e6, 10]
  const shown = rows.filter(row => row.change !== null && (row === me || (row.people >= MIN_COMPARED_PEOPLE && (row.people >= people || row.pay >= pay || Math.abs(row.change) >= change))))
  const dots: Dot[] = shown.sort((a, b) => b.people - a.people).map(row => ({ row, x: x(row.pay), y: y(row.change!), r: Math.max(row === me ? 10 : 3, (narrow ? 0.024 : 0.034) * Math.sqrt(row.people)), lines: null, label: null }))
  const covered = (dot: Dot, w: number, h: number, hit: (other: Dot) => boolean) => dots.some(other => other !== dot && hit(other) && (clamp(other.x, [dot.x - w, dot.x + w]) - other.x) ** 2 + (clamp(other.y, [dot.y - h, dot.y + h]) - other.y) ** 2 < other.r ** 2)
  for (const dot of dots) {
    const lines = dot.row === me ? null : fitName(dot.row.name, dot.r * 1.75, dot.r * 1.75, px)
    if (lines && !covered(dot, Math.max(...lines.map(line => textWidth(line, px))) / 2, lines.length * px * 0.6, other => other.r <= dot.r)) dot.lines = lines
  }
  // 圓裡放不下的，找圓旁邊一個不壓到別的圓、別的字的位置；大的先挑
  const taken: { x: number; y: number; w: number }[] = [{ x: right - px * 9, y: top, w: px * 9 }]
  for (const dot of dots) {
    if (dot.lines || dot.row === me) continue
    const w = textWidth(flatName(dot.row.name), px), h = px * 1.15, near = dot.r * 0.7
    const spots = [[dot.r + 4, -h / 2], [-dot.r - 4 - w, -h / 2], [-w / 2, -dot.r - h - 2], [-w / 2, dot.r + 2], [near + 2, -near - h], [near + 2, near], [-near - 2 - w, -near - h], [-near - 2 - w, near]].map(([dx, dy]) => [dot.x + dx!, dot.y + dy!] as const)
    const spot = spots.find(([sx, sy]) => sx >= left && sx + w <= width && sy >= top - px && sy + h <= bottom
      && !taken.some(other => sx < other.x + other.w + 3 && sx + w + 3 > other.x && sy < other.y + h && sy + h > other.y)
      && !dots.some(other => other !== dot && (clamp(other.x, [sx, sx + w]) - other.x) ** 2 + (clamp(other.y, [sy + 2, sy + h - 2]) - other.y) ** 2 < other.r ** 2))
    if (!spot) continue
    taken.push({ x: spot[0], y: spot[1], w })
    dot.label = { x: spot[0], y: spot[1] + px * 0.95 }
  }
  return {
    dots, left, right, top, bottom,
    meanX: x(average(rows, row => row.pay)),
    meanY: y(average(rows, row => row.change)),
    payTicks: [40, 50, 60, 80, 100, 150, 200].map(tick => ({ tick, at: x(tick * 1e4) })),
    changeTicks: [0, 10, 20, 30].map(tick => ({ tick, at: y(tick) }))
  }
}

// 指著「我」的那支小旗子：放在上面，太靠上緣就放下面，不超出左右
export function pinAt(x: number, y: number, r: number, text: string, width: number, px: number) {
  const w = textWidth(text, px) + 20, h = px * 1.85, up = y - r - h - 12 > 0
  return { x: Math.min(width - w - 1, Math.max(1, x - w / 2)), y: up ? y - r - h - 10 : y + r + 10, w, h, up }
}

// 名稱開頭對到的在前，再來是名稱裡、原文、其他說法；一樣的話做的人多的在前
export function searchOccupations(rows: OccupationEntry[], text: string): OccupationEntry[] {
  const query = searchKey(text)
  if (!query) return []
  const rank = (row: OccupationEntry) => {
    const name = searchKey(flatName(row.name))
    if (name.startsWith(query)) return name === query ? 0 : 1
    return name.includes(query) ? 2 : searchKey(row.source).includes(query) ? 3 : searchKey(row.words).includes(query) ? 4 : null
  }
  return rows.flatMap((row) => { const order = rank(row); return order === null ? [] : [{ row, order }] })
    .sort((a, b) => a.order - b.order || b.row.people - a.row.people).slice(0, 8).map(({ row }) => row)
}
