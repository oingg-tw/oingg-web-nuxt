// 選家、收租的檢查共用的：開頁、拉條件、走進一區、另外算一次要用的數字。每個 *.test.mjs 各開一個瀏覽器
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { FAR, SITES, WAYS, siteOf } from '../../../app/utils/estate/ways.ts'
import { serve } from '../../sites/serve.mjs'
import { file } from '../files.mjs'
import { after } from 'node:test'

export const read = (f) => readFileSync(file(f), 'utf8').replace(/^\uFEFF/, '')
export const app = (f) => readFileSync(new URL(`../../../app/${f}`, import.meta.url), 'utf8').replace(/\s+/g, ' ') // 句子在哪裡換行都找得到
// 各站自己的網址，和一頁在那個網址上的路徑（站內的寫法多一段 /home、/estate、/lease）
export const HOST = { home: 'https://home.oingg.com', estate: 'https://estate.oingg.com', lease: 'https://lease.oingg.com' }
export const pathOf = (way) => WAYS[way].path.replace(/^\/(home|estate|lease)/, '') || '/'
export const titleOf = (way) => `${WAYS[way].title}｜${SITES[siteOf(way)].name}`
export const n = (s) => s.replaceAll('臺', '台')
export const num = (s) => Number(String(s).replaceAll(',', ''))
export const one = (v) => Math.round(v * 10) / 10
const two = (v) => Math.round(v * 100) / 100
export const { towns } = JSON.parse(read('towns.json'))
export const on = { ...HOST }
if (!process.env.LIVE) for (const site in on) on[site] = await serve(site)
export const BASE = on.home
/* 每一頁拉到 DIAL 這幾個數字時符合的地方，和還沒篩選時用哪個數字上色。房子都是不限 */
export const live = (await (await fetch(BASE + '/towns.json')).json()).towns
export const blocks = async (t, site = 'home') => (await fetch(`${on[site]}/blocks/${t.s[0].replace('/', '-')}.json`)).json()
const most = (t, l, v) => l.reduce((a, k) => (a === null || v(t[k]) > v(t[a]) ? k : a), null)
const K = ['e', 'p', 'h']
export const rev = (t) => (t.b[0] >= 10 && t.b.length > 2 ? t.b[4] : null)
export const years = (t) => {
  const k = t[most(t, K, (x) => x[0])]
  const big = most(t, K, (x) => x[0])
  return k[0] >= 10 ? one((big === 'h' ? k[2] : k[1] * 30) / (t.i / 10)) : null
}
const leased = (t) =>
  most(
    t,
    K.filter((k) => t[k][3] >= 10 && t[k][0] >= 10 && t[k][4] > 0),
    (x) => x[3]
  ) ??
  most(
    t,
    K.filter((k) => t[k][3] >= 10),
    (x) => x[3]
  )
