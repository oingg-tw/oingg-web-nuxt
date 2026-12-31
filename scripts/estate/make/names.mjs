// 社區名稱：公寓大廈管理組織名冊（政府資料後台清好的，人名已經拿掉）裡的名稱，照門牌配到社區上
// 用法：node scripts/estate/make/names.mjs <communities-YYYY-MM-DD.csv>。名冊有新的一份時，只換 blocks/ 裡的名稱；接著跑 make-leases.mjs（租金地圖的名稱從 blocks/ 拿）
import { file, json } from '../files.mjs'
import { createReadStream, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
const K = 1113.2
const COS = Math.cos((23.8 * Math.PI) / 180)
const NUM = '零一二三四五六七八九'
export const X = (lon) => (lon - 119.3) * K * COS
export const Y = (lat) => (25.4 - lat) * K // 跟 make.mjs 同一個投影，一單位 100 公尺
export const n = (s) => s.replaceAll('臺', '台')
export const half = (s) =>
  s
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
    .replace(/[－–—]/g, '-')
    .replace(/[～∼]/g, '~')
    .replace(/\s/g, '')
export const floorNo = (f) => {
  const t = half(f).split(/[，,]/)[0].replace(/層.*$/, '')
  if (!/^[一二三四五六七八九十]+$/.test(t)) return t || '－'
  const [a, b] = t.includes('十') ? t.split('十') : ['0', t]
  return (t.includes('十') ? (a ? NUM.indexOf(a) : 1) * 10 : 0) + (b ? NUM.indexOf(b) : 0)
} // 樓層：第幾樓，不是一般樓層的留原來的字
export const push = (m, k, v) => (m.get(k) ?? m.set(k, []).get(k)).push(v)
export const street = (a) =>
  half(a)
    .replace(/(\d)段/g, (_, d) => NUM[d] + '段')
    .replace(/^.{1,4}[里村](?=.{2,}(路|街|大道|段))/, '')
    .replace(/^\d+鄰/, '')
// 名稱、門牌直接寫進畫面，來源檔裡的角括號先拿掉
function cells(l) {
  l = l.replace(/[<>&]/g, '')
  const o = []
  let c = ''
  let q = false
  for (let i = 0; i < l.length; i++) {
    const h = l[i]
    if (q) {
      if (h === '"') {
        if (l[i + 1] === '"') {
          c += '"'
          i++
        } else q = false
      } else c += h
    } else if (h === '"') q = true
    else if (h === ',') {
      o.push(c)
      c = ''
    } else c += h
  }
  o.push(c)
  return o
}
export async function* rows(f) {
  let head
  let buf = ''
  for await (const l of createInterface({ input: createReadStream(f, 'utf8'), crlfDelay: Infinity })) {
    buf += (buf ? '\n' : '') + l
    if ((buf.split('"').length - 1) % 2) continue
    const c = cells(buf.replace(/^\uFEFF/, ''))
    buf = ''
    if (!head) {
      head = c
      continue
    }
    yield Object.fromEntries(head.map((k, i) => [k, c[i]]))
  }
}

// 真人姓名不能配著地址公開。名冊給的名稱已經逐筆判斷過，這裡再擋一次寫法最像姓名的（還有「林宅」這種），寧可少幾十個真的樓名
const PERSON =
  /^[陳林黃張李王吳劉蔡楊許鄭謝洪郭邱曾廖賴徐周葉蘇莊呂江何蕭羅高潘簡朱鍾游彭詹胡施沈余盧梁趙顏柯翁魏孫戴范方宋鄧杜傅侯曹薛丁卓馬阮董唐藍蔣紀姚馮程湯康姜汪鄒尤巫鐘涂龔嚴韓袁陸夏柳凃邵錢]{1,2}[\u4e00-\u9fff?]{2}$|^.宅$|負責人|先生|女士|等[\d一二三四五六七八九十]+[人戶名位]/
/** 讀名冊；named(區, 門牌[]) 照門牌找，close(區, 位置[], 完工年) 照位置和年份找，都找不到是空字串 */
export async function registry(file) {
  const reg = new Map()
  const near = new Map()
  const all = new Map()
  let regs = 0
  let read = 0
  let people = 0
  for await (const r of rows(file)) {
    if (!('名稱空白的原因' in r)) throw new Error('要用政府資料後台 2026-12-29 之後給的名冊，之前的沒有清過人名')
    regs++
    const t = n(r.縣市 + r.鄉鎮市區)
    const name = n(r.社區名稱).trim()
    if (!name || !r.鄉鎮市區) continue
    if (PERSON.test(name.replace(/[(（].*$|第?[\d一二三四五六七八九十]+[期區]$/, '').replace(/(大樓|大廈|住宅|公寓|華廈)$/, ''))) {
      people++
      continue
    }
    if (name.length < 2 || /公司|使字|號$|[?%\p{Co}\uFFFD]/u.test(name)) continue // 公司行號和門牌不是社區的名字；問號、造字是來源缺字
    ;(all.get(t) ?? all.set(t, new Set()).get(t)).add(name)
    const [c, d] = [n(r.縣市), n(r.鄉鎮市區)]
    const here = new RegExp(`^(${c}|台北縣|台南縣|桃園縣)?(${d}|${d.slice(0, -1)}[區市鎮鄉])?`)
    // 「15號4樓」的 4 不是門牌；「12-2號」是 12 號之 2，「12-20號」才是一段
    const a = street(n(half(r.地址)).replace(here, '')).replace(/[\d~\-,、.]+[樓Ff].*$/, '')
    const m = a.match(/^(.*?(?:路|街|大道|巷|弄|段))([\d、,.~\-之號－()單雙及至]+)/)
    const nums = m
      ? [...m[2].matchAll(/(\d+)(?:之\d+)?號?\s*[~\-至]\s*(\d+)|(\d+)(?:之\d+)?/g)]
          .map((q) => (q[1] ? [+q[1], Math.max(+q[1], +q[2])] : [+q[3], +q[3]]))
          .filter(([p, q]) => q - p < 200)
      : []
    const e = { name, nums, x: r.經度 && X(+r.經度), z: r.經度 && Y(+r.緯度), year: 1911 + +(r.使用執照.match(/^\(?(\d{2,3})/)?.[1] ?? NaN) }
    if (nums.length) {
      read++
      push(reg, t + m[1], e)
    }
    if (e.x && e.year) push(near, t + e.year, e)
  }
  return {
    all,
    say: `名冊 ${regs} 筆，讀得出門牌 ${read}、像人名的不用 ${people}`,
    named(t, doors) {
      const found = new Map()
      for (const d of doors) {
        const m = d.match(/^(.*?)(\d+)(?:之\d+)?號$/)
        if (!m) continue
        for (const r of reg.get(t + n(m[1])) ?? [])
          if (r.nums.some(([p, q]) => +m[2] >= p && +m[2] <= q && (p === q || (+m[2] - p) % 2 === 0))) found.set(r.name, (found.get(r.name) ?? 0) + 1)
      }
      const top = [...found].sort((a, b) => b[1] - a[1])
      return top.length && top[1]?.[1] !== top[0][1] ? top[0][0] : '' // 兩個一樣多就不猜
    },
    // 門牌對不到的：50 公尺內、使用執照跟完工同一年（差一年內）的只有一個名稱，就是它。兩種都對得到的 4,710 個裡 99% 一樣
    close(t, s, y) {
      const l = new Set(
        [y - 1, y, y + 1]
          .flatMap((y) => near.get(t + y) ?? [])
          .filter((e) => s.some((r) => Math.hypot(r.x - e.x, r.z - e.z) < 0.5))
          .map((e) => e.name)
      )
      return l.size === 1 ? [...l][0] : ''
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const R = await registry(process.argv[2])
  const BLOCKS = file('blocks/')
  const DRY = process.argv[3] === '試算'
  const towns = json('towns.json').towns
  const bare = (s) =>
    s
      .replace(/[(（].*$/, '')
      .replace(/公寓大廈$|社區$/, '')
      .replace(/\s/g, '')
      .replaceAll('吉吉', '喆')
  const sum = { 原來有: 0, 現在有: 0, 補上: 0, 換了寫法: 0, 換成別的: 0, 拿掉: 0 }
  const show = { 換成別的: [], 拿掉: [], 補上: [] }
  for (const [slug, count] of Object.values(JSON.parse(readFileSync(new URL('index.json', BLOCKS), 'utf8')).towns)) {
    if (!count) continue
    const f = new URL(slug.replace('/', '-') + '.json', BLOCKS)
    const g = JSON.parse(readFileSync(f, 'utf8'))
    const t = towns[g.i].c + towns[g.i].t
    const list = R.all.get(t) ?? new Set()
    const old = new Map()
    for (const s of list) push(old, bare(s), s)
    for (const b of g.list) {
      if (b.k === 'h') continue
      // 檔裡只留一個社區的第一個門牌。只有一個門牌的照它找；好幾個門牌的，原來的名稱是大家數出來的，名冊裡還有就留著（只有一種寫法的換成新的寫法）
      const was = b.nm ?? ''
      const w = old.get(bare(was)) ?? []
      const keep = w.length === 1 ? w[0] : w.length ? was : ''
      const find = R.named(t, [b.a]) || (b.y && R.close(t, [b], +b.y.slice(0, 4))) || ''
      const now = b.o && keep && bare(find) !== bare(was) ? keep : find || keep
      if (was) sum.原來有++
      if (now) sum.現在有++
      const k = was === now ? '' : !was ? '補上' : !now ? '拿掉' : bare(was) === bare(now) ? '換了寫法' : '換成別的'
      if (k) {
        sum[k]++
        show[k]?.push(`${t}${b.a}${b.o ? `等 ${b.o} 個門牌` : ''} ${was} → ${now}`)
      }
      if (now) b.nm = now
      else delete b.nm
    }
    if (!DRY) writeFileSync(f, JSON.stringify(g))
  }
  console.log(R.say, sum)
  if (DRY)
    for (const [k, l] of Object.entries(show))
      console.log(
        k,
        l.filter((_, i) => i % Math.ceil(l.length / 40) === 0)
      )
}
