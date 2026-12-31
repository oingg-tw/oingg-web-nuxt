// 安盈選家、安盈收租的檢查：清單與試算另外重算一次，再走一遍操作、無障礙與窄螢幕。用法：node scripts/sites/export.mjs && node scripts/estate/check/check.mjs
// 上線後看真的那兩份：LIVE=1 node scripts/estate/check/check.mjs。in/ 的原始檔不在版控裡，沒有的話清單跟 towns.json 比
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { FAR, FLOOD_SIM, SITES, STOPS, WAYS, cost, islands, siteOf, state } from '../../../app/utils/estate/ways.ts'
import old from '../../sites/estate-old.js'
import { doors } from '../make/make-salt.mjs'
import { serve } from '../../sites/serve.mjs'
import { file } from '../files.mjs'

const read = (f) => readFileSync(file(f), 'utf8').replace(/^\uFEFF/, '')
const app = (f) => readFileSync(new URL(`../../../app/${f}`, import.meta.url), 'utf8').replace(/\s+/g, ' ') // 句子在哪裡換行都找得到
// 各站自己的網址，和一頁在那個網址上的路徑（站內的寫法多一段 /home、/rent）
const HOST = { home: 'https://home.oingg.com', rent: 'https://rent.oingg.com' }
const pathOf = (way) => WAYS[way].path.replace(/^\/(home|rent)/, '') || '/'
const titleOf = (way) => `${WAYS[way].title}｜${SITES[siteOf(way)].name}`
const n = (s) => s.replaceAll('臺', '台')
const num = (s) => Number(String(s).replaceAll(',', ''))
const one = (v) => Math.round(v * 10) / 10
const two = (v) => Math.round(v * 100) / 100
const { towns } = JSON.parse(read('towns.json'))

const on = { ...HOST }
if (!process.env.LIVE) for (const site in on) on[site] = await serve(site)
const BASE = on.home

// 舊網址（old.js）：每一種都轉到現在的那一頁
for (const [a, z] of [
  ['/', 'https://home.oingg.com/'],
  ['/new-taipei/banqiao', 'https://home.oingg.com/new-taipei/banqiao'],
  ['/airbnb', 'https://rent.oingg.com/'],
  ['/airbnb/', 'https://rent.oingg.com/'],
  ['/airbnb/rent-day', 'https://rent.oingg.com/rent-day'],
  ['/airbnb?at=yilan/luodong', 'https://rent.oingg.com/?at=yilan/luodong'],
  ['/airbnbs', 'https://home.oingg.com/airbnbs']
]) {
  const r = process.env.LIVE
    ? await fetch('https://house.oingg.com' + a, { redirect: 'manual' })
    : old.fetch(new Request('https://house.oingg.com' + a))
  assert.equal(r.status, 301)
  assert.equal(r.headers.get('location'), z)
}

