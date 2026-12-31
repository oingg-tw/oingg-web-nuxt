// 地圖：放大縮小、滑到隔壁、點隔壁、區名、沒讀進來的區
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FLOOD_SIM } from '../../../app/utils/estate/ways.ts'
import {
  BASE,
  PHONE,
  arrives,
  bare,
  big,
  blocks,
  browser,
  cnt,
  dial,
  done,
  inPhone,
  int,
  into,
  isle,
  live,
  open,
  pathOf,
  ready,
  text,
  titleOf,
  titled,
  told,
  town
} from './kit.mjs'

// 4. 滾輪放大、點地圖選得到對的地方；沒有民宿的地方說清楚，換看月租
test('滾輪放大、點地圖選得到對的地方', async () => {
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
})

// 電腦點一個社區，地圖上馬上標出是哪一個
test('電腦點一個社區，地圖上馬上標出是哪一個', async () => {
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
})

// 打開淹水模擬、嫌惡設施，圈圈還在（以前一打開就全部變成點）；房價、租金關掉，地圖上的就收起來，數字、清單不變，再按回來
for (const [url, name, start] of [
  ['/taipei/zhongzheng', '房價', 'home'],
  ['/rent-month?at=taipei/zhongzheng', '租金', 'rent-month']
])
  for (const o of [{}, PHONE])
    test(`${name}（${o.viewport ? '手機' : '電腦'}）：打開圖層圈圈還在，關掉就收起來，數字不變`, async () => {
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
    })

// 同一個地方、同一個比例，縮小經過和放大經過要是同一張圖（使用者 2026-12-30：「明明是同樣焦距，只是因為方向不同，看到的就不同？」）；從文山區滑到沒有社區的石碇，還是同一張街道圖
for (const [url, start] of [
  ['/taipei/zhongzheng', 'home'],
  ['/rent-month?at=taipei/zhongzheng', 'rent-month']
])
  for (const o of [{}, PHONE])
    test(`${start}（${o.viewport ? '手機' : '電腦'}）：縮小經過和放大經過是同一張圖`, async () => {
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
    })

test('滑到沒有社區的石碇，還是街道圖', async () => {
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
})

// 在一區裡點隔壁：走進那一區，返回鍵回來；隔壁沒有社區的，退回選區寫原因
for (const o of [PHONE, {}])
  test(`${o.viewport ? '手機' : '電腦'}點隔壁那一區會走進去，返回鍵回得來`, async () => {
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
  })

// 中華路二段停在正中間，從一區一路縮小到整個大台北：中心點在畫面裡的區，名字一個都不能少，也不能疊在一起；走進哪一區，那一區也要寫（2026-12-29 使用者看得到大安、三重、板橋，沒有萬華）。還在一區裡的時候，看得到的區都要亮著（同一天他的截圖：中正、板橋、三重亮著，夾在中間的萬華是暗的）
for (const url of ['/buy?at=taipei/zhongzheng', '/rent-month?at=taipei/wanhua'])
  for (const o of [PHONE, {}])
    test(`${url}（${o.viewport ? '手機' : '電腦'}）：一路縮小，看得到的區都有名字、都亮著、沒有疊到`, async () => {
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
        // 字換位置時舊的淡出、新的淡入，同一個名字會有兩塊，等淡完
        await p.waitForFunction(() => !document.querySelector('.names').getAnimations({ subtree: true }).some((a) => a.playState === 'running'))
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
    })

// 路的兩邊是兩區（中華路：萬華、中正）：兩邊的社區照同一套條件一起亮，亮不亮拿檔案另外算；點對面的社區，地圖不動，換成那一區；只讀看得到的，不是整個大台北
for (const o of [{}, PHONE])
  test(`${o.viewport ? '手機' : '電腦'}：路的兩邊是兩區，照同一套條件一起亮`, async () => {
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
  })

// 沒讀進來的區也看得到街道，壓暗而已；讀不到底圖就只有空地，其他照常。三重在士林的手機畫面左下角，讓它的檔讀不到
test('沒讀進來的區也看得到街道，讀不到底圖其他照常', async () => {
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
})

// 放大到一區自己讀那一區的社區，筆數跟外面寫的一樣；滑到隔壁換隔壁的，縮小退回選區
for (const [start, sub] of [
  ['home', ''],
  ['buy-any', '/buy?at=']
])
  test(`${start}：放大到一區自己讀那一區，滑到隔壁換隔壁的，縮小退回選區`, async () => {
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
  })

// 網路慢的時候：那一區還沒到，不先閃一下「選哪一區」
test('網路慢的時候不先閃一下「選哪一區」', async () => {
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
})

test('一區的檔讀不到，退回選區並寫原因', async () => {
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
}) // 讀不到那一區就停在選區
