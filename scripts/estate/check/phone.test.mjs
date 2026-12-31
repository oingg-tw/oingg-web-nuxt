// 手機的畫面：地圖佔多大、點哪個條件就調哪個、返回鍵一次退一層
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WAYS } from '../../../app/utils/estate/ways.ts'
import {
  FILTERS,
  PHONE,
  arrives,
  big,
  done,
  every,
  first,
  inPhone,
  into,
  list,
  live,
  one,
  open,
  ready,
  salesOf,
  sums,
  text,
  told,
  top,
  total,
  years
} from './kit.mjs'

test('地圖從頭到尾佔大半，點條件、換地方、返回鍵都對', async () => {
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
})

test('換做法、看規定、點名單，返回鍵都回得來', async () => {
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
})

// 連點兩下：全台拉近縣市、縣市裡走進那一區、一區裡拉近點的那裡，都放在看得到的正中間；兩指一起移動，地圖跟著走、不放大
test('連點兩下拉近點的那裡，兩指一起移動不放大', async () => {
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
})

// 矮的、窄的手機一次開三種：圖例會短一點，地圖還是六成五以上，那一行的字都看得到
for (const [width, height] of [
  [320, 568],
  [360, 640],
  [375, 553],
  [390, 664]
])
  test(`${width}×${height} 一次開三種災害：地圖還是六成五以上`, async () => {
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
  })
