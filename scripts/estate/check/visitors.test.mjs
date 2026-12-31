// 外國客去過的景點
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { islands } from '../../../app/utils/estate/ways.ts'
import {
  PHONE,
  asked,
  blocks,
  done,
  inPhone,
  int,
  into,
  lands,
  liked,
  live,
  num,
  open,
  pc,
  ready,
  set,
  shires,
  spots,
  tap,
  text,
  told,
  total,
  town,
  turns
} from './kit.mjs'

const regions = lands.slice(0, -1) /* 最後一種是有住民宿的，跟居住地重疊 */

test('名單和資料：比例加權等於全部旅客的，連結和離多遠都對', async () => {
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
})

test('電腦：打開才畫，換一種旅客跟著換', async () => {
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
})

test('手機：讀不到再按一次，換旅客、點景點', async () => {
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
})

// 看全台：一個縣市寫一塊「高雄 29%」，要跟資料一樣；拉了走路幾分鐘換成各縣市符合幾筆。手機的筆數有篩才寫（使用者 2026-12-30：「看名單與46.4萬筆放在那裏意義不明」）
for (const size of [PHONE, { ...PHONE, viewport: { width: 320, height: 568 } }, {}])
  test(`${size.viewport?.width ?? 1440} 寬看全台：一個縣市一塊，跟資料一樣`, async () => {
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
  })

// 安盈收租、安盈轉租每一頁都有這一層：開著的時候換成月租，不會不見；走進一區也是（使用者 2026-12-29：「為什麼切去二房東月租 觀光客選項就消失了」）
test('換成月租、走進一區，這一層不會不見', async () => {
  const p = await open('rent-day')
  const on = () => p.locator('#a-seen').isChecked()
  await tap(p, 'near')
  await p.locator('#a-seen').click()
  await p.locator('.from').waitFor()
  for (const [k, v] of [
    ['mode', 'month'],
    ['mode', 'any'],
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
})

// 名單點進那一區：塗層開著、選的旅客跟著；離景點走路 8 分鐘內有幾筆
for (const [name, i, size] of [
  ['台北市萬華區', 0, null],
  ['新北市瑞芳區', 1, [390, 664]],
  ['台中市西屯區', 3, null],
  ['台中市北區', 3, null],
  ['高雄市鹽埕區', 0, null]
])
  test(`名單點進${name}：塗層開著、選的旅客跟著`, async () => {
    const t = town(name)
    const d = await blocks(t, 'estate')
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
  })