export const rent = (t) => leased(t) && t[leased(t)][5]
export const yields = (t) => {
  const a = leased(t)
  if (!a || t[a][0] < 10 || (a !== 'h' && !t[a][4])) return null
  const cost = a === 'h' ? t.h[2] : Math.round((t[a][1] * t[a][5]) / t[a][4])
  return one((t[a][5] * 12) / cost / 100)
}
const three = (t) => K.reduce((a, k) => (t.q[k][1][0] > t.q[a][1][0] ? k : a))
export const floor = (t) => {
  const q = t.q[three(t)][1]
  return q[0] >= 10 ? q[1] : null
}
export const times = (t) => (floor(t) && t.g[0] >= 10 ? two((3 * t.g[1]) / floor(t)) : null)
export const town = (name) => live.find((t) => t.c + t.t === name)
const least = (v, x) => v !== null && v >= x
export const top = (v, x) => v !== null && v <= x
export const want = {
  home: (t) => top(years(t), 20),
  'buy-any': (t) => least(yields(t), 2.8) || least(rev(t), 20),
  'buy-day': (t) => least(rev(t), 20) && t.b[0] >= 30,
  'buy-month': (t) => least(yields(t), 2.5) && rent(t) >= 15000,
  'rent-any': (t) => (least(times(t), 1.2) && floor(t) <= 30000) || least(rev(t), 20),
  'rent-day': (t) => least(rev(t), 20) && t.b[0] >= 30,
  'rent-month': (t) => least(times(t), 1.2) && floor(t) <= 30000 && t.g[1] >= 6000
}
// 每一區有幾筆成交符合：抽這幾區拿社區的檔一筆一筆數，其他區信頁面上的數字，不把全國的成交讀過一遍。沒有社區的區看 rest.json（總價不到 5,000 元的四捨五入成 0，當作沒寫）
const REST = JSON.parse(read('blocks/rest.json'))
export const SAMPLE = [...['台北市大安區', '新北市板橋區', '花蓮縣花蓮市', '宜蘭縣羅東鎮'].map((n) => live.find((t) => t.c + t.t === n)), live.at(-1)]
const sold = new Map(
  await Promise.all(
    SAMPLE.map(async (t) => [
      t.c + t.t,
      t.s[1]
        ? (await blocks(t)).list.flatMap((g) =>
            g.s.map((s) => [g.k, s[4], g.y ? Math.max(0, 2026 - +g.y.slice(0, 4)) : null, s[3], g.org, g.gap, s[5] || Infinity, s[2], s[8] ?? 0])
          )
        : t.s[2] === null
          ? null
          : (REST[live.indexOf(t)] ?? []).map(([k, y, , size, beds, total, unit, org, gap, room]) => [
              k,
              total || Infinity,
              y ? Math.max(0, 2026 - y) : null,
              beds,
              org,
              gap,
              unit || Infinity,
              size,
              room ?? 0
            ])
    ])
  )
)
export const cnt = (t, is = () => true) => {
  const l = sold.get(t.c + t.t)
  return l && l.filter(is).length
}
export const salesOf = (t) => t.s[2] ?? 0
export const int = (v) => v.toLocaleString('en-US')
export const big = (v) => (v >= 1e4 ? `${(v / 1e4).toFixed(1)}萬筆` : `${int(v)}筆`)
export const total = (l) => l.reduce((a, b) => a + b, 0)
export const letting = (await (await fetch(on.lease + '/towns.json')).json()).towns
export const leases = async (t) => (await fetch(`${on.lease}/lease/${t.s[0].replace('/', '-')}.json`)).json()
export const isle = (t) => /金門|連江/.test(t.c)
export const mid = (l) => {
  const s = [...l].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
export const bare = (s) => s.replace(/\s/g, '')
export const browser = await chromium.launch()
export const ready = async (p) => {
  await p.waitForFunction(
    () =>
      document.querySelectorAll('.t').length > 300 &&
      /\d|只看得到/.test(document.querySelector('.sum p').textContent) &&
      !document.querySelector('.app').classList.contains('arriving')
  )
  await p.waitForTimeout(200)
}
export async function open(way = 'home', { before, ...o } = {}) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o })
  const p = await c.newPage()
  p.bad = []
  for (const k of ['goBack', 'reload']) {
    const go = p[k].bind(p)
    p[k] = async () => {
      await p.waitForTimeout(150)
      await go()
      await p.waitForTimeout(150)
    }
  } /* 網址由路由寫，慢畫面幾十毫秒；真人按不了那麼快 */
  if (before) await p.addInitScript(before)
  p.on('pageerror', (e) => p.bad.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') p.bad.push(m.text())
  })
  await p.goto(on[WAYS[way] ? siteOf(way) : way.startsWith('/buy') ? 'estate' : way.startsWith('/rent') ? 'lease' : 'home'] + (WAYS[way] ? pathOf(way) : way))
  await ready(p)
  return p
}
export const text = (p, s) => p.locator(s).innerText()
export const set = (p, name, value) => p.locator(`[name=${name}][value=${value}]`).check({ force: true })
export const still = (p) => p.waitForFunction(() => !document.querySelector('.map').classList.contains('busy')) // 筆數的檔讀完才上色，正式網站要半秒多
// 打開一個條件：收在一組裡的先開那一組，圖層的先打開開關。拉到 v，和真的拉一樣
// 換了一頁：網址和標題都要等畫面下一拍
export const arrives = (p, to) => p.waitForURL((u) => u.pathname === to, { timeout: 5000 })
export const titled = async (p, want) => {
  for (let i = 0; i < 50; i++) {
    const t = await p.title()
    if (want.test ? want.test(t) : t === want) return
    await p.waitForTimeout(100)
  }
  assert.fail(`標題是「${await p.title()}」，應該是 ${want}`)
}
// 選單變成 v：網頁先畫預設的，程式跑起來才照網址換
export const turns = (p, s, v) => p.waitForFunction(([s, v]) => document.querySelector(s).value === v, [s, v])
export const unfold = (p, k) =>
  p.evaluate(async (k) => {
    const at = (id) => document.getElementById(id)
    const drawn = () =>
      new Promise((r) => {
        setTimeout(r, 20)
      }) /* 按了以後畫面下一拍才變 */
    if (at('c-' + k)) return
    for (const id of [`t-${k}`, 't-more', 't-people', 't-let', 't-sub', 't-stay', 't-near', 't-far', 't-floors', `t-${k}`]) {
      if (!at('t-' + k)) {
        document.querySelector('.tile.out')?.click()
        await drawn()
      }
      /* 手機走錯一組，先出來 */ if (at(id) && at(id).getAttribute('aria-expanded') !== 'true') {
        at(id).click()
        await drawn()
      }
      if (at('a-' + k) && !at('a-' + k).checked) {
        at('a-' + k).click()
        await drawn()
      }
      if (at('c-' + k)) return
    }
    throw new Error('找不到條件 ' + k)
  }, k)