/* 每一頁拉到 DIAL 這幾個數字時符合的地方，和還沒篩選時用哪個數字上色。房子都是不限 */
const live = (await (await fetch(BASE + '/towns.json')).json()).towns
const blocks = async (t, site = 'home') => (await fetch(`${on[site]}/blocks/${t.s[0].replace('/', '-')}.json`)).json()
const most = (t, l, v) => l.reduce((a, k) => (a === null || v(t[k]) > v(t[a]) ? k : a), null)
const K = ['e', 'p', 'h']
const rev = (t) => (t.b[0] >= 10 && t.b.length > 2 ? t.b[4] : null)
const years = (t) => {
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
const rent = (t) => leased(t) && t[leased(t)][5]
const yields = (t) => {
  const a = leased(t)
  if (!a || t[a][0] < 10 || (a !== 'h' && !t[a][4])) return null
  const cost = a === 'h' ? t.h[2] : Math.round((t[a][1] * t[a][5]) / t[a][4])
  return one((t[a][5] * 12) / cost / 100)
}
const three = (t) => K.reduce((a, k) => (t.q[k][1][0] > t.q[a][1][0] ? k : a))
const floor = (t) => {
  const q = t.q[three(t)][1]
  return q[0] >= 10 ? q[1] : null
}
const times = (t) => (floor(t) && t.g[0] >= 10 ? two((3 * t.g[1]) / floor(t)) : null)
const SHADE = { home: years, 'buy-any': yields, 'buy-day': rev, 'buy-month': yields, 'rent-any': times, 'rent-day': rev, 'rent-month': times }
const DIAL = {
  home: { total: 1500, years: 20 },
  'buy-any': { total: 1200, yield: 2.8, rev: 20 },
  'buy-day': { total: 1200, rev: 20, inns: 30 },
  'buy-month': { total: 1000, yield: 2.5, rent: 15000 },
  'rent-any': { times: 1.2, rev: 20, floor: 30000 },
  'rent-day': { rev: 20, inns: 30 },
  'rent-month': { times: 1.2, floor: 30000, room: 6000 }
}
const town = (name) => live.find((t) => t.c + t.t === name)
const least = (v, x) => v !== null && v >= x
const top = (v, x) => v !== null && v <= x
const want = {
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
{
  const by = {}
  for (const t of live) if (!t.s[1] && /基隆|宜蘭|連江/.test(t.c)) by[t.c] = [(by[t.c]?.[0] ?? 0) + t.s[2], (by[t.c]?.[1] ?? 0) + t.s[3]]
  for (const [c, [a, b]] of Object.entries(by)) assert.equal(a, b, c + '的筆數')
}
const SAMPLE = [...['台北市大安區', '新北市板橋區', '花蓮縣花蓮市', '宜蘭縣羅東鎮'].map((n) => live.find((t) => t.c + t.t === n)), live.at(-1)]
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
const cnt = (t, is = () => true) => {
  const l = sold.get(t.c + t.t)
  return l && l.filter(is).length
}
const salesOf = (t) => t.s[2] ?? 0
for (const t of SAMPLE) assert.equal(cnt(t), t.s[2], t.t + '的筆數')
const int = (v) => v.toLocaleString('en-US')
const big = (v) => (v >= 1e4 ? `${(v / 1e4).toFixed(1)}萬筆` : `${int(v)}筆`)
const total = (l) => l.reduce((a, b) => a + b, 0)
const letting = (await (await fetch(on.rent + '/towns.json')).json()).towns
const leases = async (t) => (await fetch(`${on.rent}/lease/${t.s[0].replace('/', '-')}.json`)).json()
const isle = (t) => /金門|連江/.test(t.c)
const mid = (l) => {
  const s = [...l].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const bare = (s) => s.replace(/\s/g, '')
const HOUSE = (way) => !way.startsWith('rent')
// 0. towns.json 跟原始檔對得起來（有原始檔的電腦才跑）；公開的檔不帶不到 10 家、10 筆的數字
if (existsSync(file('in/map.json'))) {
  const csv = (f) =>
    read(`in/${f}.csv`)
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((l) => l.split(','))
  const raw = new Map(JSON.parse(read('in/map.json')).towns.map((t) => [t.c + t.t, t]))
  const spots = csv('homestay-zones').filter((r) => r[5])
  const none = Math.round((spots.reduce((s, r) => s + +r[9], 0) / spots.reduce((s, r) => s + +r[4], 0)) * 100) // 沒有非都市土地圖的金門、連江不算
  for (const f of ['EstateLetFacts', 'EstateSources'])
    assert(app(`components/estate/${f}.vue`).includes(`全台登記的民宿有 ${none}% `), `${f}：四種分區都不在的是 ${none}%`)
  // 房價與月租：數據核心中臺的兩份
  const hm = JSON.parse(read('in/hm-2026-08.json'))
  const [Y, M] = hm.yearMonth.split('-').map(Number)
  const when = `${M === 12 ? Y : Y - 1} 年 ${(M % 12) + 1} 月～${Y} 年 ${M} 月`
  for (const f of ['EstateMapPage', 'EstateRentStart']) assert(app(`components/estate/${f}.vue`).includes('行情：' + when), f + ' 的期間')
  const by = (d) => new Map(d.townships.filter((t) => t.townshipName).map((t) => [n(t.countyName + t.townshipName), t]))
  const price = by(hm)
  const lets = by(JSON.parse(read('in/rents-2026-08.json')))
  const NAME = {
    e: ['電梯大樓', 'elevator_building'],
    p: ['公寓', 'apartment'],
    h: ['透天', 'townhouse'],
    u: ['獨立套房', 'private_suite'],
    g: ['分租套房', 'shared_suite'],
    r: ['分租雅房', 'shared_room']
  }
  const near = (a, b, d) => Math.abs(a - b) <= d
  const letOf = (k, a, bed = 'total') => {
    const x = lets.get(k).rents.find((x) => (x.rentalType === NAME[a][1] || x.buildingGroup === NAME[a][1]) && x.bedroomGroup === bed)
    return x.medianMonthlyRentNtdNullReason === 'concentrated_samples'
      ? [-1, 0, 3]
      : x.medianMonthlyRentNtd === null
        ? [x.rentSampleCount, 0, 3]
        : [x.rentSampleCount, Math.round(x.medianMonthlyRentNtd), x.rentWindowMonths / 12]
  }
  let sales = 0
  const inns = new Map()
  {
    let c
    let span
    for (const line of read('in/occupancy-2025.txt').split(/\r?\n/)) {
      const h = line.match(/^\f?\s*(\S+)\s+各鄉鎮民宿\s+營運報表/)
      if (h) {
        c = n(h[1])
        continue
      }
      if (/各縣市民宿營運報表/.test(line)) c = null
      const p = line.match(/資料期間：\s*\d+\s*年\s*(\d+)\s*月\s*至\s*\d+\s*年\s*(\d+)\s*月/)
      if (p) span = `${p[1]}-${p[2]}`
      const r = line.match(/^\f?\s*[\d.]+%\s+(\S+)\s+([\d,]+)\s+([\d,]+)\s+([\d.]+)%\s+[\d,]+\s+([\d,]+)\s+([\d,]+)/)
      if (r && c && span === '1-12') inns.set(c + n(r[1]), r)
    }
  }
  for (const t of towns) {
    const m = raw.get(t.c + t.t)
    const k = t.c + t.t
    assert.deepEqual([t.n, ...t.a, t.i], [m.n, m.n5, m.y, m.m, m.o, m.i], t.t)
    for (const [a, name] of [
      ['e', '電梯大樓'],
      ['p', '公寓'],
      ['h', '透天']
    ]) {
      const [c, v, y] = letOf(k, a)
      assert.deepEqual([t[a][3], t[a][5], t[a][6]], [c, v, y], k + name + '的月租')
      ;['bedroom_2', 'bedroom_3', 'bedroom_4_over'].forEach((q, i) => assert.deepEqual(t.q[a][i], letOf(k, a, q), k + name + q))
      const b = price.get(k).buildingGroups.find((b) => b.buildingGroup === NAME[a][1])
      const c1 = a === 'h' ? b.totalPriceSampleCount : b.pricePerSqmSampleCount
      const per = 3.305785 / 1e4
      sales += c1
      if (v)
        assert(
          b.medianRentPerSqm === null ? t[a][4] === 0 && b.rentPerSqmSampleCount !== c : near(t[a][4], b.medianRentPerSqm * 3.305785, 0.51),
          k + name + '每坪月租'
        )
      if (b.medianPricePerSqmNullReason === 'concentrated_samples') assert.deepEqual([t[a].slice(0, 3), t.k[a]], [[-1, 0, 0], undefined], k + name)
      else if (b.medianPricePerSqm === null || (a === 'h' && b.medianTotalPriceNtd === null))
        assert(t[a][0] >= 0 && t[a][0] < 10 && !t[a][1] && !t[a][2] && !t.k[a], k + name)
      else
        assert(
          t[a][0] === c1 &&
            c1 >= 10 &&
            near(t[a][1], b.medianPricePerSqm * per, 0.051) &&
            near(t.k[a][0], b.p25PricePerSqm * per, 0.051) &&
            near(t.k[a][1], b.p75PricePerSqm * per, 0.051) &&
            (a === 'h' ? near(t.h[2], b.medianTotalPriceNtd / 1e4, 0.51) : t[a][2] === 0),
          k + name
        )
    }
    ;['non_urban', 'urban'].forEach((g, i) => {
      const z = price.get(k).townhouseZoningGroups.find((z) => z.zoningGroup === g)
      assert.deepEqual(
        t.z[i],
        z.medianTotalPriceNtd
          ? [z.totalPriceSampleCount, Math.round(z.medianTotalPriceNtd / 1e4)]
          : [z.medianTotalPriceNtdNullReason === 'concentrated_samples' ? -1 : z.totalPriceSampleCount],
        k + g
      )
    })
    for (const a of ['u', 'g', 'r']) assert.deepEqual(t[a], letOf(k, a), k + NAME[a][0])
    const s = inns.get(t.c + t.t)
    if (t.b[0] >= 10 && num(s?.[2] ?? 0))
      assert.deepEqual(t.b.slice(2), [+s[4], num(s[5]), Math.round(num(s[6]) / (num(s[2]) / 365) / 1e3) / 10], t.t)
    else assert.equal(t.b.length, 2, t.t)
    if (t.o) assert.ok(t.o.every((x) => x <= t.b[0]) && t.o.reduce((a, x) => a + x) >= t.b[0], t.t + '的土地') // 每一家至少算進一種
  }
  assert(app('components/estate/EstateSources.vue').includes(`共 ${sales.toLocaleString('en-US')} 筆`), `頁面上的筆數應該是 ${sales}`)
  {
    const e = hm.townships.map((t) => t.buildingGroups.find((b) => b.buildingGroup === 'elevator_building'))
    const sum = (k) => e.reduce((s, b) => s + (b[k] ?? 0), 0)
    assert(near(sum('parkingBreakdownMissingCount') / sum('transactionCount'), 0.4, 0.01), '大樓四成沒有寫車位多少錢')
    const lost = hm.townships
      .filter((t) => !t.townshipName)
      .map((t) => [
        t.countyName,
        ...t.buildingGroups.filter((b) => ['total', 'elevator_building'].includes(b.buildingGroup)).map((b) => b.townshipUnassignedCount)
      ])
    assert(
      app('components/estate/EstateSources.vue').includes(
        `沒有坐標的 ${lost.reduce((s, l) => s + l[1], 0)} 筆沒算進來；裡面有 ${lost.find((l) => l[0] === '新竹市')[2]} 筆是新竹市的大樓`
      ),
      '分不出區的筆數'
    )
  }
  console.log('towns.json 跟原始檔一樣，不到 10 家、10 筆的都沒有數字')
}

const browser = await chromium.launch()
const ready = async (p) => {
  await p.waitForFunction(
    () =>
      document.querySelectorAll('.t').length > 300 &&
      /\d|只看得到/.test(document.querySelector('.sum p').textContent) &&
      !document.querySelector('.app').classList.contains('arriving')
  )
  await p.waitForTimeout(200)
}
async function open(way = 'home', { before, ...o } = {}) {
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
  await p.goto(on[WAYS[way] ? siteOf(way) : way.includes('?at=') ? 'rent' : 'home'] + (WAYS[way] ? pathOf(way) : way))
  await ready(p)
  return p
}
const text = (p, s) => p.locator(s).innerText()
const set = (p, name, value) => p.locator(`[name=${name}][value=${value}]`).check({ force: true })
const path = (p) => new URL(p.url()).pathname
const still = (p) => p.waitForFunction(() => !document.querySelector('.map').classList.contains('busy')) // 筆數的檔讀完才上色，正式網站要半秒多
// 打開一個條件：收在一組裡的先開那一組，圖層的先打開開關。拉到 v，和真的拉一樣
// 換了一頁：網址和標題都要等畫面下一拍
const arrives = (p, to) => p.waitForURL((u) => u.pathname === to, { timeout: 5000 })
const titled = async (p, want) => {
  for (let i = 0; i < 50; i++) {
    const t = await p.title()
    if (want.test ? want.test(t) : t === want) return
    await p.waitForTimeout(100)
  }
  assert.fail(`標題是「${await p.title()}」，應該是 ${want}`)
}
// 選單變成 v：網頁先畫預設的，程式跑起來才照網址換
const turns = (p, s, v) => p.waitForFunction(([s, v]) => document.querySelector(s).value === v, [s, v])
const unfold = (p, k) =>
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
const dial = async (p, o) => {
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
const tap = async (p, id) => {
  for (const s of ['#t-' + id, '#t-more', '.tile.out'])
    if (await p.locator(s).count()) {
      await p.locator(s).click()
      return s === '.tile.out' ? tap(p, id) : undefined
    }
  throw new Error('找不到按鈕 ' + id)
} // 電腦排不下的收在「更多」
const valued = async (p, k) => {
  await unfold(p, k)
  const v = await p.locator('#c-' + k).getAttribute('aria-valuetext')
  await p.keyboard.press('Escape')
  return v
}
// 可以選好幾個的（房子、幾房）：opt 是只選這一種，先按不限再選；plus 是再多選一種，或拿掉
const plus = (p, v, id = 'type') => p.locator(`[name=e-${id}][value="${v}"]`).click({ force: true })
const opt = async (p, id, v) => {
  if (id === 'type' && v) await opt(p, id, '')
  if (!(await p.locator(`[name=e-${id}]`).count())) await tap(p, id)
  await p.locator(`[name=e-${id}][value="${v}"]`).check({ force: true })
}
const chosen = (p, id) => p.locator(`#t-${id} b`).textContent()
const told = async (p) => bare(await p.locator('.sum p').textContent())
const sums = (l, n, some) => `${l.length}區${some ? '符合' : ''}${n === null ? '' : big(n)}` // 「12 區符合 3,456 筆」
const first = (p) => p.locator('.hits tbody button').first().click()
const list = async (p) => {
  const go = p.locator('.go:visible, .sold:visible')
  if (!(await go.count())) await p.locator('.tile[aria-expanded=true]').or(p.locator('.out')).last().click()
  await go.first().click()
  await p.locator('.body.pulled').waitFor()
} // 手機打開清單：條件打開的時候按右上角的筆數，還沒篩就沒有筆數，先收起來
const into = async (p, g) => {
  if (await p.locator('.out').count()) await p.locator('.out').click()
  await p.locator('#t-' + g).click()
  await p.locator('.out').waitFor()
} // 手機走進一組條件
// 手機把每一個條件點開一次；一組的走進去，一個一個點。設施點開就篩，看完再點一次拿掉
const FILTERS = new Set([...FAR, 'mrt', 'rail', 'hsr', 'hosp', 'el', 'jr', 'hi', 'care', 'nurse', 'lot'])
const every = async (p, look) => {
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
const done = async (p) => {
  assert.deepEqual(p.bad, [])
  await p.context().close()
}

// 頁面上每一區的筆數；抽的那幾區要跟自己數的一樣
const counts = async (p, is) => {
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
const seen = async (p) => {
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
for (const [way, f] of Object.entries(want)) {
  const p = await open(way)
  {
    const cuts = (await p.locator('.legend .scale').textContent()).split('）')[1]
    const look = await seen(p)
    const at = new Map(live.map((t) => [t.c + t.t, SHADE[way](t)]))
    const group = [[], [], [], []]
    assert.equal(await p.locator('.tile.on').count(), 0, way)
    assert.equal(await p.locator('.wipe:visible').count(), 0)
    assert.equal(await p.locator('.t.hit').count(), 0)
    assert.match(await text(p, '.head h2'), /^368 區$/)
    assert.match(await text(p, '.note'), new RegExp(`^其中 ${[...at.values()].filter((v) => v === null).length} 個.*沒有上色$`))
    for (const [t, , , c, hatch] of look) {
      const v = at.get(t)
      const s = c.match(/ s(\d)/)?.[1]
      assert.equal(hatch, false, t)
      if (v === null) assert.equal(c, 't', t)
      else group[s].push(v)
    }
    const edges = group.slice(1).map((g) => Math.min(...g))
    assert.ok(
      group.every((g, i) => g.length >= 3 && (!i || Math.max(...group[i - 1]) < edges[i - 1])),
      way + ' 的四階'
    )
    assert.ok(/^[\d.,]+$/.test(cuts), cuts)
    assert.equal(await told(p), sums(live, HOUSE(way) ? total(live.map(salesOf)) : null))
    await dial(p, DIAL[way])
    if (HOUSE(way)) await p.waitForFunction(() => /符合/.test(document.querySelector('.legend').textContent))
  }
  const max = DIAL[way].total
  const look = await seen(p)
  const n = max && (await counts(p, (s) => s[1] <= max))
  const hits = live.filter((t) => f(t) && (!max || n(t)))
  assert.deepEqual(
    look.filter((l) => l[1]).map((l) => l[0]),
    hits.map((t) => t.c + t.t),
    way
  )
  assert.ok(hits.length >= 8, `${way} 只有 ${hits.length} 區，檢查不出什麼`)
  assert.equal(num((await text(p, '.head h2')).match(/\d+/)[0]), hits.length)
  assert.equal(await p.locator('.hits tbody tr').count(), Math.min(60, hits.length))
  if (max) assert.equal(await told(p), sums(hits, total(hits.map(n)), true))
  else {
    assert.equal(await p.locator('.t.hit').count(), hits.length)
    assert.equal(await told(p), sums(hits, null, true))
  }
  await titled(p, titleOf(way))
  assert.equal(await text(p, 'h1'), WAYS[way].h1)
  assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), HOST[siteOf(way)] + pathOf(way))
  if (way.endsWith('month')) {
    const t = towns.find((t) => t.u[0] >= 10 && t.g[0] >= 10 && t.e[3] >= 10)
    await p.evaluate(
      (k) => [...document.querySelectorAll('.t')].find((e) => e.t.c + e.t.t === k).dispatchEvent(new MouseEvent('click', { bubbles: true })),
      t.c + t.t
    )
    assert.match(await text(p, '.kinds'), new RegExp(`獨立套房\\s+${t.u[1].toLocaleString('en-US')}`))
  } // 12-28 社區摘要蓋掉過這個數字
  console.log(way, hits.length, '區')
  await done(p)
}
// 大樓、公寓、透天一開始都看得到；「民宿登記」選了有機會，才只留透天、那一區已經有登記的民宿。選別種房子就取消，月租的頁面沒有這一項
{
  const p = await open('buy-any')
  assert.equal(await chosen(p, 'type'), '不限')
  assert.equal(await chosen(p, 'reg'), '不限')
  await opt(p, 'reg', '1')
  await p.waitForFunction(() => /符合/.test(document.querySelector('.legend').textContent))
  assert.equal(await chosen(p, 'type'), '透天')
  const n = await counts(p, (s, t) => t.b[0] > 0 && s[0] === 'h')
  assert.deepEqual(
    (await seen(p)).filter((l) => l[1]).map((l) => l[0]),
    live.filter((t) => t.b[0] > 0 && n(t)).map((t) => t.c + t.t)
  )
  assert.match(await text(p, '.edit'), /這不是保證/)
  await opt(p, 'type', 'p')
  assert.equal(await chosen(p, 'reg'), '不限')
  assert.equal((await seen(p)).filter((l) => l[1]).length, live.filter(await counts(p, (s) => s[0] === 'p')).length)
  await opt(p, 'reg', '1')
  await set(p, 'mode', 'month')
  assert.equal(await p.locator('#t-reg').count(), 0)
  assert.equal((await seen(p)).filter((l) => l[1]).length, live.filter(await counts(p, (s) => s[0] === 'h')).length)
  await done(p)
  const q = await open('rent-day')
  await opt(q, 'reg', '1')
  {
    const n = new Map(
      (await seen(q)).map(([k, hit, n]) => {
        assert.equal(hit, n > 0, k)
        return [k, n]
      })
    )
    for (const t of SAMPLE)
      assert.equal(
        n.get(t.c + t.t),
        !letting[live.indexOf(t)].s[5]
          ? null
          : !t.b[0]
            ? 0
            : total((await leases(t)).list.filter((g) => g.k === 'h').map((g) => g.s.filter((s) => s[5] === 0).length)),
        t.t + '的透天租約'
      )
  }
  await done(q)
}
// 筆數的檔讀不到要說，再拉一次就好
{
  const p = await open('home')
  await p.route('**/sold.bin', (r) => r.abort())
  await dial(p, { total: 1000 })
  await p.waitForFunction(() => /再拉一次/.test(document.querySelector('.sum p').textContent))
  await p.unroute('**/sold.bin')
  await p.waitForTimeout(2100)
  await dial(p, { total: 1100 })
  await p.waitForFunction(() => /符合/.test(document.querySelector('.legend').textContent))
  assert.equal((await seen(p)).filter((l) => l[1]).length, live.filter(await counts(p, (s) => s[1] <= 1100)).length)
  await p.waitForFunction(() => document.querySelectorAll('.hist i').length > 9)
  await p.context().close()
}
// 可能獨棟、管理組織：選區時照每一筆數；宜蘭沒有門牌位置，選可能獨棟是資料不夠，不是 0 筆。沒有成交可以數的二房東沒有這兩格
{
  const p = await open('home')
  const lack = '宜蘭縣羅東鎮'
  for (const v of ['y', 'n']) {
    await opt(p, 'org', v)
    await still(p)
    const n = new Map((await seen(p)).map(([k, , n]) => [k, n]))
    for (const t of SAMPLE)
      assert.equal(
        n.get(t.c + t.t),
        cnt(t, (s) => s[4] === (v === 'y')),
        t.t + '管理組織'
      )
  }
  await p.locator('.wipe').click()
  await opt(p, 'type', 'd')
  await still(p)
  const look = new Map((await seen(p)).map(([k, ...l]) => [k, l]))
  for (const t of SAMPLE)
    assert.equal(look.get(t.c + t.t)[1], t.c + t.t === lack ? null : cnt(t, (s) => s[0] === 'h' && s[5] >= 15), t.t + '可能獨棟')
  assert.equal(look.get(lack)[3], true, '羅東要畫斜線')
  assert.equal(await chosen(p, 'type'), '可能獨棟')
  assert.match(await text(p, '.edit .small'), /15 公尺以上.*不是保證/)
  // 幾房也可以選好幾種；總價、每坪的拉桿低的一格小、高的一格大，拉到頭是不限。放在同一頁一起數
  {
    const q = await open('home')
    const sees = async (is, what) => {
      await still(q)
      const n = new Map((await seen(q)).map(([k, , n]) => [k, n]))
      for (const t of SAMPLE) assert.equal(n.get(t.c + t.t), cnt(t, is), t.t + what)
    }
    const face = (id) =>
      q
        .locator('#t-' + id)
        .innerText()
        .then(bare)
    await tap(q, 'beds')
    await plus(q, '3', 'beds')
    await sees((s) => s[3] === 3, ' 3 房')
    await plus(q, '2', 'beds')
    await sees((s) => [2, 3].includes(s[3]), ' 2、3 房')
    await plus(q, '4', 'beds')
    await sees((s) => s[3] >= 2, ' 2 房以上')
    await plus(q, '2', 'beds')
    await plus(q, '3', 'beds')
    await sees((s) => s[3] >= 4, ' 4 房以上')
    await plus(q, '4', 'beds')
    assert.equal(await q.locator('.wipe:visible').count(), 0)
    for (const v of ['2', '4']) await plus(q, v, 'beds')
    await q.keyboard.press('Escape')
    if (await q.locator('#t-beds').count()) assert.equal(await face('beds'), '幾房2、4房以上')
    for (const v of ['2', '4']) {
      if (!(await q.locator('[name=e-beds]').count())) await tap(q, 'beds')
      await plus(q, v, 'beds')
    }
    for (const v of [350, 2600, 3500]) {
      await dial(q, { total: v })
      await sees((s) => s[1] <= v, ` 總價 ${v} 萬以下`)
      assert.equal(await face('total'), `總價${v.toLocaleString('en-US')}萬元以下`)
    }
    await dial(q, { total: STOPS.total.at(-1) })
    assert.equal(await q.locator('.wipe:visible').count(), 0)
    for (const v of [23, 85]) {
      await dial(q, { unit: v })
      await sees((s) => s[6] <= v, ` 每坪 ${v} 萬以下`)
    }
    await done(q)
  }
  // 房子可以選好幾種：有一種符合就算。可能獨棟是透天的一部分，兩個只能選一個；全部拿掉就是不限
  const kinds = () => p.locator('[name=e-type]:checked').evaluateAll((l) => l.map((i) => i.value).join(''))
  const sees = async (is, what) => {
    await still(p)
    const n = new Map((await seen(p)).map(([k, , n]) => [k, n]))
    for (const t of SAMPLE) assert.equal(n.get(t.c + t.t), cnt(t, is), t.t + what)
  }
  await plus(p, 'e')
  assert.equal(await kinds(), 'ed')
  assert.match(await text(p, '#t-type'), /^房子\s2 種$/)
  await sees((s) => s[0] === 'e' || (s[0] === 'h' && s[5] >= 15), '電梯大樓和可能獨棟')
  await plus(p, 'h')
  assert.equal(await kinds(), 'eh')
  await sees((s) => s[0] !== 'p', '電梯大樓和透天')
  await plus(p, 'p')
  assert.equal(await kinds(), 'eph')
  await sees(() => true, '三種')
  for (const v of 'eph') await plus(p, v)
  assert.equal(await kinds(), '')
  assert.equal(await p.locator('[name=e-type][value=""]').isChecked(), true)
  assert.equal(await p.locator('.wipe:visible').count(), 0)
  await done(p)
  const q = await open('rent-any')
  await tap(q, 'type')
  assert.equal(await q.locator('.edit [name=e-type][value=d]').count(), 0)
  await done(q)
}
// 2. 試算：等額本息用逐月攤還另外算一次
{
  const p = await open('buy-day')
  const fill = async (o) => {
    for (const [k, v] of Object.entries(o)) await p.locator('#f-' + k).fill(String(v))
  }
  await first(p)
  await set(p, 'tab', 'sum')
  await fill({ price: '1,000', down: 30, rate: 2.4, years: 30, fit: 200, rooms: 4, adr: 2500, cost: 500, fix: 10000 })
  let lo = 0
  let hi = 1e6
  for (let k = 0; k < 80; k++) {
    const m = (lo + hi) / 2
    let left = 7e6
    for (let i = 0; i < 360; i++) left = left * 1.002 - m
    if (left > 0) lo = m
    else hi = m
  }
  const nights = Math.ceil((12 * (lo + 10000) + 2e5) / (4 * 2000))
  assert.match(await text(p, '.ans strong'), new RegExp(`住滿 ${nights} 晚`))
  assert.match(await text(p, '.ans .note'), new RegExp(Math.round(lo).toLocaleString('en-US')))
  await fill({ rate: 0 })
  assert.match(await text(p, '.ans .note'), new RegExp(Math.round(7e6 / 360).toLocaleString('en-US')))
  await fill({ adr: 400 })
  assert.match(await text(p, '.ans strong'), /打不平/)
  await fill({ adr: 900 })
  assert.match(await text(p, '.ans strong'), /住滿 346 晚/)
  await fill({ adr: 800 })
  assert.match(await text(p, '.ans strong'), /365 晚都住滿，也打不平/)
  await fill({ adr: '' })
  assert.equal(await text(p, '.ans strong'), '－')
  assert.match(await text(p, '.ans .note'), /每晚收/)
  await fill({ adr: '"><b>x' })
  assert.equal(await text(p, '.ans strong'), '－')
  await fill({ rooms: 0, adr: 2500 })
  assert.match(await text(p, '.ans .note'), /幾間房/)
  {
    const was = await text(p, '.card h2')
    await p.locator('.card .step').nth(1).click()
    assert.notEqual(await text(p, '.card h2'), was)
  }
  assert.equal(await p.locator('#f-price').inputValue(), '1,000')
  await done(p)
}
{
  const p = await open('rent-month')
  await first(p)
  await set(p, 'tab', 'sum')
  for (const [k, v] of Object.entries({ pay: 30000, years2: 2, fit: 24, rooms: 4, let: 10, fix: 2000 })) await p.locator('#f-' + k).fill(String(v))
  assert.match(await text(p, '.ans strong'), /每間收到 12,600 元才打平/)
  await done(p)
} // （30,000＋2,000）×12＋24 萬÷2 年，除以 4 間 10 個月
console.log('試算跟另外算的一樣')
// 3. 換做法：選到的地方不變、網址與標題跟著、上一次的條件留著；重新整理還在同一頁
{
  const p = await open('buy-day')
  await set(p, 'own', 'rent')
  await arrives(p, '/rent-day')
  await titled(p, titleOf('rent-day'))
  await set(p, 'mode', 'month')
  await arrives(p, '/rent-month')
  assert.equal((await text(p, '.rule')).replace(/\n/g, ''), WAYS['rent-month'].rule)
  await dial(p, { times: 1.5 })
  assert.ok((await p.locator('.drop').isVisible()) && (await p.locator('.wipe').isVisible()), '調條件的時候也清得掉')
  assert.match(await valued(p, 'times'), /1\.5 倍以上/)
  await set(p, 'own', 'buy')
  assert.equal(await p.locator('.tile.on').count(), 0)
  await set(p, 'own', 'rent')
  assert.equal(await p.locator('.drop').isVisible(), false)
  assert.match(await valued(p, 'times'), /1\.5 倍以上/)
  // 只用鍵盤：打開一個條件、拉、關起來
  {
    const before = await text(p, '.head h2')
    await p.locator('#t-rent').press('Enter')
    assert.equal(await p.evaluate(() => document.activeElement.id), 'c-rent')
    assert.equal(await text(p, '.head h2'), before, '只是點開不能改結果')
    for (let i = 0; i < 62; i++) await p.keyboard.press('ArrowLeft') /* 80,000 → 18,000 元 */
    await p.waitForTimeout(60)
    await still(p)
    assert.notEqual(await chosen(p, 'rent'), '不限')
    assert.match(await told(p), /份/, '有幾份租約符合')
    await p.keyboard.press('Escape')
    assert.equal(await p.locator('.drop').isVisible(), false)
    assert.equal(await p.evaluate(() => document.activeElement.id), 't-rent')
  }
  // 細節蓋在清單上，關掉回到原來那一列；換做法，分頁還停在算一算
  await first(p)
  assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H2')
  assert.equal(await p.evaluate(() => document.querySelector('.panel').inert), true)
  assert.deepEqual(await p.locator('.card [name=tab]').evaluateAll((l) => l.map((e) => e.value)), ['area', 'sum'])
  await set(p, 'tab', 'sum')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.card').isVisible(), false)
  assert.equal(await p.evaluate(() => document.activeElement === document.querySelector('.hits tbody button')), true)
  await p.locator('[name=own]:checked').focus()
  await p.keyboard.press('ArrowLeft')
  await arrives(p, '/buy-month')
  await set(p, 'own', 'rent')
  await first(p)
  assert.ok(await p.locator('.card [name=tab][value=sum]').isChecked())
  await p.locator('.card .x').click()
  // 清單照欄名排：按一下、再按反過來、第三下回到平常的
  {
    const names = () => p.locator('.hits tbody th').allInnerTexts()
    const was = await names()
    const at = []
    const th = p.locator('.hits thead th').nth(2)
    for (let i = 0; i < 2; i++) {
      await th.locator('button').click()
      const way = await th.getAttribute('aria-sort')
      const l = (await p.locator('.hits tbody tr td:nth-child(3)').allInnerTexts()).map(num).filter(Number.isFinite)
      at.push(way)
      assert.ok(l.length > 9 && l.every((v, i) => !i || (way === 'ascending' ? v >= l[i - 1] : v <= l[i - 1])), way + '：' + l)
    }
    assert.deepEqual(at.sort(), ['ascending', 'descending'])
    await th.locator('button').click()
    assert.deepEqual(await names(), was)
  }
  const mine = await text(p, '.tiles')
  await p.reload()
  await ready(p)
  assert.equal(await p.locator('[name=own]:checked').getAttribute('value'), 'rent')
  assert.equal(await p.locator('[name=mode]:checked').getAttribute('value'), 'month')
  assert.equal(await text(p, '.tiles'), mine)
  // 自己選的條件：回到首頁再換回來都還在；清掉就全部回到不限
  await p.locator('.bar > a').click()
  await p.locator('.gates a').first().click()
  await ready(p)
  await arrives(p, '/buy')
  await set(p, 'own', 'rent')
  await set(p, 'mode', 'month')
  assert.equal(await text(p, '.tiles'), mine)
  await p.locator('.wipe').click()
  assert.equal(await p.locator('.tile.on').count(), 0)
  assert.equal(await p.locator('.wipe:visible').count(), 0)
  assert.match(await text(p, '.head h2'), /^368 區$/)
  await done(p)
}
// 自己住：房子換成透天，條件的說法跟著換；資料不夠的畫斜線，點下去寫原因
{
  const p = await open('home')
  await opt(p, 'type', 'h')
  assert.equal(await p.evaluate(() => document.activeElement.name + document.activeElement.value), 'e-typeh')
  await dial(p, { years: 20 })
  assert.deepEqual(await p.locator('#c-years').evaluate((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-valuetext')]), [
    '買一間要幾年所得',
    '20 年以內'
  ])
  const drawn = (await seen(p)).filter((l) => l[4]).map((l) => l[0])
  assert.ok(drawn.length > 0)
  assert.equal(num((await text(p, '.note')).match(/\d+/)[0]), drawn.length)
  assert.match(await text(p, '.legend'), /資料不夠/)
  for (const k of [drawn[0], drawn.at(-1)]) {
    await p.evaluate(
      (k) => [...document.querySelectorAll('.t')].find((e) => e.t.c + e.t.t === k).dispatchEvent(new MouseEvent('click', { bubbles: true })),
      k
    )
    assert.match(await text(p, '.card .say'), /^地圖上畫斜線：.{6,}。$/)
  }
  await done(p)
}
console.log('換做法、條件、清單的勾都留得住')
// 4. 滾輪放大、點地圖選得到對的地方；沒有民宿的地方說清楚，換看月租
{
  const p = await open('buy-day')
  const middle = () =>
    p.evaluate(() => {
      const e = [...document.querySelectorAll('.t')].find((x) => x.t.c === '台北市' && x.t.t === '大安區')
      const b = e.getBoundingClientRect()
      return [b.x + b.width / 2, b.y + b.height / 2, b.width]
    })
  for (let i = 0; i < 12 && (await middle())[2] < 60; i++) {
    const [x, y] = await middle()
    await p.mouse.move(x, y)
    await p.mouse.wheel(0, -100)
    await p.waitForTimeout(60)
  }
  const [x, y] = await middle()
  await p.mouse.click(x, y)
  assert.equal(await text(p, '.card h2'), '台北市大安區')
  assert.match(await text(p, '.pane'), /地圖上沒有上色：沒有登記的民宿。[\s\S]*大安區沒有登記的民宿，全台北市也只有 1 家/)
  await p.locator('.swap:not(.into)').click()
  await arrives(p, '/buy-month')
  assert.equal(await text(p, '.card h2'), '台北市大安區')
  await done(p)
}
console.log('點地圖選得到對的地方')
// 5. 每一區、每一頁、每一個分頁都打得開，沒有 NaN、undefined
{
  let seen = 0
  for (const way of ['home', 'buy-day']) {
    const p = await open(way)
    const out = await p.evaluate(async () => {
      const bad = []
      let seen = 0
      const drawn = () =>
        new Promise((r) => {
          setTimeout(r)
        })
      const look = async (at) => {
        await drawn()
        seen++
        const s = document.querySelector('.card').innerText
        if (/NaN|undefined|null|Infinity/.test(s)) bad.push(at + s.slice(0, 80))
      }
      const press = async (name, value) => {
        const r = document.querySelector(`[name=${name}][value=${value}]`)
        if (r && !r.checked) {
          r.click()
          await drawn()
        }
      }
      for (const w of document.querySelector('[name=own]')
        ? [
            ['buy', 'any'],
            ['buy', 'day'],
            ['buy', 'month'],
            ['rent', 'any'],
            ['rent', 'day'],
            ['rent', 'month']
          ]
        : [null]) {
        if (w) {
          await press('own', w[0])
          await press('mode', w[1])
        }
        for (const e of document.querySelectorAll('.t')) {
          e.dispatchEvent(new MouseEvent('click', { bubbles: true }))
          if (!w) await look(e.t.t)
          else {
            await drawn()
            for (const k of w[1] === 'any' ? ['area'] : ['area', 'sum']) {
              await press('tab', k)
              await look(`${w} ${e.t.c}${e.t.t} ${k}`)
            }
          }
        }
        if (w) await press('tab', 'area')
        for (const v of ['e', 'p', 'h', 'ep', '']) {
          if (!document.querySelector('[name=e-type]')) {
            ;(document.querySelector('#t-type') ?? document.querySelector('#t-more')).click()
            await new Promise((r) => setTimeout(r, 30))
          }
          for (const x of ['', ...v]) document.querySelector(`[name=e-type][value="${x}"]`).click()
          if (v)
            for (const e of [...document.querySelectorAll('.t')].filter((_, i) => i % 3 === 0)) {
              e.dispatchEvent(new MouseEvent('click', { bubbles: true }))
              await look(`${w} ${v} ${e.t.c}${e.t.t}`)
            }
        }
      }
      return { bad: bad.slice(0, 10), seen }
    })
    assert.deepEqual(out.bad, [])
    seen += out.seen
    await done(p)
  }
  console.log(seen, '張卡片都沒有壞掉的數字')
}
// 6. 讀不到資料要說；找不到的網址是 404；標頭在
{
  const c = await browser.newContext()
  const p = await c.newPage()
  await p.route('**/towns.json', (r) => r.abort())
  await p.goto(BASE + '/')
  await p.waitForFunction(
    () => /沒有載入/.test(document.querySelector('.head h2').textContent) && /沒有載入/.test(document.querySelector('.sum p').textContent)
  )
  await c.close()
}
// 兩個站各有自己的頁、連到對方；另一站的頁和打錯的是 404
for (const [site, base] of Object.entries(on)) {
  const r = await fetch(base + { home: '/rent-day', rent: '/new-taipei/banqiao' }[site])
  const front = await fetch(base + '/')
  const h = front.headers
  const html = await front.text()
  const other = site === 'home' ? 'rent' : 'home'
  const to = SITES[other]
  const bar = html.match(/<header[\s\S]*?<\/header>/)[0].replace(/<!--.*?-->|<\/?span[^>]*>/g, '')
  assert.match(bar, new RegExp(`<a [^>]*href="/"[^>]*>${SITES[site].name}</a>`))
  assert.match(bar, new RegExp(`<a [^>]*href="${HOST[other]}/"[^>]*>${to.ask}${to.name}</a>`))
  assert.doesNotMatch(html, /安盈選房|\{\{/)
  assert.equal(r.status, 404)
  assert.match(await r.text(), /找不到這一頁/)
  assert.equal(h.get('x-robots-tag'), 'noindex')
  assert.match(h.get('content-security-policy'), /default-src 'none'/)
  assert.equal(h.get('set-cookie'), null)
}
for (const f of ['/rules', '/attractions', '/visitors.json']) assert.equal((await fetch(on.home + f)).status, 404, '安盈選家不該有 ' + f)
// 7. 手機：地圖從頭到尾都佔大半，點哪個條件就只調哪個，返回鍵一次退一層
const PHONE = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true } // iPhone 的 Safari 扣掉網址列和工具列
{
  const map = (p) =>
    p.evaluate(() => {
      const m = document.querySelector('.map').getBoundingClientRect()
      const b = [...document.querySelectorAll('.tune, .spot')].find((x) => x.offsetHeight).getBoundingClientRect()
      return (b.left > m.left + 9 ? m.height : b.top - m.top) / innerHeight
    })
  const spot = (p) => p.locator('.spot h2').innerText()
  const count = told
  const drag = (p, v) =>
    p
      .locator('.edit input[type=range]')
      .evaluate((i, v) => {
        i.value = v === 'loose' ? (i.className === 'max' ? i.max : i.min) : v
        i.dispatchEvent(new Event('input', { bubbles: true }))
      }, v)
      .then(() => p.waitForTimeout(80))
  const label = (p, name) =>
    p
      .locator('.names text', { hasText: new RegExp('^' + name) })
      .first()
      .boundingBox()
      .then((b) => [b.x + b.width / 2, b.y + b.height / 2])
  const shown = (p) =>
    p.evaluate(() => [...document.querySelectorAll('.map, .tune, .spot')].map((e) => e.innerText ?? '').join('')).then((t) => t.replace(/\s/g, ''))
  for (const [way, size, least] of [
    ['home', [390, 664], 0.7],
    ['home', [375, 553], 0.65],
    ['buy-any', [320, 568], 0.65],
    ['buy-day', [390, 664], 0.7],
    ['buy-month', [375, 553], 0.65],
    ['rent-day', [320, 568], 0.65],
    ['rent-month', [390, 664], 0.7]
  ]) {
    const p = await open(way, { ...PHONE, viewport: { width: size[0], height: size[1] } })
    const hits = await count(p)
    assert.ok((await map(p)) >= least, `${way} 地圖只有 ${await map(p)}`)
    assert.doesNotMatch(await shown(p), /。/, `${way} 地圖畫面上有句子`)
    await every(p, async (id) => {
      if (await p.locator('#' + id).getAttribute('aria-expanded')) assert.equal(await p.locator('.tile[aria-expanded=true]').getAttribute('id'), id)
      if (!FILTERS.has(id.slice(2))) assert.equal(await count(p), hits, `${way} ${id} 只是點開不能改結果`)
      assert.ok((await map(p)) >= 0.65, `${way} 打開 ${id}，地圖只有 ${await map(p)}`)
      assert.equal(
        await p.evaluate(() => document.querySelector('.body').scrollTop + document.querySelector('.app').scrollTop + scrollY),
        0,
        `${way} ${id} 整頁被捲走`
      )
      assert.doesNotMatch(await shown(p), /。/, `${way} ${id} 有句子`)
    })
    await done(p)
  }
  const p = await open('home', PHONE)
  const pop = (t) => one((t.n / t.a[0] - 1) * 100)
  const sum = (l, some = true) => sums(l, total(l.map(salesOf)), some)
  const says = () => p.locator('.say b').textContent()
  assert.equal(await count(p), sum(live, false))
  await into(p, 'people')
  assert.equal(await p.locator('.tile[aria-expanded=true]').getAttribute('id'), 't-years')
  await p.locator('#t-pop').click()
  await drag(p, 0)
  await p.locator('#t-years').click()
  await drag(p, 15)
  assert.equal(await says(), '15 年以內')
  assert.equal(await count(p), sum(live.filter((t) => top(years(t), 15) && pop(t) >= 0)))
  await drag(p, 'loose')
  assert.equal(await says(), '不限')
  assert.equal(await count(p), sum(live.filter((t) => pop(t) >= 0)))
  await p.locator('#t-pop').click()
  await drag(p, 'loose')
  assert.equal(await count(p), sum(live, false)) // 全部不限就是全部的地方
  await drag(p, 0)
  await p.locator('#t-years').click()
  await drag(p, 20)
  await p.waitForTimeout(600)
  const all = live.filter((t) => top(years(t), 20) && pop(t) >= 0)
  const town = all.filter((t) => t.c === '桃園市')
  assert.match(await p.locator('.names text', { hasText: '桃園' }).textContent(), new RegExp(`^桃園${big(total(town.map(salesOf)))}$`))
  await p.touchscreen.tap(...(await label(p, '桃園')))
  await p.waitForTimeout(500)
  assert.ok(await p.locator('.all').isVisible())
  await p.touchscreen.tap(...(await label(p, '桃園區')))
  assert.equal(await spot(p), '桃園市桃園區')
  assert.equal(
    await text(p, '.spot small >> nth=0'),
    `${town.sort((a, b) => years(a) - years(b)).findIndex((t) => t.t === '桃園區') + 1}／${town.length}`
  )
  assert.match(await text(p, '.facts'), new RegExp(years(town.find((t) => t.t === '桃園區')).toFixed(1)))
  assert.ok((await map(p)) >= 0.65)
  await p.reload()
  await ready(p)
  assert.equal(await spot(p), '桃園市桃園區') // 重新整理還在同一個地方
  await p.locator('.more-of:not(.into)').click()
  assert.equal(await text(p, '.card h2'), '桃園市桃園區')
  assert.equal(await p.evaluate(() => document.querySelector('.map').inert), true)
  await p.goBack()
  assert.equal(await p.locator('.card').isVisible(), false)
  assert.equal(await spot(p), '桃園市桃園區')
  await p.goBack()
  assert.equal(await p.locator('.spot').isVisible(), false)
  assert.ok(await p.locator('.tune').isVisible())
  await p.locator('.all').click()
  await p.waitForTimeout(500)
  assert.equal(await p.locator('.all').isVisible(), false)
  await list(p)
  assert.equal(await p.evaluate(() => document.querySelector('.map').inert), false, '清單拉開一半，地圖還能用')
  assert.equal(await p.locator('.hits tbody tr').count(), Math.min(60, all.length))
  await p.locator('.hits tbody button').nth(2).click()
  await p.waitForTimeout(400)
  assert.equal(await text(p, '.spot small >> nth=0'), `3／${all.length}`)
  const third = await spot(p)
  await p.locator('.step').nth(1).click()
  assert.notEqual(await spot(p), third)
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), '下一個地方')
  await p.locator('.step').nth(0).click()
  assert.equal(await spot(p), third)
  await p.locator('.spot .x').click()
  await p.waitForTimeout(100)
  assert.ok(await p.locator('.tune').isVisible())
  await list(p)
  await p.setViewportSize({ width: 1440, height: 900 })
  await p.waitForTimeout(100)
  assert.equal(await p.locator('.tile.on').count(), 1)
  assert.ok(await p.locator('.zoom').isVisible())
  assert.equal(await p.evaluate(() => document.querySelector('.map').inert), false)
  await done(p)
}
{
  const p = await open('buy-day', PHONE)
  await p.locator('#t-own').click()
  await p.locator('.edit label', { hasText: '當二房東' }).click()
  await arrives(p, '/rent-day')
  await p.locator('#t-mode').click()
  await p.locator('.brief').click()
  await p.waitForURL('**/rules#day')
  assert.ok((await text(p, '.doc')).includes(WAYS['rent-day'].rule))
  assert.match(await text(p, '.doc'), /10 萬到 100 萬元/)
  await p.goBack()
  await ready(p)
  await arrives(p, '/rent-day')
  assert.equal(await p.locator('.tile[aria-expanded=true]').getAttribute('id'), 't-mode')
  await p.locator('#t-rent').click()
  assert.deepEqual(await p.locator('.ends span').allTextContents(), ['10,000 元', '80,000 元以上']) // 長尾收在最後一格
  await p.locator('.legend [href="#credits"]').click()
  assert.match(await text(p, '.src'), /政府資料開放授權條款/)
  const [h, top] = await p.evaluate(() => ['#credits', '.scroll'].map((s) => document.querySelector(s).getBoundingClientRect().top))
  assert.ok(h >= top && h < top + 200, '要停在來源清單')
  await arrives(p, '/rent-day')
  await p.goBack()
  await list(p)
  await first(p)
  await p.locator('.more-of:not(.into)').click()
  for (let i = 0; i < 20 && !(await p.locator('.swap:not(.into)').count()); i++) {
    await p.goBack()
    await p.locator('.step').nth(1).click()
    await p.locator('.more-of:not(.into)').click()
  }
  const town = await text(p, '.card h2') // 找一個也有月租行情的
  await p.locator('.swap:not(.into)').click()
  await arrives(p, '/rent-month')
  assert.equal(await text(p, '.card h2'), town)
  await p.goBack()
  assert.equal(await p.locator('.spot h2').innerText(), town)
  await arrives(p, '/rent-month')
  await p.setViewportSize({ width: 750, height: 330 })
  await p.waitForTimeout(100)
  assert.ok(
    await p.evaluate(() => {
      const m = document.querySelector('.map').getBoundingClientRect()
      const s = document.querySelector('.spot').getBoundingClientRect()
      return s.left >= m.right - 1 && m.height > 270 && document.documentElement.scrollHeight <= innerHeight
    })
  )
  await done(p)
}
// 連點兩下：全台拉近縣市、縣市裡走進那一區、一區裡拉近點的那裡，都放在看得到的正中間；兩指一起移動，地圖跟著走、不放大
{
  const p = await open('home', PHONE)
  const view = () =>
    p.evaluate(() => {
      const v = document.querySelector('.land').getAttribute('viewBox').split(' ').map(Number)
      const m = document.querySelector('.map').getBoundingClientRect()
      const b = [...document.querySelectorAll('.tune, .spot')].find((x) => x.offsetHeight).getBoundingClientRect()
      const k = v[2] / m.width
      return {
        x: v[0],
        y: v[1],
        k,
        left: m.left,
        top: m.top,
        mid: [m.width / 2, (b.top - m.top + (document.querySelector('.map').classList.contains('in') ? 52 : 0) - 20) / 2]
      }
    }) // 一區裡上面有一排按鈕，底下有一行圖例，正中間要扣掉
  const label = (name) =>
    p
      .locator('.names text', { hasText: new RegExp('^' + name) })
      .first()
      .boundingBox()
      .then((b) => [b.x + b.width / 2, b.y + b.height / 2])
  const twice = async ([x, y]) => {
    await p.touchscreen.tap(x, y)
    await p.waitForTimeout(90)
    await p.touchscreen.tap(x, y)
    await p.waitForTimeout(900)
  }
  const off = (v, x, y) => Math.hypot((x - v.x) / v.k - v.mid[0], (y - v.y) / v.k - v.mid[1])
  const whole = (await view()).k
  await twice(await label('台中'))
  await arrives(p, '/')
  assert.ok((await view()).k < whole * 0.4)
  assert.equal(await p.locator('.spot').isVisible(), false, '第二下不能點到飛過去的鄉鎮')
  await twice(await label('豐原區'))
  await p.waitForFunction(() => location.pathname === '/taichung/fengyuan')
  await p.waitForTimeout(700)
  const { box } = await p.evaluate(() => fetch('/blocks/taichung-fengyuan.json').then((r) => r.json()))
  const at = await view()
  assert.ok(off(at, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2) < 40, '豐原區不在正中間')
  const [x, y] = [120, 330]
  const wx = at.x + (x - at.left) * at.k
  const wy = at.y + (y - at.top) * at.k
  await twice([x, y])
  const now = await view()
  assert.ok(Math.abs(at.k / now.k - 2) < 0.01)
  assert.ok(off(now, wx, wy) < 12, '點的地方不在正中間')
  const cdp = await p.context().newCDPSession(p)
  const two = (type, dx) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        type === 'touchEnd'
          ? []
          : [
              [140 + dx, 300],
              [260 + dx, 300]
            ].map(([x, y], id) => ({ x, y, id }))
    })
  await two('touchStart', 0)
  for (let i = 1; i <= 12; i++) {
    await two('touchMove', i * 5)
    await p.waitForTimeout(20)
  }
  await two('touchEnd')
  await p.waitForTimeout(200)
  const moved = await view()
  assert.ok(Math.abs(moved.k / now.k - 1) < 0.02)
  assert.ok(Math.abs((now.x - moved.x) / now.k - 60) < 8, `兩指移動 60，地圖動了 ${(now.x - moved.x) / now.k}`)
  await p.goto(p.url().replace(/\/taichung.*/, '/'))
  await ready(p)
  await done(p)
}
// 電腦點一個社區，地圖上馬上標出是哪一個
{
  const p = await open('/taipei/daan')
  const ink = () => p.evaluate(() => document.querySelector('.map > canvas').toDataURL())
  const g = (await blocks(town('台北市大安區'))).list.reduce((a, b) => (b.s.length > a.s.length ? b : a))
  const hit = () =>
    p.evaluate(({ x, z }) => {
      const l = document.querySelector('.land')
      const [a, b, w] = l.getAttribute('viewBox').split(' ').map(Number)
      const m = l.getBoundingClientRect()
      const k = w / m.width
      return [m.left + (x - a) / k, m.top + (z - b) / k]
    }, g)
  let before
  for (let i = 0; i < 6 && !(await p.locator('.card').isVisible()); i++) {
    before = await ink()
    await p.mouse.click(...(await hit()))
    await p.waitForTimeout(700)
  }
  /* 合在一起的先放大 */ await p.locator('.card h2').waitFor()
  await p.waitForTimeout(300)
  assert.notEqual(await ink(), before)
  await done(p)
}
console.log('手機：地圖佔六成五以上，點條件、放大、連點兩下、換地方、返回鍵都對')
// 8. 第二層選社區：清單拿那一區的檔另外算一次；走進去、選一個、返回、前進、重新整理
const inPhone = (p) =>
  p.evaluate(() => {
    const m = document.querySelector('.map').getBoundingClientRect()
    const b = [...document.querySelectorAll('.tune, .spot')].find((x) => x.offsetHeight).getBoundingClientRect()
    return (b.top - m.top) / innerHeight
  })
// 一個點到一塊範圍或一段路幾公尺：每一邊上隔 2 公尺量一點，在範圍裡是 0
const gap = (x, z, l, closed = true) => {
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
{
  let n = 0
  let blank = []
  for (const t of live) {
    if (!t.s[1]) {
      blank.push(t.t)
      continue
    }
    n++
  }
  assert.ok(n >= 270, `有社區的只有 ${n} 區`)
  console.log(n, '區有社區，沒有的', blank.length)
}
for (const [name, size] of [
  ['新北市板橋區', [390, 664]],
  ['桃園市中壢區', [375, 553]],
  ['金門縣金城鎮', [320, 568]],
  ['高雄市左營區', null]
]) {
  const t = town(name)
  const d = await blocks(t)
  const p = await open('/' + t.s[0], size ? { ...PHONE, viewport: { width: size[0], height: size[1] } } : {})
  const now = async () => {
    await p.waitForTimeout(480)
    return num((await p.locator('.app [role=status]').textContent()).match(/([\d,]+) 筆/)[1])
  } // 念給讀屏器聽的那一句有完整的筆數
  const hits = (max, old, beds) =>
    total(
      d.list
        .filter((g) => g.y && Math.max(0, 2026 - +g.y.slice(0, 4)) <= old)
        .map((g) => g.s.filter((s) => s[4] <= max && (!beds || beds.includes(s[3]))).length)
    )
  assert.equal(await text(p, 'h1'), `${t.t}，選哪個社區？`)
  await titled(p, new RegExp(`^${name}，選哪個社區？`))
  assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), `${HOST.home}/${t.s[0]}`)
  assert.equal(await now(), t.s[2], name + '一開始不篩')
  // 離殯葬設施走路 5 分鐘外（一分鐘是直線 80÷1.3 公尺，五分鐘是 308 公尺）：差 10 公尺以內的兩邊都算對
  {
    const away = (g) => Math.min(...d.poi.tomb.map(([, x, z, l]) => (l ? gap(g.x, g.z, l) : Math.hypot(x - g.x, z - g.z) * 100)))
    const far = d.list.map((g) => [away(g), g.s.length])
    const some = (m) => [(m * 80) / 1.3 + 6, (m * 80) / 1.3 - 6].map((v) => total(far.filter((o) => o[0] >= v).map((o) => o[1])))
    const [least, most] = some(5)
    if (size) {
      await into(p, 'far')
      assert.equal(await p.locator('.tile[aria-expanded=true]').count(), 0)
      assert.equal(await now(), t.s[2], '走進一組不能改結果')
      await p.locator('#t-tomb').click()
      const [a, b] = some(6)
      const six = await now()
      assert.ok(six >= a && six <= b, `${name} 打開就是 6 分鐘外 ${six}，應該在 ${a}～${b}`)
      await p.locator('#t-tomb').click()
      assert.equal(await now(), t.s[2], '沒動過，再點一下要拿掉')
      await p.locator('#t-tomb').click()
      await p.locator('.edit input[type=range]').evaluate((i) => {
        i.value = 5
        i.dispatchEvent(new Event('input', { bubbles: true }))
      })
    } else {
      await dial(p, { tomb: 5 })
    }
    await p.waitForTimeout(150)
    const n = await now()
    assert.ok(n >= least && n <= most, `${name} 離殯葬設施走路 5 分鐘外 ${n}，應該在 ${least}～${most}`)
    if (size) {
      assert.ok((await inPhone(p)) >= 0.65)
      await p.locator('.edit input[type=range]').evaluate((i) => {
        i.value = 0
        i.dispatchEvent(new Event('input', { bubbles: true }))
      })
      await p.locator('.out').click()
    } else await p.locator('#a-tomb').click()
  }
  if (size) {
    assert.ok((await inPhone(p)) >= 0.65, `${name} 地圖只有 ${await inPhone(p)}`)
    assert.doesNotMatch(await p.evaluate(() => [...document.querySelectorAll('.map, .tune')].map((e) => e.innerText).join('')), /。/)
    await p.locator('#t-age').click()
    await p.locator('.edit input[type=range]').evaluate((i) => {
      i.value = 10
      i.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await p.waitForTimeout(150)
    assert.equal(await now(), hits(Infinity, 10), name + '十年內')
    await p.locator('#t-total').click()
    await p.locator('.edit input[type=range]').evaluate((i) => {
      i.value = i.stops.indexOf(1000)
      i.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await p.waitForTimeout(150)
    assert.equal(await now(), hits(1000, 10), name + '十年內、一千萬以下')
  } else {
    await dial(p, { total: 1500, age: 30 })
    assert.equal(await now(), hits(1500, 30), name)
    await tap(p, 'beds')
    for (const v of ['2', '3']) await plus(p, v, 'beds')
    assert.equal(await now(), hits(1500, 30, [2, 3]), name + ' 2、3 房')
  }
  await done(p)
}
{
  const t = town('新北市板橋區')
  const p = await open('home', PHONE)
  const spot = () => p.locator('.spot h2').innerText()
  const tap = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('.t')].find((e) => e.t.c + e.t.t === '新北市板橋區').dispatchEvent(new MouseEvent('click', { bubbles: true }))
    )
  await tap()
  await p.waitForTimeout(500)
  if (!(await p.locator('.spot .into').count())) {
    await tap()
    await p.waitForTimeout(500)
  }
  await p.locator('.spot .into').click()
  await p.waitForFunction(() => location.pathname !== '/' && /\d/.test(document.querySelector('.sum p').textContent))
  await arrives(p, '/' + t.s[0])
  await list(p)
  const top1 = await p
    .locator('.hits tbody button')
    .nth(1)
    .evaluate((b) => b.firstChild.textContent)
  await p.locator('.hits tbody button').nth(1).click()
  await p.waitForTimeout(400)
  assert.equal(await spot(), top1)
  await p.locator('.more-of:not(.into)').click()
  await p.waitForTimeout(250)
  assert.equal(await text(p, '.card h2'), top1)
  assert.ok((await p.locator('.deals tbody tr').count()) > 0)
  {
    const d = await blocks(t)
    const i = d.list.findIndex((g) => (g.nm ?? g.a) === top1)
    const w = d.walk.mrt
    assert.match(await text(p, '.pane'), new RegExp(`捷\\n${w.n[w.i[i]]}\\n${w.m[i]} 分鐘`), '走到捷運幾分鐘')
    assert.doesNotMatch((await p.locator('.nearby').allInnerTexts()).join(''), /公尺/)
  }
  await p.goBack()
  await p.waitForTimeout(200)
  await p.reload()
  await ready(p)
  await p.waitForTimeout(300)
  assert.equal(await spot(), top1)
  for (let i = 0; i < 4 && path(p) !== '/'; i++) {
    await p.goBack()
    await p.waitForTimeout(500)
  }
  await arrives(p, '/')
  await titled(p, titleOf('home'))
  await p.goForward()
  await p.waitForFunction(() => location.pathname !== '/' && /社區/.test(document.title))
  await p.waitForTimeout(500)
  await p.locator('.back').click()
  await p.waitForTimeout(400)
  await arrives(p, '/')
  await done(p)
}
// 二房東走進一區是租金地圖：不分區，畫面上看得到的門牌都算。另外算：量出畫面是哪一塊，每一區的租約檔一份一份數（樓層有電梯、沒電梯各選各的，一起算；一層 3 戶以上的可以拿掉）
const windowOf = (p) =>
  p.evaluate(() => {
    const m = document.querySelector('.map').getBoundingClientRect()
    const l = document.querySelector('.tune').getBoundingClientRect()
    const [x, y, w] = document.querySelector('.land').getAttribute('viewBox').split(' ').map(Number)
    const k = w / m.width
    const h = innerWidth < 768 && l.width ? l.top - m.top : m.height
    return [x, y, x + w, y + h * k, k]
  })
const doorsIn = async ([x, y, r, b]) => {
  const out = []
  for (const t of letting)
    if (!isle(t) && t.s[5])
      if (t.x[0] > x - 400 && t.x[0] < r + 400 && t.x[1] > y - 400 && t.x[1] < b + 400) /* 中心點離畫面 40 公里內的才讀 */ {
        const f = files.get(t) ?? files.set(t, (await leases(t)).list).get(t)
        out.push(...f.filter((g) => g.x > x && g.x < r && g.z > y && g.z < b).map((g) => ({ ...g, t: t.t })))
      }
  return out
}
const files = new Map()
const pickL = (l, { kind = 0, rent = Infinity, lift = 20, stairs = 6, crowd, type, beds, org } = {}) =>
  l
    .filter((g) => (!type || type.includes(g.k)) && !(crowd && g.c) && (org === undefined || g.org === org))
    .map((g) => ({
      ...g,
      s: g.s.filter((s) => {
        const [cap, most] = g.k === 'e' ? [lift, 20] : [stairs, 6]
        const low = typeof s[1] === 'number' ? s[1] : s[1].startsWith('地下') ? 0 : 99
        return (
          s[5] === kind && s[4] <= rent && (cap === most || (cap > 0 && (g.k === 'h' || low <= cap))) && (!beds || beds.includes(Math.min(4, s[3])))
        )
      })
    }))
    .filter((g) => g.s.length)
const sheets = (l) => total(l.map((g) => g.s.length))
const fair = (l) => {
  const n = sheets(l)
  return n < 10 || l.some((g) => g.s.length * 3 >= n) ? null : Math.round(mid(l.flatMap((g) => g.s.map((s) => s[4]))))
} // 不到 10 份、或同一個門牌占三分之一以上，不寫
for (const size of [null, PHONE]) {
  const t = town('台北市士林區')
  const p = await open(`/rent-month?at=${t.s[0]}`, size ?? {})
  const now = async () => {
    await p.waitForTimeout(600)
    return num((await p.locator('.app [role=status]').textContent()).match(/([\d,]+) 份租約/)[1])
  }
  await p.waitForLoadState('networkidle')
  const box = await windowOf(p)
  const all = await doorsIn(box)
  const want = (o) => sheets(pickL(all, o))
  const pull = async (k, v) => {
    if (!size) return dial(p, { [k]: v })
    if (['lift', 'stairs'].includes(k)) {
      if (!(await p.locator('.out').count())) await p.locator('#t-floors').click()
    } else if (await p.locator('.out').count()) await p.locator('.out').click()
    const b = p.locator('#t-' + k)
    if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
    await p.locator('.edit input[type=range]').evaluate((i, v) => {
      i.value = v
      i.dispatchEvent(new Event('input', { bubbles: true }))
    }, v)
  }
  assert.equal(await text(p, 'h1').catch(() => p.locator('h1').textContent()), '士林區附近，月租多少？')
  assert.equal(await now(), want(), '畫面上每一區的租約都算到')
  assert.ok(new Set(all.map((g) => g.t)).size > 2, '隔壁區也要在')
  assert.equal(await p.locator('#t-total, #t-unit, #t-span').count(), 0, '二房東不比房價')
  assert.ok(!(await p.locator('.fetch').count()), '租金地圖沒有下載整個城市')
  await pull('stairs', 4)
  assert.equal(await now(), want({ stairs: 4 }), '有電梯，或沒電梯 4 樓以下')
  await pull('lift', 10)
  assert.equal(await now(), want({ lift: 10, stairs: 4 }))
  await pull('stairs', 0)
  assert.equal(await now(), want({ lift: 10, stairs: 0 }))
  await pull('lift', 0)
  assert.equal(await now(), 0)
  await pull('lift', 20)
  if (size) {
    assert.equal(await text(p, '.say b'), '不限')
    assert.deepEqual(await p.locator('.ends span').allTextContents(), ['不要', '不限'])
    assert.ok((await inPhone(p)) >= 0.65)
    await p.locator('.out').click()
  }
  await pull('stairs', 4)
  assert.match(
    await p
      .locator('#t-floors')
      .textContent()
      .catch(() => ''),
    size ? /^$|沒電梯/ : /樓層\s*沒電梯/
  )
  if (size) await p.locator('.out').click()
  await opt(p, 'crowd', '1')
  assert.equal(await now(), want({ stairs: 4, crowd: true }), '排除 3 戶以上')
  assert.ok(want({ stairs: 4, crowd: true }) < want({ stairs: 4 }))
  await opt(p, 'crowd', '')
  await pull('stairs', 6)
  if (size) await p.locator('.out').click()
  await pull('rent', 25000)
  assert.equal(await now(), want({ rent: 25000 }), '月租')
  await opt(p, 'kind', '2')
  assert.equal(await now(), want({ kind: 2 }), '整層換成分租，月租回到不限')
  await pull('rent', 9000)
  await opt(p, 'kind', '3')
  assert.equal(await now(), want({ kind: 3, rent: 9000 }), '分租之間換，月租留著')
  assert.equal(await p.locator('#t-beds').count(), 0, '分租的寫的是整戶有幾房，不能選')
  await opt(p, 'kind', '0')
  assert.equal(await now(), want())
  if (size) {
    assert.doesNotMatch(await p.evaluate(() => [...document.querySelectorAll('.map, .tune')].map((e) => e.innerText).join('')), /。/)
    await p.locator('#t-kind').click()
    await p.waitForTimeout(300)
    await list(p)
    await p.waitForTimeout(400)
    assert.equal(num((await told(p)).match(/[\d,]+/)[0]), want(), '打開清單，份數不能變')
  }
  // 拉遠的清單一列是一區，月租跟圈圈同一個規則；點一列飛過去，換成一個門牌一列
  const rowsOf = () =>
    p
      .locator('.hits tbody tr')
      .evaluateAll((l) => l.map((r) => [r.querySelector('button').firstChild.textContent, ...[...r.cells].slice(1).map((c) => c.textContent)]))
  const by = Map.groupBy(pickL(all), (g) => g.t)
  const seenRows = await rowsOf()
  assert.equal(seenRows.length, by.size)
  for (const [name, rent, , n] of seenRows) {
    const l = by.get(name)
    const m = fair(l)
    assert.equal(num(n), sheets(l), name)
    assert.equal(rent, m === null ? '－' : int(m), name + '的月租')
  }
  await p.locator('.hits tbody button', { hasText: '士林區' }).first().click()
  await p.waitForTimeout(1200)
  await p.waitForLoadState('networkidle')
  if (size && !(await p.locator('.body.pulled').count())) await list(p)
  await p.waitForTimeout(500)
  const close = await rowsOf()
  assert.ok(close.length > 5 && close.every((r) => !r[0].endsWith('區')), '近了一列是一個門牌')
  {
    const near = pickL((await leases(t)).list)
    const g = near.find((g) => (g.nm ?? g.a) === close[0][0] && sheets([g]) === num(close[0][3]))
    if (g) assert.equal(close[0][1], int(Math.round(mid(g.s.map((s) => s[4])))))
  }
  await first(p)
  await p.waitForTimeout(900)
  const who = await text(p, size ? '.spot h2' : '.card h2')
  if (size) {
    await p.reload()
    await ready(p)
    await p.waitForTimeout(1800)
    assert.equal(await text(p, '.spot h2'), who)
    assert.doesNotMatch(await text(p, '.spot'), /不符合/, '重新整理，選著的還在清單裡')
    await p.locator('.more-of:not(.into)').click()
    await p.waitForTimeout(300)
  }
  assert.match(await text(p, '.pane'), /份整層租約[\s\S]*月租不含車位/)
  assert.doesNotMatch(await text(p, '.card'), /NaN|undefined|null|一層一戶/)
  if (!size) {
    await p
      .locator('.card .x')
      .click()
      .catch(() => {})
    await p.goto(`${on.rent}/rent-month?at=${t.s[0]}`)
    await ready(p)
    await set(p, 'own', 'buy')
    await p.waitForFunction(() => document.querySelector('#t-total'))
    await p.waitForTimeout(600)
    const d = await blocks(t, 'rent')
    const said = async () => (await p.locator('.app [role=status]').textContent()).match(/[\d,]+(?= 個社區|\s?筆)/g).map(num)
    const sales = (is) => {
      const l = d.list.filter(is)
      return [l.length, total(l.map((g) => g.s.length))]
    }
    assert.deepEqual(
      await said(),
      sales(() => true),
      '換成自己買，看的是成交'
    )
    assert.equal(await p.locator('#t-floors, #t-crowd, #t-kind, #t-rent').count(), 0)
    await opt(p, 'type', 'd')
    await p.waitForTimeout(500)
    assert.deepEqual(
      await said(),
      sales((g) => g.gap >= 15)
    )
    await opt(p, 'type', 'e')
    await plus(p, 'p')
    await p.waitForTimeout(500)
    assert.deepEqual(
      await said(),
      sales((g) => 'ep'.includes(g.k)),
      '電梯大樓和公寓'
    )
    await opt(p, 'type', '')
  }
  await done(p)
}
// 租約的檔：抽三區，欄位都對、份數跟全國那一份寫的一樣；離得近的沒有社區抄，走路幾分鐘也不能比直線短。金門的街道在自己的檔裡，沒有租約的區看得到週邊
{
  let n = 0
  for (const name of ['台北市萬華區', '台中市西屯區', '花蓮縣花蓮市']) {
    const t = town(name)
    const d = await leases(t)
    assert.equal(d.lease, 1)
    assert.equal(total(d.list.map((g) => g.s.length)), letting[live.indexOf(t)].s[5], name)
    assert.ok(!d.road, '街道從 base/ 讀')
    d.list.forEach((g, i) => {
      n++
      assert.ok(
        g.a &&
          'eph'.includes(g.k) &&
          g.s.length &&
          g.s.every(
            ([m, f, size, beds, rent, kind]) =>
              m >= 24 && m <= 36 && f !== undefined && size > 0 && beds >= 0 && rent > 0 && [0, 1, 2, 3].includes(kind)
          ),
        JSON.stringify(g)
      )
      const w = d.walk.mrt
      const m = w?.m[i]
      if (m && m <= 25 && d.poi.mrt)
        assert.ok(
          m * 80 >= Math.min(...d.poi.mrt.map(([, x, z]) => Math.hypot(x - g.x, z - g.z) * 100)) - 400,
          `${name} ${g.a} 走到捷運 ${m} 分鐘比直線短`
        )
    })
  }
  console.log(n, '個有租約的門牌，檔案都對')
  for (const [name, say] of [
    ['金門縣金城鎮', /份租約/],
    ['宜蘭縣羅東鎮', /只看得到週邊/]
  ]) {
    const p = await open(`/rent-month?at=${town(name).s[0]}`, PHONE)
    assert.match(await text(p, '.sum'), say)
    assert.ok((await inPhone(p)) >= 0.65)
    assert.ok(
      await p.evaluate(() => {
        const c = document.querySelector('.streets canvas:last-child')
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        const s = new Set()
        for (let i = 0; i < d.length; i += 400) s.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])
        return s.size > 8
      }),
      name + '的街道沒有畫'
    )
    await done(p)
  }
}
// 坪數看權狀還是室內：選區、走進一區、清單、細節都照選的那一種，換一種時拉好的數字留著，清掉會回到權狀；租約只有一種
{
  const p = await open('home')
  const all = async (i, name) => {
    await still(p)
    await p.waitForTimeout(200)
    const n = new Map((await seen(p)).map(([k, , n]) => [k, n]))
    for (const t of SAMPLE)
      assert.equal(
        n.get(t.c + t.t),
        cnt(t, (s) => s[i] >= 25),
        t.t + name
      )
  }
  await dial(p, { size: 25 })
  await all(7, '權狀')
  await opt(p, 'inner', '1')
  await all(8, '室內')
  assert.equal(await p.locator('#c-size').inputValue(), '25')
  await p.keyboard.press('Escape')
  assert.match(await p.locator('#t-size').innerText(), /室內坪數\s*25 坪以上/)
  await p.locator('.wipe').click()
  await unfold(p, 'size')
  assert.ok(await p.locator('[name=e-inner][value=""]').isChecked())
  assert.equal(await p.locator('#c-size').inputValue(), '8')
  await done(p)
}
for (const [name, o] of [
  ['新北市板橋區', {}],
  ['台北市大安區', PHONE],
  ['台東縣台東市', { ...PHONE, viewport: { width: 320, height: 568 } }]
]) {
  const t = town(name)
  const d = await blocks(t)
  const p = await open('/' + t.s[0], o)
  const now = async () => {
    await p.waitForTimeout(480)
    return num((await p.locator('.app [role=status]').textContent()).match(/([\d,]+) 筆/)[1])
  }
  const big = (i) => total(d.list.map((g) => g.s.filter((s) => s[i] >= 25).length))
  const mid = (g) => {
    const l = g.s.filter((s) => s[8] >= 25)
    const k = l.filter((s) => s.length > 10)
    const a = (k.length ? k : l).sort((a, b) => a[8] - b[8])
    return a[(a.length - 1) >> 1]
  }
  await dial(p, { size: 25 })
  assert.equal(await now(), big(2), name + '權狀')
  await opt(p, 'inner', '1')
  assert.equal(await now(), big(8), name + '室內')
  assert.ok(big(8) > 0 && big(8) < big(2))
  if (o.viewport) {
    assert.ok((await inPhone(p)) >= 0.65, `${name} 地圖只有 ${await inPhone(p)}`)
    await list(p)
  }
  assert.match(await p.locator('.hits thead th').last().innerText(), /室內\s*（坪）/)
  const same = Map.groupBy(d.list, (g) => g.nm ?? g.a)
  const rows = (
    await p.locator('.hits tbody tr').evaluateAll((l) => l.map((r) => [r.querySelector('button').firstChild.textContent, +r.cells[3].textContent]))
  ).filter(([n]) => same.get(n)?.length === 1)
  assert.ok(rows.length > 20)
  for (const [n, v] of rows) assert.equal(v, mid(same.get(n)[0])[8], name + n)
  const g = same.get(rows[0][0])[0]
  await p.locator('.hits tbody button', { hasText: rows[0][0] }).first().click()
  await p.waitForTimeout(700)
  if (o.viewport) {
    await p.locator('.more-of').first().click()
    await p.waitForTimeout(400)
  }
  const s = mid(g)
  const said = await text(p, '.pane')
  assert.match(said, new RegExp(`權狀坪數\\s*${s[2].toFixed(1)} 坪[\\s\\S]*室內坪數\\s*${s[8].toFixed(1)} 坪`))
  const parts = await p.locator('.shares b').allTextContents()
  if (s.length > 10) {
    assert.equal(total(parts.map(parseFloat)), 100)
    assert.match(said, new RegExp(`公設比\\s*${s[10]}%`))
  } else assert.equal(parts.length, 0)
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + '橫向捲動')
  await done(p)
}
{
  const p = await open('/rent-month?at=taipei/shilin')
  await dial(p, { size: 10 })
  assert.equal(await p.locator('[name=e-inner]').count(), 0, '租約沒有室內坪數')
  await p.keyboard.press('Escape')
  assert.match(await p.locator('#t-size').innerText(), /^坪數/)
  await done(p)
  console.log('權狀、室內坪數：筆數、清單、細節都對')
}
// 有月租、樓上的租約卻不到 10 份的沒有每坪租金：房價和租金占房價要當作資料不夠，不能拿 0 去除
{
  let lack = 0
  for (const type of ['', 'e', 'p', 'h', 'ep']) {
    state.block.type = type
    for (const t of live) {
      const c = cost(t)
      const y = WAYS['buy-month'].conds.yield.get(t)
      assert.ok(c === null || (Number.isFinite(c) && c > 0), `${t.c}${t.t} ${type} 的房價 ${c}`)
      assert.ok(!y || (c && Number.isFinite(y) && y < 20), `${t.c}${t.t} ${type} 的租金占房價 ${y}`)
      if (type === 'p' && t.p[5] && !t.p[4]) {
        lack++
        assert.equal(c, null)
      }
    }
  }
  state.block.type = ''
  assert.ok(lack > 0)
  console.log('沒有每坪租金的公寓', lack, '區，都當作資料不夠')
}
// 社區的成交行情：照規則另外重算一次（一個一個比，不分格子），每坪、上下幾 %、用了幾筆、每個月的曲線都要一樣；畫面上寫的、清單和價錢牌的每坪也照同一套
{
  const half = (l) => (l.length ? mid(l) : null)
  const r1 = (v) => (v === null ? null : Math.round(v * 10) / 10)
  const built = (g) => (g.y ? (+g.y.slice(0, 4) - 2023) * 12 + +g.y.slice(5, 7) - 12 : -1e9)
  const up = (g) =>
    g.s.filter((s, i) => s[5] && s[0] >= built(g) && typeof s[1] === 'number' && s[1] >= 2 && ![...(g.odd ?? []), ...(g.pre ?? [])].includes(i))
  const late = (l) => l.filter((s) => s[0] >= 24)
  const price = (l) => half(l.map((s) => s[5]))
  let kinds = {}
  const tag = (g) => {
    const l = g.k === 'h' ? g.s.filter((s) => s[5] && s[0] >= built(g)) : up(g)
    const y = late(l)
    return r1(price(y.length >= 3 ? y : l.length ? l : g.s.filter((s) => s[5])))
  }
  for (const name of ['新北市板橋區', '台北市大安區', '屏東縣屏東市', '花蓮縣花蓮市']) {
    const d = await blocks(town(name))
    const flat = d.list.filter((g) => g.k !== 'h').map((g) => ({ g, m: built(g), l: late(up(g)) }))
    const want = new Map(
      flat.map(({ g, m, l }) => {
        if (g.k === 'e' && l.length >= 3) return [g, [r1(price(l)), 36 - m <= 37 ? 12 : 19, l.length]]
        if (!g.y) return [g, undefined]
        const near = flat
          .filter((o) => o.g.k === g.k && o.g.y && Math.abs(o.m - m) <= 60 && Math.hypot(o.g.x - g.x, o.g.z - g.z) * 100 <= 500)
          .flatMap((o) => o.l)
        return [g, near.length < (g.k === 'e' ? 5 : 10) ? undefined : [r1(price(near)), g.k === 'e' ? 22 : l.length >= 5 ? 32 : 25, near.length, 1]]
      })
    )
    for (const g of d.list) {
      assert.deepEqual(g.v, want.get(g), `${name} ${g.nm ?? g.a} 的行情`)
      const k = g.k + (g.v ? g.v[1] : 0)
      kinds[k] = (kinds[k] ?? 0) + 1
    }
    for (const k of ['e', 'p'])
      for (let m = 0; m < 36; m++) {
        const l = flat
          .filter((o) => o.g.k === k)
          .flatMap((o) => up(o.g))
          .filter((s) => s[0] <= m && s[0] > m - 6)
        assert.equal(d.trend[k]?.[m] ?? null, m < 5 || l.length < 10 ? null : r1(price(l)), `${name} ${k} 第 ${m} 個月的曲線`)
      }
  }
  for (const name of ['新北市板橋區', '台北市文山區'])
    for (const g of (await blocks(town(name))).list)
      for (const i of g.pre ?? []) assert.ok(g.s[i][0] >= built(g) && g.s[i][0] - built(g) < 60, `${name} ${g.nm ?? g.a} 蓋好那麼久，不會是預售`)
  assert.ok(
    ['e12', 'e19', 'e22', 'p25', 'e0', 'p0', 'h0'].every((k) => kinds[k]),
    JSON.stringify(kinds)
  )
  for (const [name, o] of [
    ['新北市板橋區', {}],
    ['新北市板橋區', PHONE],
    ['屏東縣屏東市', { ...PHONE, viewport: { width: 320, height: 568 } }]
  ]) {
    const d = await blocks(town(name))
    const p = await open('/' + town(name).s[0], o)
    const same = Map.groupBy(d.list, (g) => g.nm ?? g.a)
    const seen = {}
    for (const type of ['e', 'p', 'h']) {
      await opt(p, 'type', type)
      if (o.viewport) await list(p)
      else await p.keyboard.press('Escape')
      await p.waitForTimeout(300)
      const rows = (
        await p.locator('.hits tbody tr').evaluateAll((l) => l.map((r) => [r.querySelector('button').firstChild.textContent, r.cells[1].textContent]))
      ).filter(([n]) => same.get(n)?.length === 1)
      assert.ok(rows.length > 10, `${name} ${type} 只有 ${rows.length} 列`)
      for (const [n, v] of rows) {
        const w = tag(same.get(n)[0])
        assert.equal(v, w === null ? '－' : w.toFixed(1), `${name} ${n} 清單的每坪`)
      }
      for (const [n] of rows.filter(([n]) => {
        const g = same.get(n)[0]
        const k = g.k + (g.v ? g.v[1] : 0)
        return !seen[k] && (seen[k] = 1)
      })) {
        const g = same.get(n)[0]
        if (o.viewport && !(await p.locator('.body.pulled').count())) {
          await list(p)
          await p.waitForTimeout(300)
        }
        await p.locator('.hits tbody button').filter({ hasText: n }).first().click()
        await p.waitForTimeout(600)
        if (o.viewport) {
          await p.locator('.more-of').first().click()
          await p.waitForTimeout(400)
        }
        const said = await text(p, '.pane')
        const own = up(g)
        const dots = await p.locator('.dots-chart circle').count()
        const at = (s) => Math.round(g.v[0] * (1 + (s * g.v[1]) / 100))
        assert.doesNotMatch(said, /估價|鑑價|NaN|undefined/)
        if (type === 'h') {
          assert.match(said, /透天每一間差太多，不寫行情/)
          assert.equal(dots, 0)
        } else {
          assert.match(
            said,
            g.v
              ? new RegExp(
                  `成交行情\\s*${g.v[0].toFixed(1)} 萬一坪\\s*過去十筆有八筆落在 ${int(at(-1))}～${int(at(1))} 萬[\\s\\S]*近 1 年 ${g.v[2]} 筆的中位數`
                )
              : /成交太少，看不出行情/,
            `${name} ${n}：${said.slice(0, 260)}`
          )
          assert.equal(/附近 500 公尺、屋齡相近/.test(said), !!g.v?.[3])
          if (own.length && !(g.v && !g.v[3]))
            assert.match(said, new RegExp(`這個社區自己近 ${late(own).length >= 3 ? 1 : 3} 年 \\d+ 筆，中位數 ${tag(g).toFixed(1)} 萬`))
          if (dots) {
            assert.equal(dots, g.s.filter((s) => s[5]).length)
            assert.equal(await p.locator('.dots-chart circle.hit').count(), own.length)
            assert.equal(await p.locator('.dots-chart .trend').count(), +!!d.trend[g.k])
          }
        }
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + n + '橫向捲動')
        if (o.viewport) {
          await p.goBack()
          await p.waitForTimeout(300)
          await p.locator('.spot .x').click()
          await p.waitForTimeout(300)
        } else await p.locator('.card .x').click()
      }
      if (o.viewport && (await p.locator('.body.pulled').count())) {
        await p.goBack()
        await p.waitForTimeout(300)
      }
    }
    assert.ok(Object.keys(seen).length >= 5, name + Object.keys(seen))
    await done(p)
  }
  console.log('成交行情：另外重算的一樣，畫面、清單、價錢牌都對', JSON.stringify(kinds))
}
// 附近的拉桿從最左邊的不限往右拉，越右走得越遠；打開就從預設值開始篩：捷運 20 分鐘，宮廟、加油站 3 分鐘外，其他 10 分鐘
for (const [url, o] of [
  ['/new-taipei/banqiao', {}],
  ['/new-taipei/banqiao', PHONE],
  ['/rent?at=new-taipei/banqiao', PHONE],
  ['/buy?at=new-taipei/banqiao', {}]
]) {
  const p = await open(url, o)
  const before = await told(p)
  await unfold(p, 'mrt')
  await p.waitForTimeout(300)
  const c = p.locator('#c-mrt')
  assert.deepEqual(await c.evaluate((e) => [e.min, e.max, e.value, e.getAttribute('aria-valuetext')]), ['0', '30', '20', '走路 20 分鐘內'])
  const first = await told(p)
  assert.notEqual(first, before)
  let last = 0
  for (const m of [3, 10, 20, 30]) {
    await dial(p, { mrt: m })
    const n = num((await told(p)).match(/[\d,]+/)[0])
    assert.ok(n > last, `${url} ${m} 分鐘 ${n}`)
    last = n
    if (m === 20) assert.equal(await told(p), first)
    assert.equal(await c.getAttribute('aria-valuetext'), `走路 ${m} 分鐘內`)
  }
  await dial(p, { mrt: 0 })
  assert.equal(await told(p), before, '拉回最左邊就是不限')
  for (const [k, v] of [
    ['el', 10],
    ['tomb', 6],
    ['gas', 3],
    ['shrine', 3]
  ]) {
    await unfold(p, k)
    await p.waitForTimeout(300)
    assert.equal(await p.locator('#c-' + k).inputValue(), String(v), k)
    await dial(p, { [k]: 0 })
  }
  assert.equal(await told(p), before)
  await done(p)
}
console.log('附近的拉桿：從不限往右拉，打開從預設值開始')
// 地圖上的街道要連到 OpenStreetMap 的授權頁，另開新視窗；旁邊的資料來源還是在這一頁
for (const size of [{}, PHONE, { ...PHONE, viewport: { width: 320, height: 568 } }]) {
  const p = await open('/taipei/shilin', size)
  const a = p.locator('.legend a')
  assert.equal(await a.count(), 2)
  assert.equal(await a.first().getAttribute('href'), 'https://www.openstreetmap.org/copyright')
  assert.equal(await a.first().getAttribute('target'), '_blank')
  await a.last().click()
  await p.waitForTimeout(300)
  const [h, top] = await p.evaluate(() => ['#credits', '.scroll'].map((s) => document.querySelector(s).getBoundingClientRect().top))
  assert.ok(h >= top - 1 && h < top + 200, `資料來源停在 ${h}`)
  await done(p)
}
// 舊 iPhone：往回看的正規式要 iOS 16.4 才看得懂，寫了整頁打不開；畫布上的圓角方塊要 iOS 16，沒有的畫直角，價錢牌照樣掛得上
for (const f of process.env.LIVE ? [] : readdirSync(new URL('../../../dist/rent/_nuxt/', import.meta.url)).filter((f) => f.endsWith('.js')))
  assert.doesNotMatch(await (await fetch(`${on.rent}/_nuxt/${f}`)).text(), /\(\?<[=!]/, f)
{
  const p = await open('/new-taipei/banqiao', {
    ...PHONE,
    before: () => {
      delete CanvasRenderingContext2D.prototype.roundRect
    }
  })
  assert.equal(
    await p.evaluate(() => {
      const c = document.createElement('canvas').getContext('2d')
      c.beginPath()
      c.roundRect(2, 2, 4, 4, 2)
      return c.isPointInPath(2.2, 2.2)
    }),
    true,
    '應該是直角的'
  )
  await p.waitForTimeout(300)
  await done(p)
}
// 抽四區：檔案齊、沒有壞掉的數字、名稱不是人名（每一區的在 build.mjs 出檔時驗）；畫面抽三區把社區點過
{
  const name = /負責人|先生|女士|[<>?%]|等[\d一二三四五六七八九十]+[人戶名位]/
  let n = 0
  for (const t of ['新北市板橋區', '花蓮縣花蓮市', '南投縣埔里鎮', '宜蘭縣羅東鎮'].map(town)) {
    const d = await blocks(t)
    assert.equal(d.list.length, t.s[1], t.t)
    assert.equal(d.i, live.indexOf(t))
    assert.ok(!d.poi.lot || !/雲林|台東|金門|澎湖|連江|屏東|新竹市/.test(t.c), t.t + '：停車場太少，不該列')
    assert.ok(
      Object.values(d.poi)
        .flat()
        .every(
          ([a, x, z, l]) =>
            a && !/[<>&]/.test(a) && Number.isFinite(x + z) && (!l || (l.length >= 6 && l.length % 2 === 0 && l.every(Number.isFinite)))
        ),
      t.t + '的設施'
    )
    assert.equal((await fetch(`${BASE}/${t.s[0]}`)).status, t.s[1] ? 200 : 404)
    assert.ok(d.ring && (t.t === '烏坵鄉' || Object.values(d.road).some(Boolean)), t.t + '的街道')
    assert.ok(!d.risk.length || (await fetch(`${BASE}/risk/${t.s[0].replace('/', '-')}.json`)).ok, t.t + '的災害範圍')
    for (const g of d.list) {
      n++
      assert.ok(
        Number.isFinite(g.x + g.z) &&
          g.s.length &&
          g.s.every(
            (s) =>
              (s.length === 7 ||
                (s.length === 8 && s[7] === 1) ||
                (s.length < 12 &&
                  s[7] <= 1 &&
                  s[8] > 0 &&
                  s[8] < s[2] + 0.2 &&
                  s[9] >= 0 &&
                  s[9] < s[8] &&
                  (s.length === 10 || (g.k !== 'h' && s[10] >= 0 && s[10] < 100)))) &&
              s[4] >= 0 &&
              s.every((v) => v !== null)
          ) &&
          typeof g.org === 'boolean' &&
          (g.k === 'h') === Number.isInteger(g.gap) &&
          g.a &&
          !name.test(g.a + (g.nm ?? '')),
        t.t + JSON.stringify(g).slice(0, 200)
      )
    }
  }
  console.log(n, '個社區的檔案都對')
}
for (const name of ['花蓮縣花蓮市', '南投縣埔里鎮', '台北市大安區']) {
  const p = await open('/' + town(name).s[0])
  const out = await p.evaluate(async () => {
    const bad = []
    let seen = 0
    for (const type of ['e', 'p', 'h']) {
      if (!document.querySelector('[name=e-type]')) {
        ;(document.querySelector('#t-type') ?? document.querySelector('#t-more')).click()
        await new Promise((r) => setTimeout(r, 30))
      }
      for (const x of ['', type]) document.querySelector(`[name=e-type][value="${x}"]`).click()
      await new Promise((r) => setTimeout(r, 60))
      for (const b of [...document.querySelectorAll('.hits tbody button')].slice(0, 60)) {
        if (!b.isConnected) continue
        b.click()
        await new Promise((r) => setTimeout(r))
        seen++
        const t = document.querySelector('.card').innerText
        if (/NaN|undefined|null|Infinity/.test(t)) bad.push(t.slice(0, 90))
      }
    }
    return { bad, seen }
  })
  assert.deepEqual(out.bad, [], name)
  assert.ok(out.seen > 30, `${name} 只點到 ${out.seen}`)
  await done(p)
}
// 走路幾分鐘（make/make-walk.py）：不會比直線短，也不會比直線最近的那一個還近；地圖塗的格子跟社區的分鐘數對得起來。嫌惡設施（build.mjs 先算好的）照直線重算一次
{
  const line = (g, l) => Math.min(...l.map(([, x, z]) => Math.hypot(x - g.x, z - g.z) * 100))
  let n = 0
  let differ = 0
  let harm = 0
  for (const [site, names] of [
    ['home', ['新北市板橋區', '花蓮縣花蓮市']],
    ['rent', ['新北市瑞芳區', '宜蘭縣礁溪鄉']]
  ])
    for (const name of names) {
      const t = town(name)
      const f = t.s[0].replace('/', '-')
      const d = await blocks(t, site)
      const { seen = [], ...walk } = d.walk
      assert.equal(seen.length > 0, site === 'rent')
      assert.equal('inn' in walk, site === 'rent' && JSON.parse(read('dots.json'))[d.i].length > 0)
      const cells = async (k, w) => {
        const r = await fetch(`${on[site]}/walk/${f}-${k}.bin`)
        const b = new Uint8Array(await r.arrayBuffer())
        const [x, z, a, c] = w.box
        assert.ok(r.ok && b.length === a * c, name + k)
        return (g) => {
          const i = Math.floor(g.x * 2) - x
          const j = Math.floor(g.z * 2) - z
          return i < 0 || j < 0 || i >= a || j >= c ? 0 : b[j * a + i]
        }
      }
      assert.deepEqual(Object.keys(d.far).sort(), [...FAR].filter((k) => d.poi[k]).sort(), name)
      for (const [k, w] of Object.entries(d.far))
        d.list.forEach((g, i) => {
          if (i % 9) return
          const to = ([, x, z, l]) => (l ? gap(g.x, g.z, l) : Math.hypot(x - g.x, z - g.z) * 100)
          const l = d.poi[k].map((p) => [p[0], to(p)])
          const m = Math.min(...l.map((p) => p[1]))
          const least = (v) => Math.floor((Math.max(0, v) * 1.3) / 80)
          harm++
          assert.ok(
            w.m[i] >= least(m - 6) && w.m[i] <= least(m + 6) && l.some(([n, v]) => n === w.n[w.i[i]] && v < m + 3),
            `${name} ${g.a} 離${k} ${Math.round(m)} 公尺，寫成 ${w.n[w.i[i]]} ${w.m[i]} 分鐘`
          )
        })
      for (const [k, w] of [...Object.entries(walk), ...seen.map((w, i) => ['seen' + i, w])]) {
        const at = w.box && (await cells(k, w))
        const l = d.poi[k]
        d.list.forEach((g, i) => {
          if (g.x < d.box[0] || g.x > d.box[2] || g.z < d.box[1] || g.z > d.box[3]) return /* 門牌落在這一區外面的幾個，這一區的檔沒有它旁邊的設施 */
          const m = w.m[i] ?? null
          if (l && m !== null && m <= 25) {
            /* 再遠的，那個設施可能在隔壁區、不在這一區的檔裡 */ assert.ok(
              m * 80 >= line(g, l) - ({ mrt: 400, rail: 650, hsr: 80 }[k] ?? 1),
              `${name} ${g.a} ${k} ${m} 分鐘比直線還短`
            )
            assert.ok(
              ['mrt', 'rail', 'hsr'].includes(k) /* 走到出入口，不是站的那個點；make-walk.py 自己驗過 */ ||
                !l.some((p) => p[0] === w.n[w.i[i]]) ||
                m * 80 >=
                  line(
                    g,
                    l.filter((p) => p[0] === w.n[w.i[i]])
                  ) -
                    1
            )
          }
          const v = at?.(g) ?? 0
          const far = v ? v - 1 : 31
          n++
          if (Math.abs(far - Math.min(31, m ?? 31)) > 2) differ++
        })
      }
    }
  assert.ok(n > 30000 && differ / n < 0.02, `格子和社區差 2 分鐘以上的有 ${differ}／${n}`)
  console.log('走路幾分鐘：不比直線短，地圖的格子和社區差 2 分鐘以上的', differ, '／', n, '；嫌惡設施重算', harm, '個都對')
}
// 災害範圍：檔案打開才讀；每個社區在不在範圍裡，用瀏覽器拿畫的那份圖再判斷一次（畫的圖簡化過，離邊 10 公尺內的可以差）；打開哪一種都不能改結果
for (const name of ['台中市豐原區', '台南市永康區', '台北市北投區', '花蓮縣花蓮市', '彰化縣溪州鄉']) {
  const t = town(name)
  const d = await blocks(t)
  const h = await (await fetch(`${BASE}/risk/${t.s[0].replace('/', '-')}.json`)).json()
  const p = await open('/' + t.s[0], PHONE)
  const now = () => told(p)
  const before = await now()
  assert.deepEqual(
    d.risk,
    ['flood', 'wet', 'fault', 'slide', 'sink', 'salt'].filter((k) => h[k]),
    name
  )
  const out = await p.evaluate(
    ({ list, h }) => {
      const c = document.createElement('canvas').getContext('2d')
      const path = (s) => new Path2D(s)
      const flood = h.flood?.map(path) ?? []
      const fault = (h.fault ?? []).map(([n, s]) => [n, path(s)])
      const slide = path(h.slide ?? '')
      const around = [
        [0, 0],
        ...[5, 10].flatMap((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [r * Math.cos((i * Math.PI) / 4), r * Math.sin((i * Math.PI) / 4)]))
      ]
      const wider = [
        [0, 0],
        ...[30, 60].flatMap((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [r * Math.cos((i * Math.PI) / 4), r * Math.sin((i * Math.PI) / 4)]))
      ]
      const sink = (h.sink ?? []).map(path) /* 下陷是照 50 公尺的格子圍的 */
      const been = (h.been ?? []).map(([p, y]) => [path(p), y])
      return list.map(([x, z, f, q, l, s, e]) => {
        const some = (is, near = around) =>
          near.some(([a, b]) => is((p) => c.isPointInPath(p, (x - h.at[0]) * 100 + a, (z - h.at[1]) * 100 + b, 'evenodd')))
        return [
          some((hit) => flood.reduce((a, p, i) => (hit(p) ? i + 1 : a), 0) === f),
          some((hit) => (q ? fault.some(([n, p]) => n === q && hit(p)) : !fault.some(([, p]) => hit(p)))),
          some((hit) => hit(slide) === l),
          some((hit) => sink.reduce((a, p, i) => (hit(p) ? i + 1 : a), 0) === s, wider),
          some((hit) => [...new Set(been.filter(([p]) => hit(p)).map(([, y]) => y))].join() === e)
        ]
      })
    },
    {
      list: d.list.map((g) => [
        g.x,
        g.z,
        Math.max(0, g.f ?? 0),
        typeof g.q === 'string' ? g.q : '',
        g.l > 0,
        g.s2 ?? 0,
        Array.isArray(g.e) ? g.e.slice(1).join() : ''
      ]),
      h
    }
  )
  for (const i of [0, 1, 2, 3, 4]) {
    const bad = out.filter((r) => !r[i]).length
    assert.ok(bad <= (i > 2 ? out.length * 0.01 : 1), `${name} 第 ${i} 種有 ${bad}／${out.length} 個對不起來`)
  }
  await into(p, 'risk')
  await p.waitForFunction(() => /幾公尺|淹過|敏感區|幾公分/.test(document.querySelector('.edit .key').textContent))
  assert.equal(await now(), before, '打開災害範圍不能改結果')
  assert.ok((await inPhone(p)) >= 0.65)
  assert.doesNotMatch(await p.evaluate(() => [...document.querySelectorAll('.map, .tune')].map((e) => e.innerText).join('')), /。/)
  // 可以一起開：開一種多一種，數字是在任何一種裡面的社區，走出這一組還留著，重新整理也是
  const kinds = {
    flood: (g) => g.f > 0,
    fault: (g) => typeof g.q === 'string',
    slide: (g) => g.l > 0,
    sink: (g) => g.s2 > 0,
    wet: (g) => Array.isArray(g.e)
  }
  const open_ = []
  for (const [k, is] of Object.entries(kinds))
    if (h[k]) {
      const t = p.locator('#t-' + k)
      if ((await t.getAttribute('aria-pressed')) !== 'true') await t.click()
      open_.push(is)
      assert.equal(await text(p, '.say b'), `${int(d.list.filter((g) => open_.some((is) => is(g))).length)} 個在範圍裡`)
    }
  assert.ok((await inPhone(p)) >= 0.65, '打開好幾種，地圖還有六成五')
  if (h.flood && open_.length > 1) {
    await p.locator('#t-flood').click()
    assert.equal(await p.locator('#t-flood').getAttribute('aria-pressed'), 'false')
    await p.locator('#t-flood').click()
  }
  const lit = await p.locator('.tile[aria-pressed=true]:not(#t-price)').count()
  assert.equal(lit, open_.length)
  await p.locator('.out').click()
  await p.waitForTimeout(250)
  if (lit > 1) assert.match(await text(p, '#t-risk'), new RegExp(`${lit} 種`))
  assert.equal(await now(), before)
  await into(p, 'risk')
  await p.reload()
  await ready(p)
  await p.waitForTimeout(300)
  assert.equal(await p.locator('.out').count(), 1, '還在災害那一組')
  assert.equal(await p.locator('#t-wet').count(), 1)
  assert.equal(await p.locator('.tile[aria-pressed=true]:not(#t-price)').count(), lit, '重新整理還是開著那幾種')
  assert.equal(await p.locator('#t-flood').count(), +FLOOD_SIM)
  assert.ok(FLOOD_SIM || !d.list.some((g) => g.f), '淹水模擬還沒決定要放，檔裡也不能有')
  {
    // 淹水紀錄：每個社區寫的那一處，要跟原始檔最近的一筆一樣遠，年份也要有那一筆的；一處的年份不會重複
    const raw = readFileSync(file('in/flood-spots.csv'), 'utf8')
      .replace(/^\uFEFF/, '')
      .trim()
      .split(/\r?\n/)
      .map((l) => l.split(','))
    const [head, ...rows] = raw
    const [Y, X, Z] = ['event_year', 'longitude', 'latitude'].map((k) => head.indexOf(k))
    const dots = rows
      .filter((r) => r[X])
      .map((r) => [(r[X] - 119.3) * 1113.2 * Math.cos((23.8 * Math.PI) / 180), (25.4 - r[Z]) * 1113.2, r[Y] - 2020])
      .filter(([x, z]) => x > d.box[0] - 5 && x < d.box[2] + 5 && z > d.box[1] - 5 && z < d.box[3] + 5)
    for (const g of d.list) {
      const l = dots.map(([x, z, y]) => [Math.hypot(x - g.x, z - g.z) * 100, y]).sort((a, b) => a[0] - b[0])
      const m = l[0]?.[0] ?? 1e9
      if (Math.abs(m - 300) < 1) continue
      assert.equal(!!g.w, m < 300, `${name} ${g.a} 的淹水紀錄`)
      if (!g.w) continue
      assert.ok(Math.abs(g.w[0] - m) <= 6, g.a)
      const years = g.w.slice(1)
      assert.equal(new Set(years).size, years.length)
      assert.ok(
        l.filter((o) => o[0] < m + 0.1).some((o) => years.includes(o[1])),
        g.a
      )
      assert.ok(
        years.every((y) => l.some((o) => o[1] === y && o[0] < m + 301)),
        g.a
      )
    }
  }
  await p.locator('.brief').click()
  await p.waitForTimeout(300)
  assert.ok(
    await p.locator('#risk').evaluate((e) => {
      const y = e.getBoundingClientRect().y
      return y > 40 && y < 140
    })
  )
  await p.goBack()
  await done(p)
}
{
  const t = town('台中市豐原區')
  const d = await blocks(t)
  const p = await open('/' + t.s[0])
  const g = [...d.list].sort((a, b) => b.s.length - a.s.length)[0]
  const n = g.s.filter(
    (s, i) => g.pre?.includes(i) || `${2023 + Math.floor((s[0] + 11) / 12)}-${String(((s[0] + 11) % 12) + 1).padStart(2, '0')}` < g.y.slice(0, 7)
  ).length
  assert.ok(n > 0 && n < g.s.length)
  await first(p)
  assert.match(await text(p, '.pane'), new RegExp(`其中 ${n} 筆是預售約`))
  await p.locator('.card .x').click()
  await p.route('**/risk/*.json', (r) => r.abort())
  await p.locator('#t-risk').click()
  await p.locator('#a-fault').click()
  await p.waitForFunction(() => /沒有載入/.test(document.querySelector('.legend .key').textContent))
  await p.unroute('**/risk/*.json')
  await p.locator('#a-slide').click()
  await p.waitForTimeout(400)
  await p.locator('#a-fault').click()
  assert.match((await p.locator('.legend .key').allInnerTexts()).join(), /三義斷層[\s\S]*個社區在範圍裡[\s\S]*山崩/)
  assert.equal(await p.locator('#a-slide').isChecked(), true)
  await p.locator('#a-fault').click()
  await p.locator('#a-slide').click()
  assert.equal(await p.locator('.legend .key').count(), 0)
  await p.context().close()
}
// 矮的、窄的手機一次開三種：圖例會短一點，地圖還是六成五以上，那一行的字都看得到
for (const [width, height] of [
  [320, 568],
  [360, 640],
  [375, 553],
  [390, 664]
]) {
  const p = await open('/tainan/annan', { ...PHONE, viewport: { width, height } })
  await into(p, 'risk')
  for (const k of ['wet', 'sink']) await p.locator('#t-' + k).click()
  await p.waitForTimeout(500)
  assert.ok((await inPhone(p)) >= 0.65, `${width}×${height} 開三種災害，地圖只有 ${await inPhone(p)}`)
  assert.match(await text(p, '.edit .key'), /淹水幾公尺/)
  const end = await p.evaluate(() => {
    const r = document.createRange()
    r.selectNodeContents(document.querySelector('.say'))
    return r.getBoundingClientRect().right
  })
  assert.ok(end <= width, `${width} 寬，那一行寫到 ${end}`)
  await done(p)
}
// 海砂屋：只有台北市。每個社區離最近的一案幾公尺另外算一次；細節寫離多遠、名冊上的門牌，別的縣市不寫這一列
{
  const t = town('台北市北投區')
  const d = await blocks(t)
  const h = await (await fetch(`${BASE}/risk/${t.s[0].replace('/', '-')}.json`)).json()
  assert.equal(d.salt, 28)
  let n = 0
  let on = 0
  for (const g of d.list) {
    const m = Math.min(...h.salt.map(([x, y]) => Math.hypot(h.at[0] * 100 + x - g.x * 100, h.at[1] * 100 + y - g.z * 100)))
    if (g.salt?.[3]) {
      on++
      assert.ok(m < 600 && g.salt[2].includes(g.a.match(/^.*?(路|街|大道)/)[0]), g.a)
      continue
    }
    if (Math.abs(m - 100) < 2) continue
    assert.equal(!!g.salt, m < 100, `${g.a} 離海砂屋 ${m} 公尺`)
    if (g.salt) {
      n++
      assert.ok(Math.abs(g.salt[0] - m) <= 7 && g.salt[2])
    }
  }
  assert.ok(n > 5 && on > 5)
  assert.ok(
    d.list.some((g) => g.a === '知行路316巷22弄15號' && g.salt[3]),
    '名冊上寫 316巷22弄1、3、5…15號的那一案'
  )
  assert.deepEqual(
    [...doors('江南街71巷95號至99號(單號)、93弄2至4號、陽光街8號之3、永吉路:330號2樓之1、332號')],
    ['江南街71巷95號', '江南街71巷97號', '江南街71巷99號', '江南街71巷93弄2號', '江南街71巷93弄4號', '陽光街8之3號', '永吉路330號', '永吉路332號']
  )
  for (const o of [PHONE, {}]) {
    const p = await open('/' + t.s[0], o)
    const before = await told(p)
    if (o.viewport) {
      await into(p, 'risk')
      await p.locator('#t-salt').click()
      await p.waitForTimeout(500)
      assert.match(await text(p, '.edit .key'), /台北市列管的，沒列的不代表不是/)
      assert.ok((await inPhone(p)) >= 0.65)
      await p.locator('.out').click()
    } else {
      await p.locator('#t-risk').click()
      await p.locator('#a-salt').click()
      await p.waitForTimeout(500)
      assert.match(await text(p, '.legend .key'), /台北市列管的/)
      await p.keyboard.press('Escape')
    }
    assert.equal(await told(p), before, '打開海砂屋不能改結果')
    if (o.viewport) await list(p)
    for (const yes of [true, false]) {
      const g = d.list
        .map((g, i) => ({ ...g, i }))
        .sort((a, b) => b.s.length - a.s.length || a.i - b.i)
        .slice(0, 60)
        .find((g) => !!g.salt === yes && !d.list.some((q) => q !== d.list[g.i] && (q.nm ?? q.a) === (g.nm ?? g.a)))
      if (!g) {
        assert.ok(!yes)
        continue
      }
      if (o.viewport && !(await p.locator('.body.pulled').count())) await list(p)
      await p
        .locator('.hits tbody button', { hasText: g.nm ?? g.a })
        .first()
        .click()
      await p.waitForTimeout(500)
      if (o.viewport) {
        await p.locator('.more-of:not(.into)').click()
        await p.waitForTimeout(250)
      }
      const say = await text(p, '.pane')
      if (yes) {
        assert.match(
          say,
          g.salt[3] ? /海砂屋\s+門牌在名冊上\s*(要拆除重建|可以補強)/ : /海砂屋\s+附近有列管的\s*離\s\d+\s公尺，(要拆除重建|可以補強)/
        )
        await p.locator('.fold summary').click()
        assert.equal(bare(await text(p, '.fold p')), bare(g.salt[2]))
      } else assert.match(say, /海砂屋\s+附近沒有列管的/)
      if (o.viewport) {
        await p.goBack()
        await p.waitForTimeout(250)
        await p.locator('.spot .x').click()
      } else await p.locator('.card .x').click()
      await p.waitForTimeout(300)
    }
    await done(p)
  }
  const q = await open('/' + town('台中市豐原區').s[0])
  await first(q)
  assert.doesNotMatch(await text(q, '.pane'), /海砂屋/)
  await done(q)
  console.log('海砂屋：北投 28 案，', n, '個社區在 100 公尺內，跟另外算的一樣；門牌在名冊上的', on)
}
// 打開淹水模擬、嫌惡設施，圈圈還在（以前一打開就全部變成點）；房價、租金關掉，地圖上的就收起來，數字、清單不變，再按回來
for (const [url, name, start] of [
  ['/taipei/zhongzheng', '房價', 'home'],
  ['/rent-month?at=taipei/zhongzheng', '租金', 'rent-month']
])
  for (const o of [{}, PHONE]) {
    const p = await open(url, o, start)
    const small = !!o.viewport
    const legend = () => p.locator('.legend .homes:visible').count()
    await p.waitForLoadState('networkidle')
    // 地圖上跟圈圈、牌子同一個顏色的有幾個像素；many 是圖例寫著現在畫的是圈
    const gold = () =>
      p.evaluate(() => {
        const e = document.createElement('i')
        e.style.color = 'var(--accent)'
        document.body.append(e)
        const [r, g, b] = getComputedStyle(e).color.match(/\d+/g).map(Number)
        e.remove()
        let n = 0
        for (const c of document.querySelectorAll('.map canvas')) {
          if (!c.width || c.closest('.streets')) continue
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
          for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) < 12) n++
        }
        return n
      })
    const many = () => p.locator('.legend.many').count()
    await p.locator('.zoom [aria-label=縮小]').dispatchEvent('click')
    await p.waitForTimeout(900)
    let n = await told(p)
    const was = await gold()
    assert.ok(was > 2000 && (await many()), `${name} 拉遠要看到圈圈，只有 ${was}`)
    for (const [g, k] of [
      ['far', 'shrine'],
      ['risk', 'flood']
    ]) {
      if (small && (await p.locator('.out').count())) await p.locator('.out').click()
      if (small) await into(p, g)
      else await p.locator('#t-' + g).click()
      if (!FLOOD_SIM && k === 'flood') continue
      const s = p.locator(small ? `#t-${k}` : `#a-${k}`)
      if ((await s.getAttribute('aria-pressed')) !== 'true') await s.click()
      await p.waitForTimeout(600)
      assert.ok((await many()) && (await gold()) > was * 0.5, `${name} 打開 ${k}，圈圈不見了`)
      if (k === 'shrine') {
        assert.notEqual(await told(p), n, '宮廟點開就篩')
        n = await told(p)
      } else assert.equal(await told(p), n)
      const sw = p.locator(small ? '#t-price' : '#a-price')
      assert.equal((await text(p, small ? '#t-price' : '.lay:has(#a-price) label')).replace(/\s/g, ''), (name === '租金' ? '租' : '價') + name)
      const on = async (v) => assert.equal(small ? await sw.getAttribute('aria-pressed') : String(await sw.isChecked()), String(v))
      await on(true)
      await sw.click()
      await p.waitForTimeout(500)
      await on(false)
      assert.ok((await gold()) < was * 0.02, `${name} 關掉了還有 ${await gold()}，原來 ${was}`)
      assert.equal(await legend(), 0)
      assert.equal(await told(p), n)
      assert.ok(!small || (await inPhone(p)) >= 0.65)
      await sw.click()
      await p.waitForTimeout(500)
      await on(true)
      assert.ok((await gold()) > was * 0.5)
      if (!small) await p.keyboard.press('Escape')
    }
    await done(p)
  }
