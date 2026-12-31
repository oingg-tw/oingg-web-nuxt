// 選社區：走進一區以後的清單、細節、成交行情
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  HOST,
  PHONE,
  arrives,
  blocks,
  dial,
  done,
  first,
  gap,
  inPhone,
  int,
  into,
  list,
  mid,
  num,
  open,
  opt,
  plus,
  ready,
  set,
  tap,
  text,
  titleOf,
  titled,
  total,
  town
} from './kit.mjs'

const path = (p) => new URL(p.url()).pathname

for (const [name, size] of [
  ['新北市板橋區', [390, 664]],
  ['桃園市中壢區', [375, 553]],
  ['金門縣金城鎮', [320, 568]],
  ['高雄市左營區', null]
])
  test(`${name}：清單、走進去、選一個、返回、前進、重新整理`, async () => {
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
  })

test('手機走進一區再出來，選到的地方還在', async () => {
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
})

// 社區的成交行情：照規則另外重算一次（一個一個比，不分格子），每坪、上下幾 %、用了幾筆、每個月的曲線都要一樣；畫面上寫的、清單和價錢牌的每坪也照同一套
test('成交行情：每坪、上下幾 %、用了幾筆，跟照規則重算的一樣', async () => {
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
        if (g.k === 'e' && l.length >= 3) return [g, [r1(price(l)), 36 - m <= 37 ? 11 : 19, l.length]]
        if (!g.y) return [g, undefined]
        const near = flat
          .filter((o) => o.g.k === g.k && o.g.y && Math.abs(o.m - m) <= 60 && Math.hypot(o.g.x - g.x, o.g.z - g.z) * 100 <= 500)
          .flatMap((o) => o.l)
        return [g, near.length < (g.k === 'e' ? 5 : 10) ? undefined : [r1(price(near)), g.k === 'e' ? 21 : l.length >= 5 ? 32 : 25, near.length, 1]]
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
    ['e11', 'e19', 'e21', 'p25', 'e0', 'p0', 'h0'].every((k) => kinds[k]),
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
})

for (const name of ['花蓮縣花蓮市', '南投縣埔里鎮', '台北市大安區'])
  test(`${name}：每個社區點下去都沒有壞掉的字`, async () => {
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
  })

test('完工以前簽的成交標「預售」', async () => {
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
})

// 放 Airbnb 的也走得進每一區：沒有社區的看得到週邊；在裡面換做法留在那一區；沒有登記的民宿就說
test('安盈收租走得進每一區，沒有社區的看得到週邊', async () => {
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
  await set(q, 'mode', 'month')
  await q.waitForFunction(() => location.pathname === '/buy-month')
  assert.equal(url(), '/buy-month?at=taipei/daan')
  await done(q)
  const r = await open('/rent?at=taipei/daan')
  assert.equal(await text(r, 'h1'), '大安區附近，月租多少？')
  await done(r)
  const s = await open('/buy?at=taipei/shilin')
  await opt(s, 'reg', '1')
  assert.equal(num((await text(s, '.head h2')).match(/[\d,]+/)[0]), (await blocks(town('台北市士林區'))).list.filter((g) => g.k === 'h').length)
  await done(s)
  const j = await open('/buy?at=hualien/jian')
  await first(j)
  const near = await j.locator('.nearby span').allInnerTexts()
  assert.ok(near.includes('登記的民宿') && near.every((v) => v), '附近每一列都有字')
  await done(j)
})
