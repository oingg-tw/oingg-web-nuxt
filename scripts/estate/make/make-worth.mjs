// 社區的成交行情，寫回 blocks/ 每一區的檔：
//   一個社區的 v  [每坪中位數, 過去十筆有八筆落在中位數的上下幾 %, 用了幾筆, 1 是看附近 500 公尺]，湊不到的沒有
//   一個社區的 odd 哪幾筆是親友、員工、持分這類特殊交易（s 的第幾個），pre 是哪幾筆備註寫預售屋、簽約卻在完工後 5 年內，都不算行情（內政部那句是「預售屋、或土地及建物分件登記案件」，老房子多半是後半句，照一般成交算）
//   一區的 trend   { e 大樓, p 公寓 }，36 個月每個月往回看半年的中位數，不到 10 筆的是 null
// 怎麼算、上下幾 % 是數據核心中臺拿 27 萬筆過去的成交驗出來的（它的 docs/home-price-accuracy.md，2026-12-30）：只看近一年、完工以後簽的、樓上的；大樓看自己社區，不到 3 筆才看附近；公寓一律看附近；一樓、透天差太多，只列成交
// 用法：node scripts/estate/make/make-worth.mjs。最後才跑，換過社區（make-blocks.mjs、make-doors.mjs）要重跑
//   data/in/special-sales.csv  數據核心中臺給的名單：special 親友這類、share 持分、presale 預售。成交檔裡的親友交易，政府資料後台先拿掉了大部分，對得到的只有剩下的那一些
import { file, json } from '../files.mjs'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { floorNo } from './names.mjs'
const MONTHS = 36
const FEW = 10
export const finished = (g) => (g.y ? (g.y.slice(0, 4) - 2023) * 12 + +g.y.slice(5, 7) - 12 : -Infinity) // 第幾個月完工，0 是 2023/12
const med = (l) => {
  const s = l.toSorted((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const r1 = (v) => Math.round(v * 10) / 10
const fair = (g) => g.s.filter((s, i) => s[5] && s[0] >= finished(g) && s[1] > 1 && !g.odd?.includes(i) && !g.pre?.includes(i)) // 地下室、沒寫樓層的是文字，比不出大於 1
export function worth(list) {
  const cell = new Map()
  const at = (g, i = 0, j = 0) => `${g.k},${Math.floor(g.x / 5) + i},${Math.floor(g.z / 5) + j}`
  const all = { e: [], p: [] }
  for (const g of list) {
    delete g.v
    if (g.k === 'h') continue
    const l = fair(g)
    for (const s of l) (all[g.k][s[0]] ??= []).push(s[5])
    g.year = l.filter((s) => s[0] >= MONTHS - 12).map((s) => s[5])
    if (g.year.length && g.y) cell.set(at(g), [...(cell.get(at(g)) ?? []), g])
  }
  for (const g of list) {
    if (g.k === 'h') continue
    if (g.k === 'e' && g.year.length >= 3) {
      g.v = [r1(med(g.year)), MONTHS - finished(g) <= 37 ? 12 : 19, g.year.length]
      continue
    }
    if (!g.y) continue
    const near = [-1, 0, 1]
      .flatMap((i) => [-1, 0, 1].flatMap((j) => cell.get(at(g, i, j)) ?? []))
      .filter((o) => Math.abs(finished(o) - finished(g)) <= 60 && Math.hypot(o.x - g.x, o.z - g.z) <= 5)
      .flatMap((o) => o.year)
    if (near.length >= (g.k === 'e' ? 5 : 10)) g.v = [r1(med(near)), g.k === 'e' ? 22 : g.year.length >= 5 ? 32 : 25, near.length, 1]
  }
  for (const g of list) delete g.year
  return Object.fromEntries(
    Object.entries(all)
      .map(([k, m]) => [
        k,
        Array.from({ length: MONTHS }, (_, i) => {
          const l =
            i < 5
              ? []
              : m
                  .slice(i - 5, i + 1)
                  .flat()
                  .filter((v) => v)
          return l.length >= FEW ? r1(med(l)) : null
        })
      ])
      .filter(([, l]) => l.some((v) => v))
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const DIR = file('blocks/')
  const read = (f) => JSON.parse(readFileSync(new URL(f, DIR), 'utf8'))
  const save = (f, d) => writeFileSync(new URL(f, DIR), JSON.stringify(d))
  const LIST = file('in/special-sales.csv')
  const towns = json('towns.json').towns
  const index = read('index.json')
  const special = new Map()
  const told = {}
  const named = {}
  const add = (o, k) => {
    o[k] = (o[k] ?? 0) + 1
  }
  if (existsSync(LIST)) {
    const [head, ...rows] = readFileSync(LIST, 'utf8')
      .replace(/^\uFEFF/, '')
      .trim()
      .split(/\r?\n/)
      .map((l) => l.split(','))
    const c = Object.fromEntries(head.map((h, i) => [h, i]))
    for (const r of rows) {
      const k = [
        r[c.county_name] + r[c.township_name],
        r[c.completion_date].slice(0, 7),
        r[c.transaction_date].slice(0, 7),
        Math.round(r[c.total_price_ntd] / 1e4),
        floorNo(r[c.floor_label])
      ]
        .join('|')
        .replaceAll('臺', '台')
      const s = r[c.status]
      if (!['special', 'share', 'presale'].includes(s)) throw new Error('沒看過的種類 ' + s)
      ;(special.get(k) ?? special.set(k, []).get(k)).push(s)
      add(told, s)
    }
  }
  const n = {}
  for (const [i, [slug, many]] of Object.entries(index.towns)) {
    if (!many) continue
    const f = slug.replace('/', '-') + '.json'
    const d = read(f)
    const name = towns[i].c + towns[i].t
    // 一筆對一筆消掉；同一區、同樣月份、樓層、總價的分不出是哪一筆，標先遇到的
    for (const g of d.list) {
      delete g.odd
      delete g.pre
      if (g.k !== 'h')
        g.s.forEach((s, j) => {
          const m = s[0] + 11
          const k = [name, g.y ?? '', `${2023 + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`, s[4], s[1]].join('|')
          const is = special.get(k)?.pop()
          if (!is) return
          add(named, is)
          if (is !== 'presale') (g.odd ??= []).push(j)
          else if (s[0] >= finished(g) && s[0] - finished(g) < 60) {
            ;(g.pre ??= []).push(j)
            add(named, '完工後才簽的預售')
          }
        })
    }
    d.trend = worth(d.list)
    for (const g of d.list) {
      const k = `${g.k} ${g.v ? (g.v[3] ? '看附近 ±' : '看自己 ±') + g.v[1] : '不寫'}`
      n[k] = (n[k] ?? 0) + 1
    }
    save(f, d)
  }
  save('index.json', { ...index, worth: true, special: (named.special ?? 0) + (named.share ?? 0) })
  console.log(n, special.size ? ['名單', told, '對到', named] : '沒有特殊交易的名單，都算進去了')
}