// 同一個地方、同一個比例，縮小經過和放大經過要是同一張圖（使用者 2026-12-30：「明明是同樣焦距，只是因為方向不同，看到的就不同？」）；從文山區滑到沒有社區的石碇，還是同一張街道圖
for (const [url, start] of [
  ['/taipei/zhongzheng', 'home'],
  ['/rent-month?at=taipei/zhongzheng', 'rent-month']
])
  for (const o of [{}, PHONE]) {
    const p = await open(url, o, start)
    const go = async (z) => {
      await p.locator(`.zoom [aria-label=${z > 1 ? '放大' : '縮小'}]`).dispatchEvent('click')
      await p.waitForTimeout(300)
      await p.waitForLoadState('networkidle')
      await p.waitForTimeout(700)
    }
    // 點、圈、牌子那一張的每個像素（手機被底下那張蓋住的不算）；街道看不看得到；地名
    const seen = () =>
      p.evaluate(() => {
        const c = document.querySelector('.map > canvas')
        return {
          in: document.querySelector('.map').classList.contains('in'),
          street: Math.round(getComputedStyle(document.querySelector('.streets')).opacity * 100),
          names: [...new Set([...document.querySelectorAll('.names > g:last-child text')].map((e) => e.textContent))].sort().join(),
          dots: [
            ...c
              .getContext('2d')
              .getImageData(
                0,
                0,
                c.width,
                Math.round(c.height * (matchMedia('(min-width: 900px)').matches ? 1 : document.querySelector('.tune').offsetTop / c.clientHeight))
              ).data
          ]
            .filter((_, i) => i % 4 === 3)
            .map((v) => +(v > 128))
            .join('')
        }
      })
    const out = []
    const still = async () => {
      let was
      for (let i = 0; i < 12; i++) {
        const now = await seen()
        if (was && JSON.stringify(was) === JSON.stringify(now)) return now
        was = now
        await p.waitForTimeout(350)
      }
      return was
    } // 等到不再變了才比
    await go(1.6)
    for (let i = 0; i < 6; i++) {
      await go(0.625)
      out.push(await still())
    }
    assert.ok(out[0].in && !out.at(-1).in, '從街道一路縮小到鄉鎮市區')
    assert.ok(out.at(-1).street < 100)
    for (let i = 4; i >= 0; i--) {
      await go(1.6)
      const a = out[i]
      const b = await still()
      const n = [...a.dots].reduce((n, v, j) => n + (v !== b.dots[j]), 0) / a.dots.length
      assert.deepEqual([b.in, b.street], [a.in, a.street], `${url} 縮小第 ${i + 1} 下跟放大回來，一邊是街道、一邊不是`)
      assert.equal(b.names, a.names)
      assert.ok(n < 0.004, `${url} 縮小第 ${i + 1} 下跟放大回來，圈圈、牌子、路名差 ${(n * 100).toFixed(1)}%`)
    }
    await done(p)
  }
{
  const p = await open('/taipei/wenshan', {})
  const m = await p.locator('.map').boundingBox()
  const x = m.x + m.width / 2
  const y = m.y + m.height / 2
  for (let i = 0; i < 3; i++) {
    await p.mouse.move(x + 200, y + 100)
    await p.mouse.down()
    await p.mouse.move(x - 200, y - 100, { steps: 8 })
    await p.mouse.up()
    await p.waitForTimeout(700)
    assert.equal(await p.locator('.map.in').count(), 1, '滑到沒有社區的地方，跳回色塊了')
    assert.notEqual(new URL(p.url()).pathname, '/')
  }
  await done(p)
}
console.log('縮小和放大經過同一個地方，看到的一樣；滑到沒有社區的地方，還是街道圖')
// 總價、每坪的拉桿照當地的成交：從最便宜的 2% 到九成五，再貴的在最後一格。放大到一個縣市就照那個縣市；帶著拉好的數字換一區，數字不變
{
  const cost = async (t) => (await blocks(t)).list.flatMap((g) => g.s)
  const slice = (l, k, i) => {
    const a = l
      .map((s) => s[i])
      .filter(Boolean)
      .sort((x, y) => x - y)
    return [a[Math.floor((a.length - 1) * 0.02)], a[Math.floor((a.length - 1) * 0.95)]]
  }
  for (const [name, o] of [
    ['台北市大安區', PHONE],
    ['屏東縣屏東市', PHONE],
    ['台北市萬華區', PHONE]
  ]) {
    const t = town(name)
    const l = await cost(t)
    const p = await open('/' + t.s[0], o)
    for (const [k, i] of [
      ['total', 4],
      ['unit', 5]
    ]) {
      await p.locator('#t-' + k).click()
      const s = await p.locator('#c-' + k).evaluate((e) => e.stops)
      const [lo, hi] = slice(l, k, i)
      const top = +(await p.locator('.ends span').last().innerText()).replace(/[^\d.]/g, '')
      assert.ok(s[0] <= Math.max(lo, STOPS[k][0]) && (s[1] > lo || s[0] === STOPS[k][0]), `${name} ${k} 從 ${s[0]}，2% 是 ${lo}`)
      assert.ok(top >= Math.min(hi, STOPS[k].at(-1)) && s.at(-2) < Math.max(hi, top), `${name} ${k} 到 ${top}，九成五是 ${hi}`)
      assert.equal(s.at(-1), STOPS[k].at(-1))
      assert.ok(s.length > 15 && s.length < 60, `${name} ${k} 有 ${s.length} 格`)
      assert.equal(await text(p, '.ends span:first-child'), `${int(s[0])} 萬`)
    }
    await done(p)
  }
  const p = await open('/' + town('台北市大安區').s[0])
  await dial(p, { unit: 120 })
  await p.keyboard.press('Escape')
  assert.match(await chosen(p, 'unit'), /120 萬元以下/)
  await p.goto(BASE + '/' + town('屏東縣屏東市').s[0])
  await ready(p)
  assert.match(await chosen(p, 'unit'), /120 萬元以下/)
  await unfold(p, 'unit')
  assert.deepEqual(await p.locator('#c-unit').evaluate((e) => [e.stops[e.value], e.max - e.value]), [120, 1], '換了一區，拉好的數字還在它的位置')
  await dial(p, { unit: 20 })
  const d = await blocks(town('屏東縣屏東市'))
  assert.equal(num((await told(p)).match(/[\d,]+/)[0]), d.list.filter((g) => g.s.some((s) => s[5] && s[5] <= 20)).length)
  await done(p)
}
// 放 Airbnb 的也走得進每一區：沒有社區的看得到週邊；在裡面換做法留在那一區；沒有登記的民宿就說
{
  const p = await open('/buy?at=yilan/luodong', PHONE)
  const at = () => new URL(p.url()).pathname + new URL(p.url()).search
  await titled(p, /羅東鎮，週邊有什麼？/)
  assert.match(await p.locator('#t-near').getAttribute('class'), /lit/, '登記的民宿一進來就畫著')
  assert.ok((await inPhone(p)) >= 0.65)
  await p.locator('.back').click()
  await p.waitForTimeout(400)
  assert.equal(at(), '/buy')
  assert.equal(await p.locator('.spot h2').innerText(), '宜蘭縣羅東鎮')
  await p.reload()
  await ready(p)
  assert.equal(at(), '/buy')
  await p.locator('.spot .into').click()
  await p.waitForFunction(() => /luodong/.test(location.search))
  await p.goBack()
  await p.waitForFunction(() => !location.search)
  await titled(p, titleOf('buy-any'))
  await done(p)
  const q = await open('/buy?at=taipei/daan')
  const url = () => new URL(q.url()).pathname + new URL(q.url()).search
  assert.equal(await text(q, 'h1'), '大安區，週邊有什麼？')
  await first(q)
  assert.match(await text(q, '.pane'), /買到以後可以怎麼租[\s\S]*不能登記民宿/)
  await q.locator('.card .x').click()
  await opt(q, 'reg', '1')
  assert.match(await text(q, '.head h2'), /^0 個社區符合$/)
  assert.equal(await text(q, '.note'), '大安區還沒有登記的民宿')
  await opt(q, 'reg', '')
  await set(q, 'own', 'rent')
  await q.waitForFunction(() => location.pathname === '/rent')
  assert.equal(url(), '/rent?at=taipei/daan')
  assert.equal(await text(q, 'h1'), '大安區附近，月租多少？')
  await done(q)
  const s = await open('/buy?at=taipei/shilin')
  await opt(s, 'reg', '1')
  assert.equal(num((await text(s, '.head h2')).match(/[\d,]+/)[0]), (await blocks(town('台北市士林區'))).list.filter((g) => g.k === 'h').length)
  await done(s)
  const j = await open('/buy?at=hualien/jian')
  await first(j)
  const near = await j.locator('.nearby span').allInnerTexts()
  assert.ok(near.includes('登記的民宿') && near.every((v) => v), '附近每一列都有字')
  await done(j)
}
// 在一區裡點隔壁：走進那一區，返回鍵回來；隔壁沒有社區的，退回選區寫原因
for (const o of [PHONE, {}]) {
  const next = async (p, name) => {
    for (let i = 0; i < 8; i++) {
      const l = p.locator('.names text', { hasText: name })
      const at = async () => (await l.count()) && (await l.first().boundingBox())
      let b
      let was
      do {
        was = JSON.stringify(b)
        await p.waitForTimeout(700)
        b = await at()
      } while (JSON.stringify(b) !== was) /* 隔壁區陸續讀進來，字會讓開，等它停 */
      const low = o.viewport ? (await p.locator('.tune').boundingBox()).y : 860
      if (b && b.y + b.height / 2 < low - 4) return p.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
      await p.locator('.zoom [aria-label=縮小]').dispatchEvent('click')
    }
    assert.fail('縮小了還是看不到' + name)
  } // 名字被底下那張蓋住就再縮小一點
  const p = await open('/taipei/shilin', o)
  await next(p, '大同區')
  await p.waitForFunction(() => location.pathname === '/taipei/datong')
  await titled(p, /^台北市大同區，/)
  await p.waitForTimeout(900)
  assert.equal(await told(p), `${int(town('台北市大同區').s[1])}個社區大同區・${big(town('台北市大同區').s[2])}`)
  await p.goBack()
  await p.waitForFunction(() => location.pathname === '/taipei/shilin')
  await done(p)
  const q = await open('/new-taipei/xindian', o)
  await next(q, '烏來區')
  await q.waitForFunction(() => location.pathname === '/')
  await q.waitForTimeout(600)
  assert.equal(await text(q, o.viewport ? '.spot h2' : '.card h2'), '新北市烏來區')
  await done(q)
}
// 中華路二段停在正中間，從一區一路縮小到整個大台北：中心點在畫面裡的區，名字一個都不能少，也不能疊在一起；走進哪一區，那一區也要寫（2026-12-29 使用者看得到大安、三重、板橋，沒有萬華）。還在一區裡的時候，看得到的區都要亮著（同一天他的截圖：中正、板橋、三重亮著，夾在中間的萬華是暗的）
for (const url of ['/buy?at=taipei/zhongzheng', '/rent-month?at=taipei/wanhua'])
  for (const o of [PHONE, {}]) {
    const p = await open(url, o)
    const [x, z] = (await blocks(town('台北市萬華區'))).names.find((n) => n[0] === '中華路二段')[2][0]
    let steps = 0
    let counted = 0
    let lit = 0
    const see = () =>
      p.evaluate(() => {
        const l = document.querySelector('.land')
        const [x, y, w] = l.getAttribute('viewBox').split(' ').map(Number)
        const b = l.getBoundingClientRect()
        const low = matchMedia('(min-width: 900px) and (min-height: 480px)').matches ? b.height : document.querySelector('.tune').offsetTop
        return {
          x,
          y,
          k: w / b.width,
          l: b.left,
          t: b.top,
          w: b.width,
          low,
          names: [...document.querySelectorAll('.names text')].map((e) => {
            const r = e.getBoundingClientRect()
            return [e.textContent, r.left - b.left, r.top - b.top, r.right - b.left, r.bottom - b.top]
          })
        }
      })
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 4; j++) {
        const v = await see()
        const dx = v.w / 2 - (x - v.x) / v.k
        const dy = v.low / 2 - (z - v.y) / v.k
        if (Math.hypot(dx, dy) < 4) break
        const [a, b] = [v.l + v.w / 2, v.t + v.low / 2]
        const f = Math.min(1, 150 / Math.hypot(dx, dy))
        await p.mouse.move(a, b)
        await p.mouse.down()
        await p.mouse.move(a + (dx * f) / 2, b + (dy * f) / 2)
        await p.mouse.move(a + dx * f, b + dy * f)
        await p.mouse.up()
        await p.waitForTimeout(450)
      }
      await p.waitForTimeout(500)
      const v = await see()
      if (v.k > 0.95) break
      steps++
      for (const t of live) {
        if (isle(t) || !/^(台北|新北)市$/.test(t.c)) continue
        const [a, b] = [(t.x[0] - v.x) / v.k, (t.x[1] - v.y) / v.k]
        if (a < 30 || b < 24 || a > v.w - 30 || b > v.low - 24) continue
        const e = v.names.find((e) => e[0].startsWith(t.t))
        assert.ok(e, `${url} ${v.k.toFixed(2)} 沒有寫${t.t}`)
        if (e[0] !== t.t) counted++
      }
      const ground = () =>
        p.evaluate(() => {
          const c = document.querySelector('.streets canvas:last-child')
          const land = document.querySelector('.land')
          const m = c.getBoundingClientRect()
          const box = land.getBoundingClientRect()
          const r = c.width / m.width
          const w = box.width
          const h = Math.floor(
            matchMedia('(min-width: 900px) and (min-height: 480px)').matches ? box.height : document.querySelector('.tune').offsetTop
          )
          const ink = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
          const e = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
          const [X, Y, W] = land.getAttribute('viewBox').split(' ').map(Number)
          const k = W / w
          const rgb = (n) => {
            e.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(n)
            e.fillRect(0, 0, 1, 1)
            return e.getImageData(0, 0, 1, 1).data
          }
          const lit = rgb('--land')
          const dim = rgb('--faint')
          const all = [...document.querySelectorAll('.t')].map((e) => [e.t, new Path2D(e.t.d)])
          const n = {}
          let sum = 0
          for (let x = 4; x < w; x += 8)
            for (let y = 4; y < h; y += 8) {
              sum++
              const u = X + x * k
              const v = Y + y * k
              const t = all.find(([t, d]) => u >= t.bb.x && u <= t.bb.x + t.bb.width && e.isPointInPath(d, u, v, 'evenodd'))?.[0]
              if (!t) continue
              const q = (n[t.c + t.t] ??= [0, 0, 0, t.s[1]])
              const i = (Math.floor((y + box.y - m.y) * r) * c.width + Math.floor((x + box.x - m.x) * r)) * 4
              const is = (o) => Math.hypot(ink[i] - o[0], ink[i + 1] - o[1], ink[i + 2] - o[2]) < 5
              q[0]++
              q[1] += is(lit)
              q[2] += is(dim)
            }
          const seen = Object.entries(n).filter(([, [m, , , has]]) => m / sum > 0.02 && has)
          return {
            seen: seen.map(([t]) => t),
            dark: seen.filter(([, [, l, d]]) => d >= l).map(([t]) => t),
            inside: document.querySelector('.map').classList.contains('in')
          }
        })
      let { seen, dark, inside } = await ground()
      for (let j = 0; inside && dark.length && j < 10; j++) {
        await p.waitForTimeout(600)
        ;({ seen, dark, inside } = await ground())
      } // 一次十幾區，電腦忙的時候要一兩秒才全亮
      if (inside) {
        lit = Math.max(lit, seen.length)
        assert.deepEqual(dark, [], `${url} ${v.k.toFixed(2)} 看得到卻是暗的`)
      }
      const l = v.names.filter((e) => e[3] > 0 && e[4] > 0 && e[1] < v.w && e[2] < v.low)
      for (const [i, a] of l.entries())
        for (const b of l.slice(0, i))
          assert.ok(
            a[3] <= b[1] + 5 || b[3] <= a[1] + 5 || a[4] <= b[2] + 5 || b[4] <= a[2] + 5,
            `${url} ${v.k.toFixed(2)} ${a.map((n) => (+n ? Math.round(n) : n))}和${b.map((n) => (+n ? Math.round(n) : n))}疊在一起`
          )
      await p.locator('.zoom [aria-label=縮小]').dispatchEvent('click')
      await p.waitForTimeout(500)
    }
    assert.ok(steps >= 5 && counted >= 10 && lit >= 6, `${steps} ${counted} ${lit}`)
    await done(p)
  }
