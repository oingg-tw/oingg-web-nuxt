// 都市計畫的分區：只有台北市、新北市、台中市。社區是哪一種跟畫的圖一樣；打開就塗、再點就拿掉；選一種，筆數跟檔案一樣
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BASE, PHONE, bare, blocks, done, first, int, leases, letting, list, live, on, open, opt, still, text, told, town } from './kit.mjs'

const file = (t) => `${BASE}/risk/${t.s[0].replace('/', '-')}.json`
const NAMES = ['住宅區', '商業區', '工業區']

test('每個社區在哪一種分區，跟畫的圖一樣；沒有圖的縣市整個沒有', async () => {
  for (const name of ['新北市中和區', '台北市中山區', '台中市西屯區']) {
    const t = town(name)
    const d = await blocks(t)
    const h = await (await fetch(file(t))).json()
    assert.equal(d.zoning.length, d.list.length)
    assert.ok(d.risk.includes('zoning') && h.zoning.length === 3, name)
    const p = await open('/' + t.s[0])
    // 畫的圖上，那個點和旁邊 24 公尺內有哪幾種。門牌落在這一區界線外的，那塊地畫在隔壁區的檔裡，不比
    const near = await p.evaluate(
      ([l, zones, at, edge]) => {
        const ring = new Path2D(edge)
        const c = document.createElement('canvas').getContext('2d')
        const s = zones.map((d) => new Path2D(d))
        const turn = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8)
        return l.map(([x, z]) => {
          const hit = (r) => s.flatMap((p, k) => (turn.some((a) => c.isPointInPath(p, (x - at[0]) * 100 + Math.cos(a) * r, (z - at[1]) * 100 + Math.sin(a) * r)) ? [k + 1] : []))
          return c.isPointInPath(ring, x, z) && [hit(0), [...new Set([4, 8, 12, 16, 20, 24].flatMap(hit))]]
        })
      },
      [d.list.map((g) => [g.x, g.z]), h.zoning, h.at, d.ring]
    )
    const count = [0, 0, 0, 0]
    d.zoning.forEach((k, i) => {
      if (typeof k === 'number') count[k]++
      if (!near[i]) return
      const [on, by] = near[i]
      if (k > 0) assert.ok(on.includes(k) || by.includes(k), `${name} ${d.list[i].a} 寫${NAMES[k - 1]}，圖上是 ${on}`)
      else assert.ok(!on.length || by.length > on.length || typeof k === 'string', `${name} ${d.list[i].a} 圖上有 ${on}，沒有寫`)
    })
    assert.ok(count[1] > 500 && count[2] > 50 && count[0] < d.list.length * 0.1, `${name} ${count}`)
    await done(p)
  }
  for (const name of ['桃園市龜山區', '花蓮縣花蓮市']) {
    const d = await blocks(town(name))
    assert.ok(!d.zoning && !d.risk.includes('zoning') && !d.poi.indu, name + '沒有分區圖')
  }
})

for (const size of [undefined, PHONE])
  test(`分區 ${size ? '手機' : '電腦'}：打開就塗、再點一次拿掉；選商業區，走進去和看全台都跟檔案一樣`, async () => {
    const t = town('台北市中山區')
    const d = await blocks(t)
    const want = d.list.filter((_, i) => d.zoning[i] === 2)
    const p = await open('/' + t.s[0], size)
    const before = await told(p)
    const lit = () => p.locator('#t-zoning').evaluate((e) => e.classList.contains('lit'))
    const drawn = p.waitForResponse(file(t))
    await p.locator('#t-zoning').click()
    await drawn
    assert.ok(await lit())
    if (size) assert.match(bare(await text(p, '.say')), /^分區工業區$/)
    else {
      assert.match(bare(await text(p, '.legend')), /分區住宅區商業區工業區/)
      await p.locator('h1').click()
      assert.ok(await lit(), '點旁邊收起來，顏色要留著')
      await p.locator('#t-zoning').click()
    }
    await p.locator('#t-zoning').click()
    assert.ok(!(await lit()), '再點一次沒有拿掉')
    assert.equal(await told(p), before, '只塗顏色，不能改結果')
    await opt(p, 'zoning', 2)
    await p.waitForTimeout(200)
    assert.match(bare(await text(p, '.say')), new RegExp(`符合${int(want.length)}個社區`))
    // 細節寫的是商業區
    await (size ? list(p) : p.keyboard.press('Escape'))
    await first(p)
    if (size) await p.locator('.more-of').first().click()
    await p.waitForTimeout(300)
    assert.match(bare(await p.locator('dl', { hasText: '管理組織' }).innerText()), /^都市計畫商業區台北市2025年1月的分區圖/)
    await p.goto(BASE + '/')
    await p.waitForFunction(() => document.querySelectorAll('.t').length > 300)
    await still(p)
    const seen = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.t')].map((e) => [e.t.c + e.t.t, e.t.cnt])))
    assert.equal(
      seen['台北市中山區'],
      want.reduce((n, g) => n + g.s.length, 0)
    )
    assert.ok(seen['台中市北屯區'] > 100, '台中也有圖')
    assert.equal(seen['桃園市桃園區'], null, '沒有分區圖的地方，不能說沒有')
    await done(p)
  })

test('分區：沒有圖的縣市說沒有資料；二房東的租金地圖也能選', async () => {
  const m = await open('/hualien/hualien', PHONE)
  await m.locator('#t-zoning').click()
  assert.match(bare(await text(m, '.say')), /^這裡沒有資料/)
  await done(m)
  const p = await open('/hualien/hualien')
  await opt(p, 'zoning', 2)
  assert.equal(await text(p, '.note'), '花蓮市沒有分區的資料')
  await done(p)
  const t = letting[live.findIndex((t) => t.t === '中和區')]
  const d = await leases(t)
  const whole = (g) => g.s.filter((s) => s[5] === 0).length
  const want = d.list.reduce((n, g, i) => n + (d.zoning[i] === 1 ? whole(g) : 0), 0)
  const q = await open(`/rent?at=${t.s[0]}`)
  await q.locator('#t-more').click()
  await q.locator('#a-zoning').check()
  assert.match(bare(await text(q, '.legend')), /分區住宅區商業區工業區/, '收在「更多」裡也能只塗顏色')
  await opt(q, 'zoning', 1)
  await q.keyboard.press('Escape')
  await q.goto(on.lease + '/rent')
  await q.waitForFunction(() => document.querySelectorAll('.t').length > 300)
  await still(q)
  assert.equal(await q.evaluate(() => [...document.querySelectorAll('.t')].find((e) => e.t.t === '中和區').t.cnt), want)
  await done(q)
})
