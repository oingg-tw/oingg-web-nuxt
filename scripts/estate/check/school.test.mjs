// 學區和都更案：選一所學校，學區裡的社區才算；都更案只看位置，不篩
import { test } from 'node:test'
import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
import { PHONE, bare, blocks, done, inPhone, int, into, leases, live, num, on, open, seen, set, text, told, total, town } from './kit.mjs'

const T = town('新北市板橋區')
const D = await blocks(T)
const NAME = { el: '國小', jr: '國中' }
const said = (p) => p.locator('.app [role=status]').textContent()
const has = (o, m, name) => m >= 0 && o.of[m].some((i) => o.s[i][0] === name)
const inside = (k, name) => D.list.filter((_, i) => has(D.district[k], D.district[k].m[i], name))
// 地圖上的一點在螢幕的哪裡
const point = (p, x, z) =>
  p.evaluate(
    ([x, z]) => {
      const m = document.querySelector('.land')
      const b = m.getBoundingClientRect()
      const v = m.getAttribute('viewBox').split(' ').map(Number)
      return [b.x + ((x - v[0]) * b.width) / v[2], b.y + ((z - v[1]) * b.width) / v[2]]
    },
    [x, z]
  )
const touch = async (p, [x, y], small) => {
  await (small ? p.touchscreen.tap(x, y) : p.mouse.click(x, y))
  await p.waitForTimeout(500)
}
const show = async (p, k, small) => {
  if (small) {
    if (!(await p.locator('#t-' + k).count())) await into(p, 'near')
    if ((await p.locator('#t-' + k).getAttribute('aria-expanded')) !== 'true') await p.locator('#t-' + k).click()
  } else {
    if ((await p.locator('#t-near').getAttribute('aria-expanded')) !== 'true') await p.locator('#t-near').click()
    if (!(await p.locator('#a-' + k).isChecked())) await p.locator('#a-' + k).click()
  }
  await p.waitForTimeout(300)
}
const zone = async (p, k, small) => {
  await show(p, k, small)
  await set(p, 'z-' + k, 'zone')
  await p.waitForTimeout(300)
}
const pick = async (p, k, name, small) => {
  if (small) await p.locator('.drop .guests label', { hasText: name.replace(NAME[k], '') }).first().click()
  else await p.locator(`.lay:has(#a-${k}) select`).selectOption(await p.locator(`.lay:has(#a-${k}) option`, { hasText: name }).first().getAttribute('value'))
  await p.waitForTimeout(900)
}

for (const size of [{}, PHONE, { ...PHONE, viewport: { width: 320, height: 568 } }])
  test(`學區 ${size.viewport?.width ?? 1440} 寬：選一所，跟資料一樣；點地圖上的「小」換一所；退到全台還照那一所算`, async () => {
    const small = !!size.viewport
    const p = await open('/new-taipei/banqiao', size)
    const before = await told(p)
    await zone(p, 'el', small)
    assert.equal(await told(p), before, '還沒選哪一所，不篩')
    await pick(p, 'el', '江翠國小', small)
    const want = inside('el', '江翠國小')
    assert.ok(want.length > 100)
    assert.match(bare(await said(p)), new RegExp(`${want.length}個社區`))
    if (small) {
      assert.match(bare(await text(p, '.say')), new RegExp(`學區江翠國小符合${want.length}個社區`))
      assert.ok((await inPhone(p)) >= 0.65, `地圖只有 ${await inPhone(p)}`)
    } else {
      assert.match(bare(await text(p, '.lay:has(#a-el)')), new RegExp(`江翠國小（${want.length}個社區）`))
      assert.match(bare(await text(p, '#t-near')), /附近國小/)
    }
    // 整個學區都在畫面裡
    const [w, h] = [p.viewportSize().width, p.viewportSize().height]
    for (const g of [want.reduce((a, b) => (b.x < a.x ? b : a)), want.reduce((a, b) => (b.z > a.z ? b : a))]) {
      const [x, y] = await point(p, g.x, g.z)
      assert.ok(x > 0 && x < w && y > 48 && y < h * (small ? 0.75 : 1), `選了學校，學區沒有放進畫面 ${x},${y}`)
    }
    // 點別所的牌子
    const other = D.district.el.s.find((s) => s[0] === '文聖國小')
    await touch(p, await point(p, other[1], other[2]), small)
    const now = inside('el', '文聖國小').length
    assert.match(bare(await said(p)), new RegExp(`${now}個社區`), '點地圖上的學校要換成那一所')
    // 國中也選：兩個條件都要符合；共同學區的兩所都算
    await zone(p, 'jr', small)
    await pick(p, 'jr', '江翠國中', small)
    const both = inside('el', '文聖國小').filter((g) => inside('jr', '江翠國中').includes(g)).length
    assert.match(bare(await said(p)), new RegExp(`(^|\\D)${both}個社區`))
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), w)
    if (small) assert.ok((await inPhone(p)) >= 0.65)
    const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()
    assert.deepEqual(violations.map((v) => v.id), [])
    await set(p, 'z-jr', 'walk')
    // 退到全台：板橋的筆數是那個學區的成交，別的縣市是 0
    if (small) await p.locator('.back').click()
    else await p.locator('.up').click()
    await p.waitForTimeout(1200)
    const n = new Map((await seen(p)).map(([k, , n]) => [k, n]))
    const jr = D.walk.jr.m // 國中換回走路，從預設的 10 分鐘開始
    const sales = total(D.list.filter((g, i) => inside('el', '文聖國小').includes(g) && jr[i] !== null && jr[i] <= 10).map((g) => g.s.length))
    assert.equal(n.get('新北市板橋區'), sales, '看全台，照同一所學校數')
    assert.equal(n.get('高雄市左營區'), 0)
    await done(p)
  })