console.log('區名：中華路二段放正中間，一路縮小，看得到的區都有名字、都亮著，也沒有疊到')
// 路的兩邊是兩區（中華路：萬華、中正）：兩邊的社區照同一套條件一起亮，亮不亮拿檔案另外算；點對面的社區，地圖不動，換成那一區；只讀看得到的，不是整個大台北
for (const o of [{}, PHONE]) {
  const p = await open('/taipei/wanhua', o)
  await dial(p, { total: 1500 })
  await dial(p, { mrt: 5 })
  if (o.viewport) {
    await p.locator('.out').click()
    await p.waitForTimeout(300)
  } else await p.keyboard.press('Escape')
  const road = (await blocks(town('台北市萬華區'))).names.find((n) => n[0] === '中華路一段')[2]
  const [x, z] = road[road.length >> 1]
  const see = () =>
    p.evaluate(() => {
      const l = document.querySelector('.land')
      const [x, y, w] = l.getAttribute('viewBox').split(' ').map(Number)
      const b = l.getBoundingClientRect()
      return {
        x,
        y,
        k: w / b.width,
        l: b.left,
        t: b.top,
        w: b.width,
        low: matchMedia('(min-width: 900px) and (min-height: 480px)').matches ? b.height : document.querySelector('.tune').offsetTop
      }
    })
  for (let i = 0, v; i < 60 && (v = await see()).k > 0.03; i++) {
    await p.mouse.move(v.l + (x - v.x) / v.k, v.t + (z - v.y) / v.k)
    await p.mouse.wheel(0, -160)
    await p.waitForTimeout(140)
  }
  {
    const v = await see()
    const y = v.t + v.low / 2
    await p.mouse.move(v.l + (x - v.x) / v.k, v.t + (z - v.y) / v.k)
    await p.mouse.down()
    await p.mouse.move(v.l + v.w / 2 - 20, y - 20)
    await p.mouse.move(v.l + v.w / 2, y)
    await p.mouse.up()
  }
  await p.waitForTimeout(1500)
  const asked = new Set(
    await p.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map((e) => e.name.match(/(?:blocks|walk)\/(.+)$/)?.[1])
        .filter(Boolean)
    )
  )
  await arrives(p, '/taipei/wanhua')
  assert.ok(asked.has('taipei-zhongzheng.json') && asked.has('taipei-zhongzheng-mrt.bin'), [...asked].join())
  assert.ok([...asked].filter((f) => f.endsWith('.json')).length <= 14, [...asked].join())
  const v = await see()
  const px = (g) => [(g.x - v.x) / v.k, (g.z - v.y) / v.k]
  const here = []
  const is = (g, d) => g.s.some((s) => s[4] <= 1500) && d.walk.mrt.m[d.list.indexOf(g)] !== null && d.walk.mrt.m[d.list.indexOf(g)] <= 5
  for (const n of ['萬華', '中正']) {
    const d = await blocks(town(`台北市${n}區`))
    for (const g of d.list) here.push([n, g, is(g, d), ...px(g)])
  }
  const alone = here.filter(
    ([, , yes, x, y], i) =>
      x > 30 &&
      x < v.w - (o.viewport ? 30 : 90) &&
      y > (o.viewport ? 70 : 30) &&
      y < v.low - 60 &&
      !here.some(([, , on, a, b], j) => on && j !== i && Math.hypot(a - x, b - y) < (yes ? 16 : 34))
  )
  const lit = await p.evaluate(
    (l) => {
      const c = document.querySelector('.map > canvas')
      const r = c.width / c.clientWidth
      const ink = c.getContext('2d')
      const e = document.createElement('canvas').getContext('2d')
      e.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent')
      e.fillRect(0, 0, 1, 1)
      const [A, B, C] = e.getImageData(0, 0, 1, 1).data
      return l.map(([x, y]) => {
        const d = ink.getImageData((x - 5) * r, (y - 5) * r, 10 * r, 10 * r).data
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250 && Math.hypot(d[i] - A, d[i + 1] - B, d[i + 2] - C) < 12) return true
        return false
      })
    },
    alone.map((l) => l.slice(3))
  )
  for (const n of ['萬華', '中正'])
    for (const yes of [true, false])
      assert.ok(
        alone.some((l) => l[0] === n && l[2] === yes),
        `${n} ${yes ? '亮' : '不亮'}的要有得看`
      )
  alone.forEach(([n, g, yes], i) => assert.equal(lit[i], yes, `${n} ${g.nm ?? g.a}`))
  const [, g, , a, b] = alone.find((l) => l[0] === '中正' && l[2])
  await p.mouse.click(v.l + a, v.t + b)
  await p.waitForTimeout(700)
  await arrives(p, '/taipei/zhongzheng')
  assert.equal(await text(p, o.viewport ? '.spot h2' : '.card h2'), g.nm ?? g.a)
  const now = await see()
  assert.deepEqual([now.k, now.x, now.y], [v.k, v.x, v.y], '點對面的社區，地圖不能動')
  await titled(p, /^台北市中正區，/)
  await done(p)
}
// 沒讀進來的區也看得到街道，壓暗而已；讀不到底圖就只有空地，其他照常。三重在士林的手機畫面左下角，讓它的檔讀不到
{
  const tones = async (stop) => {
    const q = await open('home', PHONE)
    for (const no of ['blocks/new-taipei-sanchong.json', ...(stop ? ['base/*'] : [])]) await q.route('**/' + no, (r) => r.abort())
    await q.goto(BASE + '/taipei/shilin')
    await ready(q)
    await q.waitForTimeout(1500)
    return [q, await look(q)]
  }
  const look = (p) =>
    p.evaluate(() => {
      const c = document.querySelector('.streets canvas:last-child')
      const m = document.querySelector('.map').getBoundingClientRect()
      const s = c.getBoundingClientRect()
      const r = c.width / s.width
      const d = c.getContext('2d').getImageData((m.x - s.x) * r, (m.bottom - 190 - s.y) * r, 90 * r, 60 * r).data
      const n = new Map()
      for (let i = 0; i < d.length; i += 4) {
        const k = d[i] + ',' + d[i + 1] + ',' + d[i + 2]
        n.set(k, (n.get(k) ?? 0) + 1)
      }
      return Math.max(...n.values()) / (d.length / 4)
    })
  const [p, streets] = await tones()
  assert.ok(streets < 0.8, `沒讀進來的區看不到街道：同一個顏色佔 ${streets}`)
  await p.context().close()
  const [q, blank] = await tones(true)
  assert.ok(blank > 0.95, `讀不到底圖：${blank}`)
  await q.context().close()
  const all = (await (await fetch(BASE + '/towns.json')).json()).base
  assert.ok(all.length > 300)
  for (const k of [all[0], all.at(-1), all[200]]) for (const f of [k, k + 's']) assert.ok((await fetch(`${BASE}/base/${f}.json`)).ok, f)
  assert.ok((await (await fetch(BASE + '/base/far.json')).json()).big.length > 1e4)
  console.log('沒讀進來的區也有街道')
}
// 放大到一區自己讀那一區的社區，筆數跟外面寫的一樣；滑到隔壁換隔壁的，縮小退回選區
for (const [start, sub] of [
  ['home', ''],
  ['buy-any', '/buy?at=']
]) {
  const p = await open(start)
  const url = () => new URL(p.url()).pathname + new URL(p.url()).search
  const to = sub || '/'
  const box = await p.locator('.land').boundingBox()
  const at = (name) =>
    p.evaluate((k) => {
      const b = [...document.querySelectorAll('.t')].find((e) => e.t.c + e.t.t === k).getBoundingClientRect()
      return [b.x + b.width / 2, b.y + b.height / 2]
    }, name)
  await dial(p, { total: 2000 })
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => /符合/.test(document.querySelector('.legend').textContent))
  for (let i = 0; i < 40 && url().length <= pathOf(start).length; i++) {
    await p.mouse.move(...(await at('台北市大安區')))
    await p.mouse.wheel(0, -100)
    await p.waitForTimeout(220)
  }
  assert.equal(url(), to + 'taipei/daan', start)
  assert.equal(bare(await p.locator('.sum p span').textContent()), big(cnt(town('台北市大安區'), (s) => s[1] <= 2000)))
  const mid = [box.x + 300, box.y + 400]
  for (let i = 0; i < 12 && url() === to + 'taipei/daan'; i++) {
    await p.mouse.move(...mid)
    await p.mouse.down()
    await p.mouse.move(mid[0], mid[1] - 160, { steps: 4 })
    await p.mouse.up()
    await p.waitForTimeout(400)
  }
  assert.ok(
    ['taipei/wenshan', 'new-taipei/xindian', 'new-taipei/yonghe', 'new-taipei/zhonghe'].includes(url().slice(to.length)),
    start + ' 往南滑到 ' + url()
  )
  await titled(p, /^(台北市文山區|新北市(新店|永和|中和)區)，/)
  // 縮小退回選區：鄉鎮市區只放得下名字的時候，縣市寫共幾筆
  let county = 0
  for (let i = 0; i < 60 && !(url() === pathOf(start) && county >= 3); i++) {
    await p.mouse.move(...mid)
    await p.mouse.wheel(0, 100)
    await p.waitForTimeout(120)
    county = Math.max(
      county,
      await p.evaluate(() => (document.querySelector('.map').classList.contains('in') ? 0 : document.querySelectorAll('.names .zone tspan').length))
    )
  }
  assert.ok(county >= 3, `${start} 縮小的時候，縣市寫了筆數的只有 ${county} 個`)
  assert.equal(url(), pathOf(start))
  await titled(p, titleOf(start))
  await done(p)
}
// 網路慢的時候：那一區還沒到，不先閃一下「選哪一區」
{
  const c = await browser.newContext()
  const p = await c.newPage()
  await p.route('**/blocks/*.json', async (r) => {
    await new Promise((s) => setTimeout(s, 900))
    await r.continue()
  })
  await p.goto(`${BASE}/${town('桃園市中壢區').s[0]}`)
  await p.waitForFunction(() => document.querySelectorAll('.t').length > 300)
  assert.equal(await text(p, 'h1'), '中壢區，選哪個社區？')
  assert.equal(await p.locator('.panel').isVisible(), false)
  await ready(p)
  assert.equal(await text(p, 'h1'), '中壢區，選哪個社區？')
  assert.ok(await p.locator('.panel').isVisible())
  await c.close()
}
{
  const c = await browser.newContext(PHONE)
  const p = await c.newPage()
  await p.route('**/blocks/*.json', (r) => r.abort())
  await p.goto(`${BASE}/${town('新北市板橋區').s[0]}`)
  await ready(p)
  await p.waitForTimeout(300)
  await arrives(p, '/')
  await titled(p, titleOf('home'))
  assert.equal(await p.locator('.spot h2').innerText(), '新北市板橋區')
  assert.equal(await p.locator('.spot .into').innerText(), '再試一次')
  await p.unroute('**/blocks/*.json')
  await p.locator('.spot .into').click()
  await p.waitForFunction(() => /banqiao/.test(location.pathname))
  await c.close()
} // 讀不到那一區就停在選區
console.log('選社區：清單、走進走出、重新整理都對')
// 外國客去過的景點：各種旅客的比例用人數加權，要等於全部旅客的；名單、連結、離多遠都拿 visitors.json 另外算一次
const { n: asked, liked, lands, shires, list: spots, src: from, home: trips } = JSON.parse(read('visitors.json'))
const regions = lands.slice(0, -1) /* 最後一種是有住民宿的，跟居住地重疊 */
const pc = (o, i) => Math.round(o.p[i])
const slug = (o) => live[o.t].s[0]
{
  assert.equal(lands.at(-1)[0], '有住民宿')
  assert.equal(
    regions.reduce((s, l) => s + l[1], 0),
    asked
  )
  assert.equal(
    regions.reduce((s, l) => s + l[2], 0),
    liked
  )
  // 各縣市：這種旅客加其他旅客要等於全部；常去的，至少 10 位、差距超過抽樣誤差的三倍
  assert.equal(Object.keys(shires).length, 22)
  for (const [c, l] of Object.entries(shires)) {
    assert.equal(l.length, lands.length + 1)
    lands.forEach(([who, m], i) => {
      const [p, q, hot] = l[i + 1]
      const M = asked - m
      const se = Math.sqrt((p * (100 - p)) / m + (q * (100 - q)) / M)
      assert.ok(Math.abs((p * m + q * M) / asked - l[0][0]) < 0.02, c + who)
      assert.equal(!!hot, Math.round((p * m) / 100) >= 10 && p - q > 3 * se, c + who + ' 常去')
    })
  }
  for (const o of spots) {
    assert.equal(o.p.length, lands.length + 1, o.n)
    assert.ok(o.p.every((v) => v >= 0 && v <= 100) && Math.abs(regions.reduce((s, l, i) => s + l[1] * o.p[i + 1], 0) / asked - o.p[0]) < 0.02, o.n)
    assert.ok(o.f.length === o.p.length && Math.abs(regions.reduce((s, l, i) => s + l[2] * o.f[i + 1], 0) / liked - o.f[0]) < 0.02, o.n + ' 最喜歡')
    assert.ok(o.x === undefined || live[o.t], o.n + ' 有位置沒有鄉鎮')
  }
  // 中心點或範圍上的任何一點，在寫的那一區裡（差 500 公尺以內都算，界線簡化過；基隆港的中心點在水面上）
  const p = await open('buy-any')
  const off = await p.evaluate(
    (l) => {
      const s = document.querySelector('.land')
      const T = [...document.querySelectorAll('.t')]
      const around = [
        [0, 0],
        ...[2, 5].flatMap((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [r * Math.cos((i * Math.PI) / 4), r * Math.sin((i * Math.PI) / 4)]))
      ]
      return l
        .filter(([, name, pts]) => {
          const e = T.find((e) => e.t.c + e.t.t === name)
          const q = s.createSVGPoint()
          return !pts.some(([x, z]) =>
            around.some(([a, b]) => {
              q.x = x + a
              q.y = z + b
              return e.isPointInFill(q)
            })
          )
        })
        .map((o) => o[0])
    },
    spots
      .filter((o) => o.x !== undefined && !o.wide)
      .map((o) => {
        const t = live[o.t]
        const [f, x, y, u, v] = islands(t)
        const g = (o.g ?? []).flat()
        return [
          o.n,
          t.c + t.t,
          [[o.x, o.z], ...g.filter((_, i) => i % 2 === 0).map((a, i) => [a, g[i * 2 + 1]])].map(([a, b]) => [(a - x) * f + u, (b - y) * f + v])
        ]
      })
  )
  assert.deepEqual(off, [], '不在那一區裡')
  await done(p)
}
// 畫布上某個顏色有幾點；兩個顏色的對比
const count = (p, where, hex) =>
  p.evaluate(
    ([where, hex]) => {
      const c = document.querySelector(where)
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
      let n = 0
      for (let i = 0; i < d.length; i += 4) if (d[i] === r && d[i + 1] === g && d[i + 2] === b && d[i + 3] === 255) n++
      return n
    },
    [where, hex]
  )
