// 每一頁：標題、網址、上色、頁尾、讀不到資料的時候、安盈收租和安盈轉租的首頁、兩頁文字。兩張試算在 letting.test.mjs
import { test } from 'node:test'
import { readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
import { SITES, WAYS, siteOf } from '../../../app/utils/estate/ways.ts'
import old from '../../sites/estate-old.js'
import {
  BASE,
  HOST,
  PHONE,
  app,
  browser,
  counts,
  dial,
  done,
  from,
  int,
  lands,
  liked,
  live,
  num,
  on,
  open,
  pathOf,
  pc,
  ready,
  rev,
  salesOf,
  seen,
  shires,
  spots,
  sums,
  text,
  times,
  titleOf,
  titled,
  told,
  total,
  towns,
  trips,
  turns,
  want,
  years,
  yields
} from './kit.mjs'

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
const HOUSE = (way) => !way.startsWith('rent')
const slug = (o) => live[o.t].s[0]

// 舊網址（scripts/sites/estate-old.js）：每一種都轉到現在的那一頁
test('舊網址都轉到現在的那一頁', async () => {
  for (const [a, z] of [
    ['house/', 'home/'],
    ['house/new-taipei/banqiao', 'home/new-taipei/banqiao'],
    ['house/airbnb', 'estate/'],
    ['house/airbnb/', 'estate/'],
    ['house/airbnb/rent-day', 'lease/rent-day'],
    ['house/airbnb?at=yilan/luodong', 'estate/buy?at=yilan/luodong'],
    ['house/airbnbs', 'home/airbnbs'],
    ['rent/', 'estate/'],
    ['rent/?at=yilan/luodong', 'estate/buy?at=yilan/luodong'],
    ['rent/?from=x', 'estate/buy?from=x'],
    ['rent/buy-month?at=yilan/luodong', 'estate/buy-month?at=yilan/luodong'],
    ['rent/rent', 'lease/rent'],
    ['rent/rent-month?at=new-taipei/banqiao', 'lease/rent-month?at=new-taipei/banqiao'],
    ['rent/rules', 'estate/rules'],
    ['rent/attractions?from=x', 'estate/attractions?from=x']
  ]) {
    const url = (s) => 'https://' + s.replace(/[/]/, '.oingg.com/')
    const r = process.env.LIVE ? await fetch(url(a), { redirect: 'manual' }) : old.fetch(new Request(url(a)))
    assert.equal(r.status, 301, a)
    assert.equal(r.headers.get('location'), url(z))
  }
})

for (const [way, f] of Object.entries(want))
  test(`${titleOf(way)}：標題、上色、符合的地方和筆數`, async () => {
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
  })

// 5. 每一區、每一頁、每一個分頁都打得開，沒有 NaN、undefined
test('每一區、每一頁、每一個分頁都打得開，沒有 NaN、undefined', async () => {
  let seen = 0
  for (const way of ['home', 'buy-day', 'rent-day']) {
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
      for (const w of document.querySelector('[name=mode]') ? ['any', 'day', 'month'] : [null]) {
        if (w) await press('mode', w)
        for (const e of document.querySelectorAll('.t')) {
          e.dispatchEvent(new MouseEvent('click', { bubbles: true }))
          if (!w) await look(e.t.t)
          else {
            await drawn()
            for (const k of w === 'any' ? ['area'] : ['area', 'sum']) {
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
})

// 6. 讀不到資料要說；找不到的網址是 404；標頭在
test('讀不到資料會說，找不到的網址是 404，標頭都在', async () => {
  const c = await browser.newContext()
  const p = await c.newPage()
  await p.route('**/towns.json', (r) => r.abort())
  await p.goto(BASE + '/')
  await p.waitForFunction(
    () => /沒有載入/.test(document.querySelector('.head h2').textContent) && /沒有載入/.test(document.querySelector('.sum p').textContent)
  )
  await c.close()
})

// 三個站各有自己的頁、連到另一站；別站的頁和打錯的是 404
for (const [site, base] of Object.entries(on))
  test(`${site}：自己的頁都在，別站的頁和打錯的是 404`, async () => {
    const r = await fetch(base + { home: '/rent-day', estate: '/rent-day', lease: '/buy' }[site])
    const front = await fetch(base + '/')
    const h = front.headers
    const html = await front.text()
    const { to, ask } = SITES[site]
    const bar = html.match(/<header[\s\S]*?<\/header>/)[0].replace(/<!--.*?-->|<\/?span[^>]*>/g, '')
    assert.match(bar, new RegExp(`<a [^>]*href="/"[^>]*>${SITES[site].name}</a>`))
    assert.match(bar, new RegExp(`<a [^>]*href="${HOST[to]}/"[^>]*>${ask}${SITES[to].name}</a>`))
    assert.doesNotMatch(html, /安盈選房|\{\{/)
    assert.equal(r.status, 404)
    assert.match(await r.text(), /找不到這一頁/)
    assert.equal(h.get('x-robots-tag'), 'noindex')
    assert.match(h.get('content-security-policy'), /default-src 'none'/)
    assert.equal(h.get('set-cookie'), null)
  })

test('每一站沒有別站才有的頁和檔', async () => {
  for (const [site, l] of [
    ['home', ['/rules', '/attractions', '/compare', '/payback', '/visitors.json', '/rents/taipei-daan.json']],
    ['estate', ['/payback', '/new-taipei/banqiao', '/lease/taipei-daan.json']],
    ['lease', ['/compare', '/new-taipei/banqiao', '/blocks/taipei-daan.json']]
  ])
    for (const f of l) assert.equal((await fetch(on[site] + f)).status, 404, `${SITES[site].name}不該有 ${f}`)
})

// 地圖上的街道要連到 OpenStreetMap 的授權頁，另開新視窗；旁邊的資料來源還是在這一頁
for (const size of [{}, PHONE, { ...PHONE, viewport: { width: 320, height: 568 } }])
  test(`${size.viewport?.width ?? 1440} 寬：地圖上的街道連到 OpenStreetMap 的授權頁`, async () => {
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
  })

// 舊 iPhone：往回看的正規式要 iOS 16.4 才看得懂，寫了整頁打不開；畫布上的圓角方塊要 iOS 16，沒有的畫直角，價錢牌照樣掛得上
test('舊 iPhone：沒有往回看的正規式', async () => {
  for (const site of process.env.LIVE ? [] : ['estate', 'lease'])
    for (const f of readdirSync(new URL(`../../../dist/${site}/_nuxt/`, import.meta.url)).filter((f) => f.endsWith('.js')))
      assert.doesNotMatch(await (await fetch(`${on[site]}/_nuxt/${f}`)).text(), /\(\?<[=!]/, f)
})

test('舊 iPhone：沒有 roundRect 也畫得出價錢牌', async () => {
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
})

// 頁尾：每一種頁都剛好一個，公司名稱、統一編號、聯絡我們都在；手機的地圖畫面看不到它，從別頁按「資料來源」會停在來源清單
for (const [site, url, map] of [
  ['home', '/', 1],
  ['home', '/taipei/shilin', 1],
  ['home', '/nothing-here', 0],
  ['estate', '/buy', 1],
  ['estate', '/rules', 0],
  ['estate', '/compare', 0],
  ['lease', '/rent', 1],
  ['lease', '/attractions', 0],
  ['lease', '/payback', 0]
])
  for (const o of [PHONE, {}])
    test(`${site} ${url} 的頁尾剛好一個，手機的地圖畫面看不到它`, async () => {
      const c = await browser.newContext(o)
      const p = await c.newPage()
      await p.goto(on[site] + url)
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
    })

// 安盈收租、安盈轉租的首頁：樣式不碰地圖，兩個入口都在手機第一屏，小地圖的分界跟點進去的地圖一樣
test('收租、轉租的首頁：樣式的名字沒有跟地圖撞到', async () => {
  const css = app('assets/css/estate.css')
  const mine = new Set(
    css
      .slice(css.indexOf('/* 安盈收租、安盈轉租的首頁。'), css.indexOf('.doc { max-width'))
      .match(/\.[a-z][\w-]*(?=[^{}]*\{)/g)
      .map((c) => c.slice(1))
  )
  const map = [
    app('utils/estate/map/map.js'),
    ...readdirSync(new URL('../../../app/components/estate/', import.meta.url))
      .filter((f) => !/^Estate(StartPage|RulesPage|AttractionsPage|PaperPage|LostPage)/.test(f))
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
})

for (const [site, way, h1, calc] of [
  ['estate', 'buy-any', '手上的房子，怎麼租？', '/compare'],
  ['lease', 'rent-any', '租下來再分租，會不會賺？', '/payback']
])
  test(`${SITES[site].name}首頁：兩個入口在手機第一屏，小地圖的分界跟點進去的一樣`, async () => {
    const map = await open(way)
    const cuts = await map
      .locator('.legend .scale')
      .evaluate((e) => [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).map((n) => +n.data))
    await done(map)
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
      await p.goto(on[site] + '/')
      await titled(p, `${h1}｜${SITES[site].name}`)
      assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), HOST[site] + '/')
      assert.equal((await text(p, 'h1')).replace(/\n/g, ''), h1)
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
        [calc, pathOf(way)]
      )
      assert.ok(
        doors.every((d) => d[1] <= p.viewportSize().height),
        name + ' 兩個入口要在第一屏'
      )
      assert.deepEqual(doors[1][2], cuts, name + ' 分界')
      assert.equal(doors[0][2].length, 3)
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
  })

// 兩頁文字：每一種寬度與深淺色。安盈轉租是同一個元件，只看手機
for (const [name, site, o] of [
  ['桌機', 'estate', {}],
  ['桌機深色', 'estate', { colorScheme: 'dark' }],
  ['手機', 'estate', PHONE],
  ['手機深色', 'estate', { ...PHONE, colorScheme: 'dark' }],
  ['320 寬', 'estate', { ...PHONE, viewport: { width: 320, height: 568 } }],
  ['手機', 'lease', PHONE]
])
  for (const at of ['/rules', '/attractions'])
    test(`${SITES[site].name} ${at}（${name}）：不用整頁捲，axe 沒有違規`, async () => {
      const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o })
      const p = await c.newPage()
      p.bad = []
      p.on('pageerror', (e) => p.bad.push(e.message))
      p.on('console', (m) => {
        if (m.type() === 'error') p.bad.push(m.text())
      })
      await p.goto(on[site] + at)
      await p.waitForTimeout(200)
      await titled(p, new RegExp(`｜${SITES[site].name}$`))
      assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), HOST[site] + at)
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
              .map((o) => `${site === 'estate' ? '/buy' : '/rent'}?at=${slug(o)}&from=${land}`)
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
        await p.goto(on[site] + at + '?from=' + encodeURIComponent(lands[2][0]))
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
    })