test('學區：社區的細節寫讀哪一所、走路幾分鐘、是不是最近的那一所', async () => {
  const p = await open('/new-taipei/banqiao')
  const o = D.district
  const rows = await p.locator('.hits tbody button').evaluateAll((l) => l.map((b) => b.firstChild.textContent.trim()))
  let shared = 0
  let away = 0
  for (const [i, name] of rows.entries()) {
    const at = D.list.findIndex((g) => name === (g.nm || g.a))
    if (at < 0) continue
    const g = D.list[at]
    const two = o.jr.m[at] >= 0 && o.jr.of[o.jr.m[at]].length > 1
    const far = o.el.m[at] >= 0 && D.walk.el.n[D.walk.el.i[at]].replace(/^市立/, '') !== o.el.s[o.el.of[o.el.m[at]][0]][0]
    if (!(two && shared < 2) && !(far && away < 2)) continue
    await p.locator('.hits tbody button').nth(i).click()
    const s = bare(await text(p, '.card'))
    for (const k of ['el', 'jr'])
      if (o[k].m[at] >= 0) {
        const l = o[k].of[o[k].m[at]]
        assert.ok(s.includes(`${NAME[k]}${l.map((j) => bare(o[k].s[j][0])).join('、')}`), `${g.a} 讀哪一所 ${NAME[k]}`)
        assert.ok(s.includes(`走路約${o[k].w[at].map((v) => (v === null ? '40分鐘以上' : `${v}分鐘`)).join('、')}`), g.a)
        assert.equal(s.includes(`共同學區，可以選一所`), ['el', 'jr'].some((k) => o[k].m[at] >= 0 && o[k].of[o[k].m[at]].length > 1 && !o[k].if[o[k].m[at]]))
      }
    if (far && o.el.of[o.el.m[at]].length === 1) assert.match(s, /最近的是.+，不是這裡的學區/)
    assert.match(s, /115學年度。學校額滿會改分發，以學校通知為準/)
    shared += two
    away += far
    await p.keyboard.press('Escape')
    await p.waitForTimeout(150)
  }
  assert.ok(shared && away, `抽到的社區沒有共同學區（${shared}）或最近的不是自己學區的（${away}）`)
  await done(p)
})

test('學區：有條件的寫出來，不說可以選一所；好幾所同一句的只寫一次', async () => {
  for (const [url, word, want] of [
    ['/new-taipei/yonghe', '身分證尾數', /國中永和國中、福和國中永和國中：身分證尾數單號福和國中：身分證尾數雙號走路約/],
    ['/new-taipei/tamsui', '剛調整過', /國小新市國小、淡海國小、育英國小里鄰剛調整過，請問學校走路約/]
  ]) {
    const p = await open(url)
    await p.locator('.hits tbody button', { hasText: /./ }).first().waitFor()
    const rows = p.locator('.hits tbody button')
    let s = ''
    for (let i = 0; i < 20 && !s.includes(word); i++) {
      await rows.nth(i).click()
      s = bare(await text(p, '.card'))
      await p.keyboard.press('Escape')
      await p.waitForTimeout(150)
    }
    assert.match(s, want)
    await done(p)
  }
})