const GROUND = '.streets canvas:last-child'
const PINS = '.map > canvas'
const lum = (h) =>
  [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
// 捷運線：每一條都經過它的每一站，邊和名牌的字看得清楚；打開才畫，關掉就沒了，線讀不到也還有車站
{
  const m = JSON.parse(read('metro.json'))
  const runs = m.lines.map((l) =>
    l.d.map((d) => {
      let x = 0
      let z = 0
      const out = []
      for (let i = 0; i < d.length; i += 2) out.push([(x += d[i]) / 100, (z += d[i + 1]) / 100])
      return out
    })
  )
  const off = ([x, z], [a, b], [c, d]) => {
    const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)))
    return Math.hypot(a + t * (c - a) - x, b + t * (d - b) - z)
  }
  for (const [n, x, z, on] of m.stops)
    for (const i of on)
      assert.ok(
        runs[i].some((l) => l.some((p, j) => j && off([x, z], l[j - 1], p) < 1)),
        `${m.lines[i].n}離${n}超過 100 公尺`
      )
  for (const l of m.lines) {
    assert.ok(ratio(l.c[1], '#fbfaf6') >= 3 && ratio(l.c[2], '#333333') >= 3 && ratio(l.c[0], l.c[3]) >= 4.5, l.n + ' 看不清楚')
    assert.ok(l.at.length >= 20)
  }
  for (const n of ['台北市中正區', '新北市淡水區', '桃園市中壢區', '高雄市新興區'])
    for (const [name, x, z] of (await blocks(town(n))).poi.mrt)
      assert.ok(
        m.stops.some((s) => s[0] === name && Math.hypot(s[1] - x, s[2] - z) < 1),
        n + name + '不在線上'
      )
  for (const url of ['/taipei/zhongzheng', '/rent-month?at=taipei/wanhua'])
    for (const o of [PHONE, {}]) {
      const p = await open(url, o)
      const small = !!o.viewport
      const before = await told(p)
      const flip = async (want) => {
        const e = p.locator(small ? '#t-mrt' : '#a-mrt')
        if ((small ? / (lit|on)/.test(await e.getAttribute('class')) : await e.isChecked()) !== want) await e.click()
        await p.waitForTimeout(900)
      }
      assert.equal(await count(p, GROUND, '#0a59ae'), 0, url + ' 還沒打開就畫了')
      if (small) await into(p, 'near')
      else await p.locator('#t-near').click()
      await flip(true)
      assert.ok((await count(p, GROUND, '#0a59ae')) > 300, url + ' 沒有藍線')
      assert.ok((await count(p, GROUND, '#d90023')) > 300, url + ' 沒有紅線')
      assert.ok((await count(p, PINS, '#0a59ae')) > 300, url + ' 沒有名牌')
      assert.notEqual(await told(p), before, '捷運點開就篩')
      if (small) assert.ok((await inPhone(p)) >= 0.65)
      await flip(false)
      assert.equal(await count(p, GROUND, '#0a59ae'), 0, url + ' 關掉還在')
      assert.equal(await told(p), before, url + ' 關掉，篩選還在')
      await done(p)
    }
  const c = await browser.newContext()
  const p = await c.newPage()
  await p.route('**/metro.json', (r) => r.abort())
  await p.goto(BASE + '/taipei/zhongzheng')
  await ready(p)
  await p.locator('#t-near').click()
  await p.locator('#a-mrt').click()
  await p.waitForTimeout(900)
  assert.ok((await count(p, PINS, '#2b6a99')) > 300, '線讀不到，車站要還在')
  await c.close()
  console.log('捷運：', m.lines.length, '條線、', m.stops.length, '站，都接得上，開關都對')
}
// 台鐵、高鐵的線：每一條跟官方里程差不到 3%，每一站都在自己的線上，高鐵站不混在火車站裡；打開才畫，兩條走在一起的地方都看得到
{
  const KM = {
    縱貫線: 314.4,
    山線: 85.5,
    海線: 90.2,
    宜蘭線: 93.6,
    北迴線: 79.2,
    台東線: 150.9,
    南迴線: 98.2,
    屏東線: 61.3,
    集集線: 29.7,
    內灣線: 27.9,
    平溪線: 12.9,
    高鐵: 350
  }
  const un = (d) => {
    let x = 0
    let z = 0
    const out = []
    for (let i = 0; i < d.length; i += 2) out.push([(x += d[i]) / 100, (z += d[i + 1]) / 100])
    return out
  }
  const off = ([x, z], [a, b], [c, d]) => {
    const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)))
    return Math.hypot(a + t * (c - a) - x, b + t * (d - b) - z)
  }
  const all = ['rail', 'hsr'].map((k) => JSON.parse(read(`${k}.json`)))
  for (const m of all) {
    for (const l of m.lines) {
      l.runs = l.d.map(un)
      if (KM[l.n]) {
        const km = total(l.runs.map((r) => total(r.slice(1).map((p, i) => Math.hypot(p[0] - r[i][0], p[1] - r[i][1]))))) / 10
        assert.ok(Math.abs(km / KM[l.n] - 1) < 0.03, `${l.n} ${km.toFixed(1)} 公里`)
        delete KM[l.n]
      }
    }
    for (const [n, x, z, on] of m.stops)
      for (const i of on)
        assert.ok(
          m.lines[i].runs.some((r) => r.some((p, j) => j && off([x, z], r[j - 1], p) < 1.2)),
          `${m.lines[i].n}離${n}太遠`
        )
  }
  assert.deepEqual(KM, {})
  assert.equal(all[1].stops.length, 12)
  for (const n of ['新北市板橋區', '台中市烏日區', '高雄市左營區']) {
    const { poi } = await blocks(town(n))
    assert.equal(poi.hsr.length, 1, n)
    assert.ok(
      poi.rail.every((s) => !s[0].startsWith('高鐵')),
      n
    )
    for (const [i, k] of ['rail', 'hsr'].entries())
      for (const [name, x, z] of poi[k])
        assert.ok(
          all[i].stops.some((s) => s[0] === name && Math.hypot(s[1] - x, s[2] - z) < 2),
          n + name + '不在線上'
        )
  }
  for (const [c, land] of [
    ['#4a4a4a', '#fbfaf6'],
    ['#a35200', '#fbfaf6'],
    ['#c9c9c9', '#333333'],
    ['#f0a050', '#333333']
  ])
    assert.ok(ratio(c, land) >= 3, c)
  for (const c of ['#4a4a4a', '#a35200']) assert.ok(ratio(c, '#ffffff') >= 4.5, c)
  for (const o of [PHONE, {}]) {
    const p = await open('/new-taipei/banqiao', o)
    const small = !!o.viewport
    const before = await told(p)
    assert.equal(await count(p, GROUND, '#a35200'), 0)
    if (small) await into(p, 'near')
    else await p.locator('#t-near').click()
    const tap = async (k) => {
      await p.locator((small ? '#t-' : '#a-') + k).click()
      await p.waitForTimeout(900)
    }
    await tap('hsr')
    assert.ok((await count(p, GROUND, '#a35200')) > 200, '沒有高鐵線')
    assert.notEqual(await told(p), before, '高鐵站點開就篩')
    if (small) assert.ok((await inPhone(p)) >= 0.65)
    await tap('rail')
    assert.ok((await count(p, GROUND, '#4a4a4a')) > 200, '沒有台鐵線')
    assert.ok((await count(p, GROUND, '#a35200')) > 200, '兩條一起開，高鐵不見了')
    await tap('rail')
    await tap('hsr')
    if (small) await tap('hsr') /* 手機先回到那一個，再點一次才拿掉 */
    for (const c of ['#a35200', '#4a4a4a']) assert.equal(await count(p, GROUND, c), 0, c + ' 關掉還在')
    assert.equal(await told(p), before)
    await done(p)
  }
  console.log('台鐵、高鐵：', all[0].lines.length + 1, '條線、', all[0].stops.length + 12, '站，里程跟官方差不到 3%，開關都對')
}
// 頁尾：每一種頁都剛好一個，公司名稱、統一編號、聯絡我們都在；手機的地圖畫面看不到它，從別頁按「資料來源」會停在來源清單
for (const [url, map] of [
  ['/', 1],
  ['/taipei/shilin', 1],
  ['/nothing-here', 0],
  ['/buy-any', 1],
  ['/rules', 0],
  ['/attractions', 0]
])
  for (const o of [PHONE, {}]) {
    const c = await browser.newContext(o)
    const p = await c.newPage()
    const host = /rules|attractions|buy/.test(url) ? on.rent : on.home
    await p.goto(host + (url === '/buy-any' ? '/buy' : url))
    if (map) await ready(p)
    const f = p.locator('.site-foot')
    assert.equal(await f.count(), 1, url)
    const t = await f.textContent()
    assert.match(t, /蔓馥金融科技股份有限公司/, url)
    assert.match(t, /統一編號 62008576/, url)
    assert.equal(await f.locator('[href^="mailto:"]').count(), 1, url)
    if (map && o.viewport) assert.ok(!(await f.isVisible()), url + ' 頁尾跑到地圖畫面上')
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url)
    if (!map) {
      await f.locator('[href$="#credits"]').click()
      await ready(p)
      await p.waitForTimeout(500)
      const [h, top] = await p.evaluate(() => ['#credits', '.scroll'].map((s) => document.querySelector(s).getBoundingClientRect().top))
      assert.ok(h >= top && h < top + 200, url + ' 沒有停在來源清單')
    }
    await c.close()
  }
