// 走路範圍、嫌惡設施太近的地方
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blocks, dial, done, open, town } from './kit.mjs'

// 走路範圍：選了兩種，兩種都走得到的地方最深，只有一種的次之；離嫌惡設施太近的減色：有金色的淡一半、還看得到，沒有金色的才是灰的。拿社區站的那一點看底圖有多亮，走得到走不到照檔案
for (const colorScheme of ['light', 'dark'])
  test(`${colorScheme === 'dark' ? '深色' : '淺色'}：兩種都走得到的最深，離嫌惡設施太近的淡掉`, async () => {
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
  })