test('學區：沒有公布的縣市按不下去，走路照常', async () => {
  for (const size of [{}, PHONE]) {
    const small = !!size.viewport
    const p = await open('/tainan/east', size)
    await show(p, 'el', small)
    assert.ok(await p.locator('[name=z-el][value=zone]').isDisabled())
    assert.match(bare(await p.locator('.seg:has([name=z-el])').innerText()), /走路學區沒有資料/)
    assert.equal(await p.locator('#c-el').count(), 1)
    await done(p)
  }
})

test('學區：台中只有國中；台北的國小沒寫哪一年，新竹縣的兩份不同年', async () => {
  for (const [url, want] of [
    ['/taichung/beitun', /^學區國中(?!.*國小[^）]*走路約).*115學年度。學校額滿/],
    ['/taipei/daan', /^學區國小.*國中.*國小的表沒寫哪一年，國中是115學年度。學校額滿/],
    ['/hsinchu/zhubei', /^學區國小.*國中.*國小是114學年度，國中是113學年度。學校額滿/]
  ]) {
    const p = await open(url)
    await p.locator('.hits tbody button').first().click()
    const s = bare(await text(p, '.card'))
    assert.match(s.slice(s.indexOf('學區國'), s.indexOf('以學校通知為準')), want, url)
    if (url.includes('beitun')) {
      await show(p, 'el', false)
      assert.ok(await p.locator('[name=z-el][value=zone]').isDisabled())
      await zone(p, 'jr', false)
      assert.ok((await p.locator('.lay:has(#a-jr) option').count()) > 5)
    }
    await done(p)
  }
})

test('租金地圖：選一所，跟租約的資料一樣', async () => {
  const p = await open('/rent-month?at=new-taipei/banqiao', PHONE)
  await zone(p, 'el', true)
  await pick(p, 'el', '江翠國小', true)
  const f = await leases(T)
  const n = total(f.list.filter((_, i) => has(f.district.el, f.district.el.m[i], '江翠國小')).map((g) => g.s.filter((s) => s[5] === 0).length))
  assert.ok(n > 20)
  assert.match(bare(await text(p, '.say')), new RegExp(`符合${n}份租約`))
  await done(p)
})

for (const size of [{}, PHONE, { ...PHONE, viewport: { width: 320, height: 568 } }])
  test(`都更案 ${size.viewport?.width ?? 1440} 寬：打開不篩，點一個看得到戶數和樓層，關掉回到原來的地方`, async () => {
    const small = !!size.viewport
    const p = await open('/new-taipei/banqiao', size)
    const mine = D.poi.renew.filter((o) => o[4].t === D.i)
    assert.equal(live[D.i].v, mine.length)
    const before = await told(p)
    await show(p, 'renew', small)
    assert.equal(await told(p), before, '都更案不拿來篩')
    assert.match(bare(await text(p, '.drop')), small ? new RegExp(`2019年以後核定${mine.length}案`) : new RegExp(`2019年以後核定的${mine.length}案`))
    const [n, x, z, , o] = mine.find((o) => o[4].u && o[4].f)
    await touch(p, await point(p, x, z), small)
    const s = bare(await text(p, '.road'))
    assert.ok(s.startsWith(bare(n) + `${o.d.slice(0, 4)}年${+o.d.slice(5)}月核定・拆掉重建`), s)
    assert.ok(s.includes(`戶數${int(o.u)}戶`) && s.includes('核定不等於已經動工') && /樓層地上\d/.test(s), s)
    assert.match(await p.locator('.road a').getAttribute('href'), new RegExp(`^https://twur\\.nlma\\.gov\\.tw/.+/${o.l}$`))
    if (small) assert.ok((await inPhone(p)) >= 0.65, `點開一案，地圖只有 ${await inPhone(p)}`)
    await p.locator('.road .x').click()
    await p.waitForTimeout(300)
    assert.equal(await p.locator('.road').count(), 0)
    if (small) assert.equal(await p.evaluate(() => document.activeElement.id), 't-renew')
    await done(p)
  })

test('都更案：附近沒有的地方說圖上沒有；說明和出處都在', async () => {
  const p = await open('/hualien/hualien')
  await p.locator('#t-near').click()
  const here = await blocks(town('花蓮縣花蓮市'))
  assert.equal(/圖上沒有/.test(await text(p, '.lay:has(#a-renew)')), !here.poi.renew?.length)
  const src = bare(await p.locator('#sources').textContent())
  for (const s of ['核定是計畫通過了，不等於已經動工', '民間都更事業', '臺北市中小學校學區', '學校額滿會改分發到別所']) assert.ok(src.includes(s), s)
  await done(p)
  assert.ok(num(String(live.filter((t) => t.v).length)) && on.home)
})