console.log('頁尾：每一種頁都有，手機地圖上看不到，資料來源的連結都到得了')
// 走路範圍：選了兩種，兩種都走得到的地方最深，只有一種的次之；離嫌惡設施太近的減色：有金色的淡一半、還看得到，沒有金色的才是灰的。拿社區站的那一點看底圖有多亮，走得到走不到照檔案
for (const colorScheme of ['light', 'dark']) {
  const p = await open('/new-taipei/banqiao', { colorScheme })
  const d = await blocks(town('新北市板橋區'))
  await dial(p, { mrt: 10, el: 7 })
  await p.keyboard.press('Escape')
  await p.waitForLoadState('networkidle')
  await p.waitForTimeout(900)
  const near = (k, v, i) => (d.walk[k].m[i] ?? 99) <= v
  const spots = d.list.map((g, i) => [g.x, g.z, near('mrt', 10, i) + near('el', 7, i)])
  const look = (spots, of) =>
    p.evaluate(
      ([spots, of]) => {
        const l = document.querySelector('.land')
        const b = l.getBoundingClientRect()
        const [x, y, w] = l.getAttribute('viewBox').split(' ').map(Number)
        const k = w / b.width
        const c = document.querySelector('.streets canvas:last-child')
        const s = c.getBoundingClientRect()
        const r = c.width / s.width
        const ink = c.getContext('2d')
        const sum = [[], [], []]
        for (const [u, z, n] of spots) {
          const a = (b.x + (u - x) / k - s.x) * r
          const e = (b.y + (z - y) / k - s.y) * r
          if (a < 2 || e < 2 || a > c.width - 2 || e > c.height - 2) continue
          const q = ink.getImageData(a, e, 1, 1).data
          sum[n].push(q[0] * of[0] + q[1] * of[1] + q[2] * of[2])
        }
        return sum.map((l) => [l.length, l.sort((a, b) => a - b)[l.length >> 1]])
      },
      [spots, of]
    )
  const light = await look(spots, [0.3, 0.6, 0.1])
  const [none, one, both] = light.map((l) => l[1])
  const way = colorScheme === 'dark' ? -1 : 1
  assert.ok(
    light.every((l) => l[0] > 50),
    JSON.stringify(light)
  )
  assert.ok((none - one) * way > 12 && (one - both) * way > 12, `重疊的沒有比較深：${JSON.stringify(light)}`)
  await dial(p, { gas: 8 })
  await p.keyboard.press('Escape')
  await p.waitForTimeout(900)
  const left = await look(
    spots.flatMap(([x, z, n], i) => {
      const by = (d.far.gas.m[i] ?? 99) < 8
      return n === 2 ? [[x, z, +by]] : !n && by ? [[x, z, 2]] : []
    }),
    [1, 0, -1]
  ) /* 紅減藍：金色很大，灰色是 0 */
  const [full, half, none_] = left.map((l) => l[1])
  assert.ok(
    left.every((l) => l[0] > 30) && full > 40 && half > full * 0.35 && half < full * 0.7 && Math.abs(none_) < 6,
    `離加油站太近的沒有減色：${JSON.stringify(left)}`
  )
  // 只有嫌惡設施：兩種都太近的比一種的暗，深色也是（使用者 2026-12-31：「暗主題，不要越疊越亮好不」）
  await p.locator('.wipe').click()
  await dial(p, { gas: 8, tower: 10 })
  await p.keyboard.press('Escape')
  await p.waitForTimeout(900)
  const bad = await look(
    d.list.map((g, i) => [g.x, g.z, ((d.far.gas.m[i] ?? 99) < 8) + ((d.far.tower.m[i] ?? 99) < 10)]),
    [0.3, 0.6, 0.1]
  )
  const [clean, once, twice] = bad.map((l) => l[1])
  assert.ok(
    bad.every((l) => l[0] > 30) && clean - once > 12 && once - twice > (colorScheme === 'dark' ? 8 : 12) && twice > 6,
    `嫌惡設施疊在一起沒有比較深：${JSON.stringify(bad)}`
  )
  await done(p)
  console.log('嫌惡設施疊起來', bad.map((l) => Math.round(l[1])).join(' → '))
  console.log(
    '走路範圍疊起來',
    colorScheme,
    light.map((l) => Math.round(l[1])).join(' → '),
    '，太近的減色',
    left.map((l) => Math.round(l[1])).join(' → ')
  )
}
// 國道塞車：線順著開車的方向，打開才讀才畫，換時段只剩那個時段的；名牌寫的、點開看到的都跟資料一樣；條件和筆數不變，讀不到再按會重讀
{
  const j = JSON.parse(read('freeway.json'))
  const ends = {
    南下: ([x, z]) => z > 0 || x < 0,
    北上: ([x, z]) => z < 0 || x > 0,
    往東: ([x, z]) => x > 0 || z > 0,
    往西: ([x, z]) => x < 0 || z < 0
  } /* 國道不是正南正北：台北那一段的南下是往西開，國 4 往東的最後一段是往南 */
  const slots = ['am', 'pm', 'sat', 'sun']
  assert.ok(j.list.length > 40)
  for (const o of j.list) {
    let x = 0
    let z = 0
    for (let i = 2; i < o.d.length; i += 2) {
      x += o.d[i]
      z += o.d[i + 1]
      if (i > 2) assert.ok(o.d[i] * o.d[i - 2] + o.d[i + 1] * o.d[i - 1] > 0, `國${o.r}${o.w}${o.b} 倒退`)
    }
    assert.ok(ends[o.w]([x, z]), `國${o.r}${o.w}${o.b} 方向反了`)
    assert.ok(
      o.b &&
        (o.a || o.m) &&
        Object.keys(o.t).length &&
        Object.entries(o.t).every(([k, v]) => slots.includes(k) && /^\d{1,2}:\d\d～\d{1,2}:\d\d(、\d{1,2}:\d\d～\d{1,2}:\d\d)*$/.test(v)),
      JSON.stringify(o.t)
    )
  }
  assert.ok(
    ratio('#c2410c', '#ffffff') >= 4.5 && ratio('#f0803c', '#1d1d1d') >= 4.5 && ratio('#c2410c', '#fbfaf6') >= 3 && ratio('#f0803c', '#333333') >= 3
  )
  for (const [n, m] of [
    ['台北市內湖區', 15],
    ['宜蘭縣頭城鎮', 12],
    ['台東縣台東市', undefined],
    ['花蓮縣花蓮市', undefined]
  ])
    assert.equal(j.towns[town(n).code], m, n)
  const label = (o, s) => `國${o.r}${o.h ? '高架' : ''}${o.m ? o.b + (o.q ? '出口' : '') : o.w} ${o.t[s]}`
  const plates = (p) =>
    p.evaluate(() => {
      const m = document.querySelector('.land')
      const jams = m.jams()
      const b = m.getBoundingClientRect()
      const v = m.getAttribute('viewBox').split(' ').map(Number)
      const k = v[2] / b.width
      return jams.plates
        .map((q) => ({
          i: jams.list.indexOf(q.o),
          text: q.key.split(' ').slice(2, 4).join(' '),
          x: b.x + (q.a - v[0]) / k + q.dx,
          y: b.y + (q.b - v[1]) / k + q.dy
        }))
        .map((q) => ({ ...q, free: !!document.elementFromPoint(q.x, q.y)?.closest('.land') }))
    })
  const pick = async (p, s) => {
    await p.locator(`[name=e-jam][value=${s}]`).check({ force: true })
    await p.waitForTimeout(500)
  }
  for (const [url, name, o] of [
    ['/taipei/neihu', '台北市內湖區', {}],
    ['/taipei/neihu', '台北市內湖區', PHONE],
    ['/taipei/neihu', '台北市內湖區', { ...PHONE, viewport: { width: 320, height: 568 } }],
    ['/rent-month?at=yilan/toucheng', '宜蘭縣頭城鎮', PHONE]
  ]) {
    const p = await open(url, o)
    const small = !!o.viewport
    const before = await told(p)
    const asked = []
    const mask = j.towns[town(name).code]
    p.on('request', (r) => r.url().includes('freeway') && asked.push(1))
    assert.equal(await count(p, PINS, '#c2410c'), 0, '還沒打開就畫了')
    if (small) await into(p, 'near')
    else await p.locator('#t-near').click()
    assert.equal(asked.length, 0, '打開才讀')
    await p.locator(small ? '#t-jam' : '#a-jam').click()
    await p.waitForTimeout(900)
    assert.equal(asked.length, 1)
    assert.equal(
      await p.locator('[name=e-jam]:checked').inputValue(),
      slots.find((_, i) => (mask >> i) & 1),
      '從這一帶有的時段開始'
    )
    assert.match(await text(p, '.drop'), new RegExp(j.month.replace(/^(\d+)-0?(\d+)$/, '$1 年 $2 月預測')))
    for (const [i, s] of slots.entries()) {
      await pick(p, s)
      const l = await plates(p)
      if ((mask >> i) & 1) assert.ok((await count(p, PINS, '#c2410c')) > 300, s + ' 沒有線')
      else assert.match(await text(p, '.drop'), small ? /這一帶沒有列/ : /./)
      for (const q of l) {
        assert.ok(j.list[q.i].t[s])
        assert.equal(q.text, label(j.list[q.i], s))
      }
      if (small) assert.ok((await inPhone(p)) >= 0.65, s)
    }
    const s = slots.findLast((_, i) => (mask >> i) & 1)
    await pick(p, s)
    if (!small) {
      await p.keyboard.press('Escape')
      await p.waitForTimeout(200)
    }
    /* 打開的那一格會蓋住名牌 */ const q = (await plates(p)).find((q) => q.free)
    const r = j.list[q.i]
    await p.mouse.click(q.x, q.y)
    await p.locator('.road').waitFor()
    await p.waitForTimeout(300)
    assert.equal(bare(await text(p, '.road b')), `國道${r.r}號${r.h ? '高架' : ''}${r.w}，${r.m ? r.b + (r.q ? '出口' : '') : `${r.a}到${r.b}`}`)
    assert.deepEqual(
      await p.locator('.road dd').allInnerTexts(),
      [[r.t.am, r.t.pm], [r.t.sat], [r.t.sun]].map((l) => l.filter(Boolean).join('、').replaceAll('、', '\n') || '沒列')
    )
    assert.ok((await p.locator('.road .x').boundingBox()).height >= 44)
    if (small) {
      assert.ok((await inPhone(p)) >= 0.65, `點開一段，地圖不到六成五 ${o.viewport.width} ${await inPhone(p)}`)
      assert.ok(await p.locator('.tiles').isHidden())
    }
    assert.ok(
      await p
        .locator('.road dl')
        .evaluate((e) => [...e.querySelectorAll('dd')].every((x) => x.getBoundingClientRect().right <= e.getBoundingClientRect().right + 0.5)),
      '字被切掉'
    )
    const bad = (await new AxeBuilder({ page: p }).analyze()).violations.map((v) => `${v.id} ${v.nodes[0].target}`)
    assert.deepEqual(bad, [], '點開一段')
    await p.locator('.road .x').click()
    await p.waitForTimeout(400)
    assert.equal(await p.locator('.road').count(), 0)
    if (small) assert.equal(await p.locator('[name=e-jam]:checked').inputValue(), s)
    else await p.locator('#t-near').click()
    // 點在線上，不是名牌
    const on = await p.evaluate((s) => {
      const m = document.querySelector('.land')
      const jams = m.jams()
      const { jamAt } = jams
      const b = m.getBoundingClientRect()
      const v = m.getAttribute('viewBox').split(' ').map(Number)
      const k = v[2] / b.width
      const at = (x, z) => [(x - v[0]) / k, (z - v[1]) / k]
      const low = document.querySelector('.tune').getBoundingClientRect()
      const end = low.top > b.top + 100 ? low.top - b.top - 40 : b.height - 60
      for (const o of jams.list)
        if (o.t[s] && !o.m)
          for (const [a, c, u, g] of o.at) {
            const [p, q] = at(a, c)
            const f = o.h ? 15 : 5
            const x = p + u * f
            const y = q + g * f
            if (x > 20 && x < b.width - 60 && y > 90 && y < end) {
              const [w, d] = jamAt(s, x, y, at, k)
              if (d >= 0 && d < 6 && document.elementFromPoint(b.x + x, b.y + y)?.closest('.land')) return [b.x + x, b.y + y, jams.list.indexOf(w)]
            }
          }
    }, s)
    if (on) {
      if (!small) await p.locator('#a-price').uncheck()
      else if (await p.locator('#t-price').count()) await p.locator('#t-price').click()
      await p.mouse.click(on[0], on[1])
      await p.locator('.road').waitFor()
      assert.ok(bare(await text(p, '.road b')).startsWith(`國道${j.list[on[2]].r}號`))
    } else assert.fail(name + ' 沒有一段線點得到')
    await p.locator('.road .x').click()
    await p.waitForTimeout(300)
    if (small) {
      for (const _ of [1, 2]) await p.locator('#t-hosp, #t-el').first().click()
      await p.waitForTimeout(700)
    } else {
      await p.locator('#t-near').click()
      await p.locator('#a-jam').click()
      await p.waitForTimeout(700)
    }
    assert.equal(await count(p, PINS, '#c2410c'), 0, '收起來還在')
    if (small) await p.locator('.tile.out').click()
    else await p.keyboard.press('Escape')
    await p.waitForTimeout(300)
    assert.equal(await told(p), before, '國道塞車不能改結果')
    await done(p)
  }
  const p = await open('/buy?at=' + town('花蓮縣花蓮市').s[0])
  await p.locator('#t-near').click()
  assert.match(await text(p, '.lay:has(#a-jam)'), /這一帶沒有列/, '附近沒有國道，按鈕還在，說沒有')
  await done(p)
  const c = await browser.newContext()
  const q = await c.newPage()
  let tries = 0
  await q.route('**/freeway.json', (r) => (tries++ ? r.continue() : r.abort()))
  await q.goto(BASE + '/taipei/neihu')
  await ready(q)
  await q.locator('#t-near').click()
  await q.locator('#a-jam').click()
  await q.waitForFunction(() => /沒有載入，請再按一次/.test(document.querySelector('.drop').textContent))
  await pick(q, 'pm')
  await q.waitForTimeout(500)
  assert.ok((await count(q, PINS, '#c2410c')) > 300, '再按一次會重讀')
  await c.close()
  console.log('國道塞車：', j.month, j.list.length, '段，方向、時段、名牌、點開的都對')
}
// 安盈收租的首頁：兩個入口都在手機第一屏，小地圖的分界跟點進去的地圖一樣，搬家以前的網址轉得過去
{
  const css = app('assets/css/estate.css')
  const mine = new Set(
    css
      .slice(css.indexOf('/* 安盈收租的首頁。'), css.indexOf('.doc { max-width'))
      .match(/\.[a-z][\w-]*(?=[^{}]*\{)/g)
      .map((c) => c.slice(1))
  )
  const map = [
    app('utils/estate/map/map.js'),
    ...readdirSync(new URL('../../../app/components/estate/', import.meta.url))
      .filter((f) => !/^Estate(RentStart|RentRules|AttractionsPage|PaperPage|LostPage)/.test(f))
      .map((f) => app(`components/estate/${f}`))
  ].join('\n')
  mine.delete('bar')
  assert.ok(mine.has('gates'))
  for (const c of mine)
    assert.doesNotMatch(
      map,
      new RegExp(`(class="[^"]*|className [+]?= '[^']*|className: '[^']*|(toggle|add)\\('[^)]*)(?<![\\w-])${c}(?![\\w-])`),
      `首頁的 .${c} 地圖也有用，會互相蓋到`
    )
}
{
  const cuts = {}
  for (const way of ['buy-any', 'rent-any']) {
    const p = await open(way)
    cuts[pathOf(way)] = await p
      .locator('.legend .scale')
      .evaluate((e) => [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).map((n) => +n.data))
    await done(p)
  }
  for (const [name, o] of [
    ['桌機', {}],
    ['桌機深色', { colorScheme: 'dark' }],
    ['手機', { ...PHONE, viewport: { width: 390, height: 664 } }],
    ['手機深色', { ...PHONE, colorScheme: 'dark' }],
    ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }]
  ]) {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o })
    const p = await c.newPage()
    p.bad = []
    p.on('pageerror', (e) => p.bad.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') p.bad.push(m.text())
    })
    await p.goto(on.rent + '/')
    await titled(p, '想當房東，選哪裡的房子？｜安盈收租')
    assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), HOST.rent + '/')
    assert.equal(await p.locator('h1').count(), 1)
    assert.doesNotMatch(await text(p, 'body'), /undefined|NaN|\{\{/)
    const doors = await p
      .locator('.gates a')
      .evaluateAll((l) =>
        l.map((a) => [
          a.getAttribute('href'),
          a.querySelector('b').getBoundingClientRect().bottom,
          [...a.querySelector('.cuts').childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).map((n) => +n.data)
        ])
      )
    assert.deepEqual(
      doors.map((d) => d[0]),
      ['/buy', '/rent']
    )
    assert.ok(
      doors.every((d) => d[1] <= p.viewportSize().height),
      name + ' 兩個入口要在第一屏'
    )
    for (const [path, , l] of doors) assert.deepEqual(l, cuts[path], path + ' 分界')
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' 首頁橫向捲動')
    const r = await new AxeBuilder({ page: p }).analyze()
    assert.deepEqual(
      r.violations.map((v) => `${v.id} ${v.nodes[0].target}`),
      [],
      name + ' 首頁'
    )
    for (const a of await p.locator('.start a').evaluateAll((l) => l.map((a) => a.href))) assert.equal((await fetch(a)).status, 200, a)
    await done(p)
  }
  for (const [from, to] of [
    ['/?at=yilan/luodong', '/buy?at=yilan/luodong'],
    ['/?from=x', '/buy?from=x']
  ]) {
    const c = await browser.newContext(PHONE)
    const p = await c.newPage()
    await p.goto(on.rent + from)
    await p.waitForURL(on.rent + to)
    await c.close()
  }
  console.log('安盈收租首頁：兩個入口、分界、舊網址都對', cuts)
}
// 兩頁文字：每一種寬度與深淺色
for (const [name, o] of [
  ['桌機', {}],
  ['桌機深色', { colorScheme: 'dark' }],
  ['手機', PHONE],
  ['手機深色', { ...PHONE, colorScheme: 'dark' }],
  ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }]
])
  for (const at of ['/rules', '/attractions']) {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o })
    const p = await c.newPage()
    p.bad = []
    p.on('pageerror', (e) => p.bad.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') p.bad.push(m.text())
    })
    await p.goto(on.rent + at)
    await p.waitForTimeout(200)
    await titled(p, /｜安盈收租$/)
    assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), HOST.rent + at)
    assert.equal(await p.locator('h1').count(), 1)
    assert.equal(await p.locator('nav [aria-current=page], header [aria-current=page]').getAttribute('href'), at)
    assert.doesNotMatch(await text(p, 'body'), /undefined|NaN|\{\{/)
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          new Set(
            [...document.querySelectorAll('header a')].map((a) => Math.round(a.getBoundingClientRect().top + a.getBoundingClientRect().height / 2))
          ).size === 1
      ),
      name + at + ' 橫向捲動或頁首折行'
    )
    const r = await new AxeBuilder({ page: p }).analyze()
    assert.deepEqual(
      r.violations.map((v) => `${v.id} ${v.nodes[0].target}`),
      [],
      name + at
    )
    if (at === '/rules') for (const w of Object.values(WAYS)) assert.equal(await p.locator(w.law || 'h1').count(), 1, w.path)
    else
      for (const i of name === '手機' ? [0, 1, 3, lands.length] : [0]) {
        const land = i ? lands[i - 1][0] : ''
        const part = (v) => p.locator(`[name=what][value="${v}"]`).check({ force: true })
        await p.locator('.abroad .from').selectOption(land)
        await part('')
        const say = (v) => (v && v < 0.5 ? '不到 1' : String(Math.round(v)))
        const towns = Object.entries(shires)
          .sort((a, b) => b[1][0][0] - a[1][0][0])
          .map(([c, l]) => [c, ...l[i]])
          .sort((a, b) => b[1] - a[1]) /* 一樣多的照全部旅客的順序 */
        assert.equal(await p.locator('.spots').isVisible(), false)
        assert.deepEqual(
          await p
            .locator('.shires tbody tr')
            .evaluateAll((l) =>
              l.map((r) => [
                r.cells[0].firstChild.textContent,
                r.cells[1].textContent,
                r.cells[2].hidden ? null : r.cells[2].textContent,
                !r.querySelector('small').hidden
              ])
            ),
          towns.map(([c, p, q, hot]) => [c, say(p), q === undefined ? null : say(q), !!hot])
        )
        assert.equal((await text(p, '.abroad .count')).includes('列為主要住宿之一'), land === '有住民宿')
        await part('spot')
        assert.equal(await p.locator('.shires').isVisible(), false)
        const w = spots.filter((o) => pc(o, i) >= 1)
        const rows = await p
          .locator('.spots tbody tr:not([hidden])')
          .evaluateAll((l) =>
            l.map((r) => [
              r.querySelector('th').firstChild.textContent,
              +r.cells[1].textContent,
              r.querySelector('a[href]')?.getAttribute('href') ?? null
            ])
          )
        assert.deepEqual(
          rows.map((r) => r[1]),
          w.map((o) => pc(o, i)).sort((a, b) => b - a)
        )
        assert.equal(num((await text(p, '.abroad .count')).match(/有 (\d+) 個/)[1]), w.length)
        assert.ok((await text(p, '.abroad .count')).includes(`有 ${int(i ? lands[i - 1][2] : liked)} 位回答`))
        const loved = () => p.locator('.spots tbody tr:not([hidden]) td:nth-child(3)').allInnerTexts()
        const byLove = w.map((o) => o.f[i].toFixed(1)).sort((a, b) => b - a)
        assert.deepEqual(
          (await loved()).sort((a, b) => b - a),
          byLove
        )
        await p.locator('.spots thead button').nth(1).click()
        assert.deepEqual(await loved(), byLove, '照最喜歡排')
        assert.equal(await p.locator('.spots thead [aria-sort]').innerText(), '最喜歡 %')
        await p.locator('.spots thead button').first().click()
        assert.deepEqual(
          rows
            .filter((r) => r[2])
            .map((r) => decodeURI(r[2]))
            .sort(),
          w
            .filter((o) => pc(o, i) >= 5 && o.x !== undefined && !o.wide)
            .map((o) => `/buy?at=${slug(o)}&from=${land}`)
            .sort()
        )
        assert.equal(new URL(p.url()).search, land ? `?from=${encodeURIComponent(land)}&what=spot` : '?what=spot')
      }
    if (at === '/attractions') {
      assert.equal(await p.locator('.doc > ul.small li').count(), from.length + 2)
      /* 多的兩筆是問卷 */ assert.equal(await p.locator('.doc details li').count(), spots.filter((o) => o.g).length)
      assert.equal(
        await p
          .locator('.doc a[href="https://www.openstreetmap.org/copyright"]')
          .innerText()
          .then((s) => /© OpenStreetMap contributors/.test(s)),
        true
      )
      await p.goto(on.rent + at + '?from=' + encodeURIComponent(lands[2][0]))
      await turns(p, '.abroad .from', lands[2][0])
      // 台灣人那一張：照多少排，選縣市只留那個縣市，重新整理還在
      const rows = () =>
        p
          .locator('.trips tbody tr:not([hidden])')
          .evaluateAll((l) =>
            l.map((r) => [r.querySelector('th').firstChild.textContent, r.querySelector('small').textContent, +r.cells[1].textContent])
          )
      const want = (l) => l.map(([n, c, v]) => [n, c, +v.toFixed(1)])
      await p.locator('[name=who][value=tw]').check({ force: true })
      assert.equal(await p.locator('.abroad').isVisible(), false)
      assert.deepEqual(await rows(), want(trips))
      assert.ok(trips.every((o, i) => o[2] >= 0.5 && (!i || o[2] <= trips[i - 1][2])))
      await p.locator('.shire').selectOption('南投縣')
      assert.deepEqual(await rows(), want(trips.filter((o) => o[1] === '南投縣')))
      assert.match(await text(p, '.trips .count'), /^南投縣 0\.5% 以上的有 \d+ 個。$/)
      await p.reload()
      await turns(p, '.shire', '南投縣')
      assert.ok(await p.locator('.trips').isVisible())
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      const r = await new AxeBuilder({ page: p }).analyze()
      assert.deepEqual(
        r.violations.map((v) => `${v.id} ${v.nodes[0].target}`),
        [],
        name + ' 台灣人'
      )
    }
    await done(p)
  }
{
  const blue = (p) =>
    p.evaluate(() => {
      const c = document.querySelector('.map > canvas')
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      let n = 0
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i + 2] - d[i] > 60 && d[i] < 90) n++
      return n
    })
  const p = await open('buy-any')
  const before = await told(p)
  assert.ok((await blue(p)) < 50)
  await tap(p, 'near')
  await p.locator('#a-seen').click()
  await p.locator('.from').waitFor()
  await p.waitForTimeout(200)
  assert.ok((await blue(p)) > 1000)
  assert.match(await text(p, '.legend'), /受訪旅客去過幾 %[\s\S]*© OpenStreetMap/)
  assert.equal(await told(p), before, '打開景點不能改結果')
  await p.locator('.from').selectOption('1')
  assert.match(await p.locator('.brief[href^="/attractions"]').getAttribute('href'), new RegExp('from=' + encodeURIComponent(lands[0][0])))
  await p.reload()
  await ready(p)
  await p.waitForTimeout(300)
  assert.ok((await blue(p)) > 1000, '重新整理還畫著')
  if (!(await p.locator('.from').count())) await tap(p, 'near')
  await p.locator('.from').waitFor()
  assert.equal(await p.locator('.from').inputValue(), '1')
  await p.locator('#a-seen').click()
  await p.waitForTimeout(150)
  assert.ok((await blue(p)) < 50)
  await done(p)
}
{
  const p = await open('buy-day', PHONE)
  const map = () => inPhone(p)
  await p.route('**/visitors.json', (r) => r.abort())
  await into(p, 'near')
  await p.locator('#t-seen').click()
  await p.waitForFunction(() => /沒有載入，請再按一次/.test(document.querySelector('.edit').textContent))
  await p.unroute('**/visitors.json')
  await p.locator('#t-seen').click()
  await p.locator('.guests').waitFor()
  assert.ok((await map()) >= 0.65)
  await p.locator('.guests label').getByText(lands[2][0], { exact: true }).click()
  await p.locator('.bar a[href^="/attractions"]').click()
  await p.waitForURL('**/attractions?from=*')
  await turns(p, '.abroad .from', lands[2][0])
  await p.goBack()
  await ready(p)
  await p.locator('.guests').waitFor()
  assert.equal(await p.locator('.tile[aria-expanded=true]').getAttribute('id'), 't-seen')
  assert.equal(await p.locator('.guests :checked').inputValue(), '3')
  await p.context().close()
}
// 看全台：一個縣市寫一塊「高雄 29%」，要跟資料一樣；拉了走路幾分鐘換成各縣市符合幾筆。手機的筆數有篩才寫（使用者 2026-12-30：「看名單與46.4萬筆放在那裏意義不明」）
for (const size of [PHONE, { ...PHONE, viewport: { width: 320, height: 568 } }, {}]) {
  const p = await open('buy-day', size)
  const small = size.viewport?.width < 768
  const name = (c) => (/新竹|嘉義/.test(c) ? c : c.slice(0, 2))
  const far = Object.fromEntries(Object.entries(shires).map(([c, l]) => [name(c), l]))
  await p.evaluate(() => {
    const f = CanvasRenderingContext2D.prototype.fillText
    window.wrote = []
    CanvasRenderingContext2D.prototype.fillText = function (t, ...a) {
      wrote.push(t)
      return f.call(this, t, ...a)
    }
  })
  if (small) {
    await into(p, 'near')
    await p.locator('#t-seen').click()
    await p.locator('.guests').waitFor()
  } else {
    await tap(p, 'near')
    await p.locator('#a-seen').click()
    await p.locator('#guest').waitFor()
  }
  const plates = async () => {
    const l = await p.evaluate(() => wrote)
    return new Map(l.flatMap((t, i) => (/^\d+%$/.test(t) ? [[l[i - 1], t]] : [])))
  }
  const pull = (v) =>
    p.locator('#c-seen').evaluate((e, v) => {
      e.value = v
      e.dispatchEvent(new Event('input', { bubbles: true }))
      e.dispatchEvent(new Event('change', { bubbles: true }))
    }, v)
  for (const who of ['泰國', '有住民宿', '全部']) {
    const i = lands.findIndex(([n]) => n === who) + 1
    if (small) await p.locator('.guests label').getByText(who, { exact: true }).click()
    else await p.locator('#guest').selectOption(String(i))
    await p.waitForTimeout(400)
    await p.evaluate(() => {
      wrote.length = 0
    })
    await p.emulateMedia({ colorScheme: 'dark' })
    await p.waitForTimeout(150)
    await p.emulateMedia({ colorScheme: 'light' })
    await p.waitForTimeout(300) /* 換深淺色會整張重畫 */
    const l = await plates()
    assert.ok(l.size >= (size.viewport?.width === 320 ? 9 : 12), `${who} 只寫了 ${l.size} 個縣市`)
    for (const [c, n] of l) assert.equal(n, Math.round(far[c]?.[i][0]) + '%', who + c)
    for (const c of ['台北', '高雄']) assert.ok(l.has(c), who + ' 沒有寫' + c)
    assert.equal(/常去/.test(await text(p, '.legend')), !!i, who + ' 的圖例')
  }
  await pull(20)
  await p.waitForFunction(() => /符合幾筆/.test(document.querySelector('.legend').textContent))
  await p.waitForTimeout(600)
  await p.evaluate(() => {
    wrote.length = 0
  })
  await pull(19)
  await p.waitForTimeout(600)
  assert.equal((await plates()).size, 0, '拉了走路幾分鐘，還寫著幾 %')
  await pull(0)
  if (small) {
    await p.locator('#t-mrt').click()
    await p.waitForTimeout(600)
    const box = p.locator('.sold')
    const line = p.locator('.say')
    assert.match(await box.innerText(), /^符合 [\d.]+ 萬筆成交\s›$/)
    assert.ok((await line.boundingBox()).height < 48, '寫筆數的那一行折行了')
    await p.locator('#c-mrt').evaluate((e) => {
      e.value = 0
      e.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await p.waitForTimeout(300)
    assert.equal(await box.innerText(), '', '什麼都沒篩，不寫筆數')
    assert.ok((await inPhone(p)) >= 0.65)
  }
  await done(p)
}
// 安盈收租每一頁都有這一層：開著的時候換成月租，不會不見；走進一區也是（使用者 2026-12-29：「為什麼切去二房東月租 觀光客選項就消失了」）
{
  const p = await open('rent-day')
  const on = () => p.locator('#a-seen').isChecked()
  await tap(p, 'near')
  await p.locator('#a-seen').click()
  await p.locator('.from').waitFor()
  for (const [k, v] of [
    ['mode', 'month'],
    ['own', 'buy'],
    ['mode', 'day']
  ]) {
    await set(p, k, v)
    await p.waitForTimeout(200)
    if (!(await p.locator('#a-seen').count())) await tap(p, 'near')
    assert.ok(await on(), k + v + ' 外國客景點不見了')
    assert.match(await text(p, '.legend'), /受訪旅客去過幾 %/)
  }
  await done(p)
  const q = await open('/rent-month?at=' + town('台北市萬華區').s[0])
  await q.locator('#t-near').click()
  await q.locator('#a-seen').waitFor()
  const was = await told(q)
  await q.locator('#a-seen').click()
  await q.locator('#c-seen').waitFor()
  await q.waitForTimeout(600)
  assert.equal(await q.locator('#c-seen').inputValue(), '0')
  assert.equal(await told(q), was, '景點打開只看位置，不篩')
  await done(q)
}
// 名單點進那一區：塗層開著、選的旅客跟著；離景點走路 8 分鐘內有幾筆
for (const [name, i, size] of [
  ['台北市萬華區', 0, null],
  ['新北市瑞芳區', 1, [390, 664]],
  ['台中市西屯區', 3, null],
  ['台中市北區', 3, null],
  ['高雄市鹽埕區', 0, null]
]) {
  const t = town(name)
  const d = await blocks(t, 'rent')
  const p = await open(`/buy?at=${t.s[0]}&from=${i ? encodeURIComponent(lands[i - 1][0]) : ''}`, size ? PHONE : {})
  const dialled = (v) =>
    p.locator('#c-seen').evaluate((e, v) => {
      e.value = v
      e.dispatchEvent(new Event('input', { bubbles: true }))
    }, v)
  const now = async () => {
    await p.waitForTimeout(1200)
    return num((await p.locator('.app [role=status]').textContent()).match(/([\d,]+) 筆/)[1])
  }
  if (!size) await p.locator('#t-near').click()
  await p.locator(size ? '.guests' : '.from').waitFor()
  assert.equal(await p.locator(size ? '.guests :checked' : '.from').inputValue(), String(i))
  assert.equal(await now(), t.s[2], name + '只是打開不能改結果')
  const near = d.walk.seen.filter(
    (w) =>
      pc(
        spots.find((o) => o.n === w.n),
        i
      ) >= 5
  )
  await dialled(8)
  const n = total(d.list.filter((g, j) => near.some((w) => w.m[j] <= 8)).map((g) => g.s.length))
  assert.ok(n > 0)
  await p
    .waitForFunction((n) => document.querySelector('.app [role=status]').textContent.includes(`${n} 筆`), int(n), { timeout: 8000 })
    .catch(() => {}) /* 電腦忙的時候慢半拍 */
  assert.equal(await now(), n, name + ' 離景點走路 8 分鐘內')
  if (size) assert.ok((await inPhone(p)) >= 0.65)
  await done(p)
}
console.log('外國客去過的景點：名單、塗層、離多遠都跟另外算的一樣')
// 下載整個城市：斷線的再按只補沒有的、下載完按鈕不見、清單換成整個城市（另外算）、重新整理不再跟網站拿、有新的一期才再出現、刪除就清掉
{
  const pair = ['東區', '西區'].map((n) => town('嘉義市' + n))
  const both = await Promise.all(pair.map((t) => blocks(t)))
  const here = '/' + pair[0].s[0]
  const kept = (p) => p.evaluate(async () => (await (await caches.open('estate-cities')).keys()).length)
  const asked = []
  const cheap = (d) => d.list.filter((g) => g.s.some((s) => s[4] <= 1000)).length
  for (const o of [{}, PHONE, { ...PHONE, viewport: { width: 320, height: 568 } }]) {
    const p = await open(here, o)
    const row = p.locator('.fetch')
    const take = p.locator('.fetch .take')
    const saw = (r) => {
      const m = r.url().match(/blocks\/chiayi-city-(\w+)/)
      if (m) asked.push(m[1])
    }
    const gone = () => p.waitForFunction(() => !document.querySelector('.fetch'))
    const look = async (at) => {
      const r = await new AxeBuilder({ page: p }).analyze()
      assert.deepEqual(
        r.violations.map((v) => `${v.id} ${v.nodes[0].target}`),
        [],
        '下載 ' + at
      )
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight),
        '下載 ' + at + ' 整頁捲動'
      )
    }
    p.on('request', saw)
    if (o.viewport) await list(p)
    assert.match(await take.innerText(), /^下載整個嘉義市\s+0\.\d MB$/)
    assert.ok((await take.boundingBox()).height >= (o.viewport ? 44 : 36))
    await look('還沒按')
    await p.route('**/blocks/chiayi-city-west.json', async (r) => {
      await new Promise((s) => setTimeout(s, 1500))
      await r.abort()
    })
    await take.click()
    await p.waitForFunction(() => /沒有下載完，再按一次/.test(document.querySelector('.fetch').textContent))
    await look('斷線')
    assert.equal(await kept(p), 1)
    await p.unroute('**/blocks/chiayi-city-west.json')
    p.bad = []
    asked.length = 0
    await take.click()
    await gone()
    assert.deepEqual(asked, ['west'], '只補還沒有的')
    assert.equal(await kept(p), 3)
    await p.waitForTimeout(600)
    await look('下載完')
    assert.equal(await p.locator('.ask h1').textContent(), '嘉義市，選哪個社區？')
    assert.equal(await told(p), `${int(total(both.map((d) => d.list.length)))}個社區嘉義市・${big(total(pair.map((t) => t.s[2])))}`)
    if (o.viewport) {
      await p.locator('.go').click()
      await p.waitForTimeout(400)
    }
    await dial(p, { total: 1000 })
    const few = async () => num((await told(p)).match(/[\d,]+/)[0])
    const want = total(both.map(cheap))
    for (let i = 0; i < 50 && (await few()) !== want; i++) await p.waitForTimeout(100)
    /* 電腦忙的時候不只 0.3 秒 */ assert.equal(await few(), want, '兩區照同一套條件一起算')
    asked.length = 0
    await p.reload()
    await ready(p)
    assert.deepEqual(asked, [], '重新整理用存著的')
    if (o.viewport) await list(p)
    assert.equal(await row.count(), 0)
    assert.equal(await p.locator('.ask h1').textContent(), '嘉義市，選哪個社區？')
    await p.route('**/towns.json', async (r) => {
      const x = await r.fetch()
      const d = await x.json()
      const c = d.county.find((c) => c.c === '嘉義市')
      c.v = c.v.split('.')[0] + '.00000000'
      await r.fulfill({ response: x, json: d })
    })
    await p.reload()
    await ready(p)
    if (o.viewport) await p.locator('.body.pulled').waitFor()
    assert.match(await take.textContent(), /嘉義市有新資料，更新/)
    assert.equal(await p.locator('.ask h1').textContent(), '嘉義市，選哪個社區？', '換好之前舊的照用')
    await take.click()
    await gone()
    await p.waitForTimeout(400)
    assert.equal(await kept(p), 3, '舊的一期要清掉')
    if (o.viewport) {
      await p.locator('.go').click()
      await p.waitForTimeout(300)
      await p.locator('.legend [href="#credits"]').click()
      await p.waitForTimeout(300)
    }
    assert.match(await text(p, '.kept'), /嘉義市\s+0\.\d MB\s+刪除/)
    await p.locator('.kept button').click()
    await p.waitForTimeout(500)
    assert.equal(await kept(p), 0)
    if (o.viewport) {
      await p.goBack()
      await p.waitForTimeout(300)
      await list(p)
    }
    assert.equal(await row.count(), 1)
    assert.equal(num((await told(p)).match(/[\d,]+/)[0]), cheap(both[0]), '刪掉就回到這一區')
    await done(p)
  }
  const q = await open('/buy?at=' + town('宜蘭縣羅東鎮').s[0])
  assert.equal(await q.locator('.fetch').count(), 0, '沒有社區的縣市沒有按鈕')
  await done(q)
  console.log('下載整個城市：斷線、重新整理、更新、刪除都對')
}
// 9. 無障礙與窄螢幕：每一頁、每個分頁、手機的每個畫面
const TWO = ['home', 'buy-any']
const folded = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll('.edit label')]
      .filter((l) => {
        const r = document.createRange()
        r.selectNode(l.lastChild)
        return r.getClientRects().length > 1
      })
      .map((l) => l.textContent)
  ) // 選項的字折成兩行的
