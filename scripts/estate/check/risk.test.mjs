// 災害與海砂屋
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { FLOOD_SIM } from '../../../app/utils/estate/ways.ts'
import { doors } from '../make/make-salt.mjs'
import { file } from '../files.mjs'
import { BASE, PHONE, bare, blocks, done, first, inPhone, int, into, list, open, ready, text, told, town } from './kit.mjs'

// 災害範圍：檔案打開才讀；每個社區在不在範圍裡，用瀏覽器拿畫的那份圖再判斷一次（畫的圖簡化過，離邊 10 公尺內的可以差）；打開哪一種都不能改結果
for (const name of ['台中市豐原區', '台南市永康區', '台北市北投區', '花蓮縣花蓮市', '彰化縣溪州鄉'])
  test(`${name}：每個社區在不在範圍裡，跟畫的圖一樣`, async () => {
    const t = town(name)
    const d = await blocks(t)
    const h = await (await fetch(`${BASE}/risk/${t.s[0].replace('/', '-')}.json`)).json()
    const p = await open('/' + t.s[0], PHONE)
    const now = () => told(p)
    const before = await now()
    assert.deepEqual(
      d.risk,
      ['flood', 'wet', 'fault', 'slide', 'sink', 'salt', 'zoning'].filter((k) => h[k]),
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
  })

// 海砂屋：只有台北市。每個社區離最近的一案幾公尺另外算一次；細節寫離多遠、名冊上的門牌，別的縣市不寫這一列
test('海砂屋：離最近的一案幾公尺、名冊上的門牌', async () => {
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
})
