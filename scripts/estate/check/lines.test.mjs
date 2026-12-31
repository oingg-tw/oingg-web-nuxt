// 捷運、台鐵、高鐵的線，和國道塞車
import { test } from 'node:test'
import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
import { BASE, PHONE, bare, blocks, browser, done, inPhone, into, open, read, ready, text, told, total, town } from './kit.mjs'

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
test('捷運：每一條都經過它的每一站，打開才畫', async () => {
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
})

// 台鐵、高鐵的線：每一條跟官方里程差不到 3%，每一站都在自己的線上，高鐵站不混在火車站裡；打開才畫，兩條走在一起的地方都看得到
test('台鐵、高鐵：里程、每一站都在自己的線上', async () => {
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
})

// 國道塞車：線順著開車的方向，打開才讀才畫，換時段只剩那個時段的；名牌寫的、點開看到的都跟資料一樣；條件和筆數不變，讀不到再按會重讀
test('國道塞車：順著開車的方向，名牌和點開的都跟資料一樣', async () => {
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
})