for (const [name, o, ways = Object.keys(want)] of [
  ['桌機淺色', {}],
  ['桌機深色', { colorScheme: 'dark' }, TWO],
  ['手機', PHONE],
  ['手機深色', { ...PHONE, colorScheme: 'dark' }, TWO],
  ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }, TWO],
  ['手機橫放', { ...PHONE, viewport: { width: 750, height: 330 } }, TWO]
])
  for (const way of ways) {
    const p = await open(way, o)
    const look = async (at) => {
      const r = await new AxeBuilder({ page: p }).analyze()
      assert.deepEqual(
        r.violations.map((v) => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 160)}`),
        [],
        `${name} ${way} ${at}`
      )
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight),
        `${name} ${way} ${at} 整頁捲動`
      )
    }
    await look('打開')
    if (o.viewport) {
      let slider = ''
      await every(p, async (id) => {
        assert.deepEqual(await folded(p), [], `${name} ${way} 選項折行`)
        if (!slider && !(await p.locator('.out').count()) && (await p.locator('.edit input[type=range]').count())) slider = id
      })
      if (way !== 'home') {
        await into(p, 'near')
        await p.locator('#t-seen').click()
        await p.locator('.guests').waitFor()
        await p.waitForTimeout(150)
        await look('外國客景點')
        await p.locator('.out').click()
      }
      await p.locator('.legend [href="#credits"]').click()
      await p.waitForTimeout(250)
      await look('來源')
      await p.goBack()
      for (const g of ['people', 'stay', 'let', 'sub', 'far', 'risk'])
        if (await p.locator('#t-' + g).count()) {
          await into(p, g)
          await p.waitForTimeout(300)
          await look('一組 ' + g)
          await p.locator('.out').click()
        }
      if (slider) {
        const t = p.locator('#' + slider)
        if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click()
        await p.waitForTimeout(350)
        await look('拉桿')
      }
      await list(p)
      await p.waitForTimeout(250)
      await look('清單')
      await first(p)
      await p.waitForTimeout(400)
      await look('一個地方')
      await p.locator('.more-of:not(.into)').click()
      await p.waitForTimeout(250)
    } else {
      for (const id of ['type', 'total', 'rent', 'more', 'people', 'let', 'sub', 'stay', 'near', 'far', 'risk'])
        if (await p.locator('#t-' + id).count()) {
          await p.locator('#t-' + id).click()
          await p.waitForTimeout(150)
          await look('打開 ' + id)
        }
      await p.keyboard.press('Escape')
      await first(p)
      await p.waitForTimeout(100)
    }
    for (const tab of way === 'home' || way.endsWith('any') ? ['area'] : ['area', 'sum']) {
      if (WAYS[way].fields) await set(p, 'tab', tab)
      await look(tab)
    }
    await done(p)
  }
for (const [name, o] of [
  ['桌機淺色', {}],
  ['桌機深色', { colorScheme: 'dark' }],
  ['手機', PHONE],
  ['手機深色', { ...PHONE, colorScheme: 'dark' }],
  ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }],
  ['手機橫放', { ...PHONE, viewport: { width: 750, height: 330 } }]
]) {
  const p = await open('/' + town('新北市板橋區').s[0], o)
  const look = async (at) => {
    const r = await new AxeBuilder({ page: p }).analyze()
    assert.deepEqual(
      r.violations.map((v) => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 160)}`),
      [],
      `選社區 ${name} ${at}`
    )
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight),
      `選社區 ${name} ${at} 整頁捲動`
    )
  }
  await look('打開')
  if (o.viewport) {
    await every(p, async () => assert.deepEqual(await folded(p), [], `選社區 ${name} 選項折行`))
    for (const g of ['near', 'far', 'risk']) {
      await into(p, g)
      await p.waitForTimeout(80)
      await look(g)
      if (g !== 'risk') {
        const one = p.locator('.tile:not(.out, #t-price)').first()
        await one.click()
        await p.waitForTimeout(350)
        await look(g + ' 點開一個')
        await one.click()
      }
    }
    await list(p)
    await p.waitForTimeout(250)
    await look('清單')
  } else {
    await dial(p, { sub: 0, tomb: 8 })
    await look('嫌惡設施')
    await p.locator('#t-near').click()
    await look('附近')
    await p.locator('#t-risk').click()
    await p.locator('#a-wet').click()
    await p.waitForTimeout(400)
    await look('淹水')
    await p.keyboard.press('Escape')
  }
  await p.locator('.hits tbody button').first().click()
  await p.waitForTimeout(400)
  await look('一個社區')
  if (o.viewport) {
    await p.locator('.more-of:not(.into)').click()
    await p.waitForTimeout(250)
    await look('細節')
  }
  await done(p)
}
for (const [name, o] of [
  ['桌機淺色', {}],
  ['桌機深色', { colorScheme: 'dark' }],
  ['手機', PHONE],
  ['手機深色', { ...PHONE, colorScheme: 'dark' }],
  ['320 寬', { ...PHONE, viewport: { width: 320, height: 568 } }],
  ['手機橫放', { ...PHONE, viewport: { width: 750, height: 330 } }]
]) {
  const p = await open('/rent-month?at=' + town('台北市萬華區').s[0], o)
  const look = async (at) => {
    const r = await new AxeBuilder({ page: p }).analyze()
    assert.deepEqual(
      r.violations.map((v) => `${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary.slice(0, 160)}`),
      [],
      `租金地圖 ${name} ${at}`
    )
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight),
      `租金地圖 ${name} ${at} 整頁捲動`
    )
  }
  await p.waitForTimeout(600)
  await look('打開')
  if (o.viewport) {
    await every(p, async () => assert.deepEqual(await folded(p), [], `租金地圖 ${name} 選項折行`))
    await p.locator('#t-rent').click()
    await p.waitForTimeout(300)
    await look('月租')
    await list(p)
    await p.waitForTimeout(300)
  } else {
    await p.locator('#t-kind').click()
    await p.waitForTimeout(150)
    await look('租什麼')
    await p.locator('#t-rent').click()
    await p.waitForTimeout(150)
    await look('月租')
    await p.keyboard.press('Escape')
  }
  await look('清單')
  while (!(await p.locator('.spot:visible, .card:visible').count())) {
    if (o.viewport && !(await p.locator('.body.pulled').count())) await list(p)
    await p.waitForTimeout(300)
    await first(p)
    await p.waitForTimeout(1300)
    await look('點了一列')
  }
  /* 拉遠的時候一列是一區，點了先飛過去 */ if (o.viewport) {
    await p.locator('.more-of:not(.into)').click()
    await p.waitForTimeout(250)
    await look('細節')
  }
  await done(p)
}
console.log('axe 沒有違規，每一種寬度與深淺色都不用整頁捲')
assert.ok(
  JSON.parse(read('blocks/index.json')).special > 0,
  '親友這類特殊交易的名單還沒放進來（data/in/special-sales.csv，make/make-worth.mjs），頁面已經寫不算，先別發布'
)
await browser.close()