export const dial = async (p, o) => {
  for (const [k, v] of Object.entries(o)) {
    await unfold(p, k)
    await p.evaluate(
      ([k, v]) => {
        const i = document.querySelector('#c-' + k)
        const at = i.stops ? i.stops.indexOf(v) : v
        if (at < 0) throw new Error(`${k} 的拉桿沒有 ${v}`)
        i.value = at
        for (const n of ['input', 'change']) i.dispatchEvent(new Event(n, { bubbles: true }))
      },
      [k, v]
    )
  }
  await p.waitForTimeout(80)
  await still(p)
} // 總價、每坪的拉桿拉的是第幾格，有哪幾格看是哪裡
export const tap = async (p, id) => {
  for (const s of ['#t-' + id, '#t-more', '.tile.out'])
    if (await p.locator(s).count()) {
      await p.locator(s).click()
      return s === '.tile.out' ? tap(p, id) : undefined
    }
  throw new Error('找不到按鈕 ' + id)
} // 電腦排不下的收在「更多」
// 可以選好幾個的（房子、幾房）：opt 是只選這一種，先按不限再選；plus 是再多選一種，或拿掉
export const plus = (p, v, id = 'type') => p.locator(`[name=e-${id}][value="${v}"]`).click({ force: true })
export const opt = async (p, id, v) => {
  if (id === 'type' && v) await opt(p, id, '')
  if (!(await p.locator(`[name=e-${id}]`).count())) await tap(p, id)
  await p.locator(`[name=e-${id}][value="${v}"]`).check({ force: true })
}
export const told = async (p) => bare(await p.locator('.sum p').textContent())
export const sums = (l, n, some) => `${l.length}區${some ? '符合' : ''}${n === null ? '' : big(n)}` // 「12 區符合 3,456 筆」
export const first = (p) => p.locator('.hits tbody button').first().click()
export const list = async (p) => {
  const go = p.locator('.go:visible, .sold:visible')
  if (!(await go.count())) await p.locator('.tile[aria-expanded=true]').or(p.locator('.out')).last().click()
  await go.first().click()
  await p.locator('.body.pulled').waitFor()
} // 手機打開清單：條件打開的時候按右上角的筆數，還沒篩就沒有筆數，先收起來
export const into = async (p, g) => {
  if (await p.locator('.out').count()) await p.locator('.out').click()
  await p.locator('#t-' + g).click()
  await p.locator('.out').waitFor()
} // 手機走進一組條件
// 手機把每一個條件點開一次；一組的走進去，一個一個點。設施點開就篩，看完再點一次拿掉
export const FILTERS = new Set([...FAR, 'mrt', 'rail', 'hsr', 'hosp', 'el', 'jr', 'hi', 'care', 'nurse', 'lot'])
export const every = async (p, look) => {
  const ids = () => p.locator('.tile:not(.out)').evaluateAll((l) => l.map((e) => e.id))
  const one = async (id) => {
    if (id === 't-price') return
    const t = p.locator('#' + id)
    if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click()
    await p.locator('.edit :is(.seg, input[type=range], .from, .key)').first().waitFor()
    await look(id)
    if (FILTERS.has(id.slice(2))) await t.click()
  }
  for (const id of await ids()) {
    await p.locator('#' + id).click()
    if (!(await p.locator('.out').count())) {
      await one(id)
      continue
    }
    for (const k of await ids()) await one(k)
    await p.locator('.out').click()
  }
  if (await p.locator('.wipe:visible').count()) await p.locator('.wipe').click()
}
export const done = async (p) => {
  assert.deepEqual(p.bad, [])
  await p.context().close()
}
// 頁面上每一區的筆數；抽的那幾區要跟自己數的一樣
export const counts = async (p, is) => {
  const n = new Map((await seen(p)).map(([k, , n]) => [k, n]))
  for (const t of SAMPLE)
    assert.equal(
      n.get(t.c + t.t),
      cnt(t, (s) => is(s, t)),
      t.t
    )
  return (t) => n.get(t.c + t.t)
}
// 1. 每一頁的標題；一打開什麼都不篩，照數字分四階上色，沒有數字的不上色也不畫斜線；拉了條件，符合的地方和筆數
export const seen = async (p) => {
  await still(p)
  return p.evaluate(() =>
    [...document.querySelectorAll('.t')].map((e) => [
      e.t.c + e.t.t,
      e.t.hit,
      e.t.cnt ?? null,
      e.getAttribute('class'),
      e.style.fill.includes('hatch')
    ])
  )
}
// 7. 手機：地圖從頭到尾都佔大半，點哪個條件就只調哪個，返回鍵一次退一層
export const PHONE = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true } // iPhone 的 Safari 扣掉網址列和工具列
// 8. 第二層選社區：清單拿那一區的檔另外算一次；走進去、選一個、返回、前進、重新整理
export const inPhone = (p) =>
  p.evaluate(() => {
    const m = document.querySelector('.map').getBoundingClientRect()
    const b = [...document.querySelectorAll('.tune, .spot')].find((x) => x.offsetHeight).getBoundingClientRect()
    return (b.top - m.top) / innerHeight
  })
// 一個點到一塊範圍或一段路幾公尺：每一邊上隔 2 公尺量一點，在範圍裡是 0
export const gap = (x, z, l, closed = true) => {
  let inside = false
  let m = Infinity
  for (let i = 0; i < l.length - (closed ? 0 : 2); i += 2) {
    const j = (i + 2) % l.length
    const [a, b, u, v] = [l[i], l[i + 1], l[j], l[j + 1]]
    const n = Math.ceil(Math.hypot(u - a, v - b) / 0.02) || 1
    for (let k = 0; k <= n; k++) m = Math.min(m, Math.hypot(a + ((u - a) * k) / n - x, b + ((v - b) * k) / n - z))
    if (closed && b > z !== v > z && x < ((u - a) * (z - b)) / (v - b) + a) inside = !inside
  }
  return inside ? 0 : m * 100
}
// 外國客去過的景點：各種旅客的比例用人數加權，要等於全部旅客的；名單、連結、離多遠都拿 visitors.json 另外算一次
export const { n: asked, liked, lands, shires, list: spots, src: from, home: trips } = JSON.parse(read('visitors.json'))
export const pc = (o, i) => Math.round(o.p[i])
after(() => browser.close())
