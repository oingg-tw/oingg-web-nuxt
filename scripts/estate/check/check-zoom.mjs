// 從全台一路放大到社區、再縮回來，逐格量有沒有突然跳：把上一格照這一格的位置和大小搬過去，還是不一樣的地方佔地圖幾 %。先縮成四分之一再比，細線和字的邊差一點點不算。
// 用法：node scripts/estate/check/check-zoom.mjs（先跑 scripts/sites/export.mjs；SHOTS=資料夾 會把每一格存下來，FILM=1 印出每一格）。時間是假的，一格 16 毫秒，慢的電腦也量得到一樣的結果
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../../sites/serve.mjs'
const at = (f) => new URL('../../../dist/' + f, import.meta.url)
const on = { home: await serve('home'), estate: await serve('estate'), lease: await serve('lease') }
const FRAME = 16
const browser = await chromium.launch()
const lab = await (await browser.newContext()).newPage()
const towns = JSON.parse(readFileSync(at('home/towns.json'), 'utf8')).towns
// 兩格的差：box 是地圖上沒有被按鈕、卡片蓋住的那一塊
const compare = (a, b, u, v, box) =>
  lab.evaluate(
    async ({ a, b, u, v, box }) => {
      const load = async (s) => createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob())
      const [p, q] = [await load(a), await load(b)]
      const W = q.width >> 2
      const H = q.height >> 2
      const draw = (f) => {
        const c = new OffscreenCanvas(W, H)
        const i = c.getContext('2d', { willReadFrequently: true })
        i.fillStyle = '#f0f'
        i.fillRect(0, 0, W, H)
        f(i)
        return i.getImageData(0, 0, W, H).data
      }
      const small = (i, s, x, y, f) => {
        i.imageSmoothingQuality = 'high'
        i.drawImage(s, x, y, W * f, H * f)
      }
      const f = u.k / v.k
      const m = draw((i) => {
        small(i, p, (u.x - v.x) / v.k / 4, (u.y - v.y) / v.k / 4, f)
      })
      const n = draw((i) => small(i, q, 0, 0, 1))
      let all = 0
      let off = 0
      for (let y = box[1] >> 2; y < box[3] >> 2; y++)
        for (let x = box[0] >> 2; x < box[2] >> 2; x++) {
          const i = (y * W + x) * 4
          if (m[i] > 235 && m[i + 1] < 20 && m[i + 2] > 235) continue
          all++
          if (Math.abs(m[i] - n[i]) + Math.abs(m[i + 1] - n[i + 1]) + Math.abs(m[i + 2] - n[i + 2]) > 40) off++
        }
      return all ? (off / all) * 100 : 0
    },
    { a, b, u, v, box }
  )
async function film(name, site, url, size, act, wait = 200) {
  const phone = size[0] < 500
  const c = await browser.newContext({ viewport: { width: size[0], height: size[1] }, isMobile: phone, hasTouch: phone })
  const p = await c.newPage()
  const cdp = await c.newCDPSession(p)
  const held = []
  let now = 0
  p.on('pageerror', (e) => {
    throw e
  })
  await p.addInitScript(() => {
    window.moves = 0
    addEventListener('pointermove', () => moves++, true)
    const run = Element.prototype.animate
    Element.prototype.animate = function (...a) {
      const m = run.apply(this, a)
      m.pause()
      return m
    }
  }) // 淡入一出生就停住：電腦忙的時候，等 hold 去停已經跑完了，看起來像一格跳過去
  await p.clock.install()
  await p.goto(on[site] + url)
  await p.waitForFunction(
    () =>
      document.querySelectorAll('.t').length > 300 &&
      /\d/.test(document.querySelector('.sum p').textContent) &&
      !document.querySelector('.app').classList.contains('arriving') &&
      !document.querySelector('.map').classList.contains('busy')
  )
  await p.waitForTimeout(900)
  await p.clock.pauseAt(Date.now() + 5000)
  await p.route(/\/(blocks|walk|risk|lease|base)\//, (r) => held.push([now + wait, r])) // 一區的檔當作要 200 毫秒才到
  const look = () =>
    p.evaluate(() => {
      const m = document.querySelector('.map').getBoundingClientRect()
      const v = document.querySelector('.land').getAttribute('viewBox').split(' ').map(Number)
      const low = document.querySelector('.tune').getBoundingClientRect()
      return {
        x: v[0],
        y: v[1],
        k: v[2] / m.width,
        left: m.left,
        top: m.top,
        w: m.width,
        h: low.width && low.top > m.top + 9 && low.left < m.right - 1 ? low.top - m.top : m.height,
        in: document.querySelector('.map').classList.contains('in'),
        veil: +getComputedStyle(document.querySelector('.streets')).opacity,
        names: [...document.querySelectorAll('.names text')].map((e) => e.firstChild.data)
      }
    })
  const shots = []
  const o = {
    p,
    cdp,
    look,
    size,
    async tick(n = 1, note = '') {
      for (; n--;) {
        now += FRAME
        for (const [i, [t, r]] of [...held.entries()].reverse())
          if (t <= now) {
            held.splice(i, 1)
            await r.continue()
            await p.waitForResponse(() => true, { timeout: 2000 }).catch(() => {})
            await p.waitForTimeout(60)
          }
        await p.clock.runFor(FRAME)
        const hold = (ms) =>
          p.evaluate((ms) => {
            let n = 0
            for (const a of document.getAnimations()) {
              const end = a.effect.getComputedTiming().endTime
              if (a.mine !== true) {
                a.pause()
                a.currentTime = 0
                a.mine = a.mine ? true : 1
                n++
              } else if (ms) {
                const t = a.currentTime + ms
                if (t >= end) a.finish()
                else a.currentTime = t
              }
            }
            return n
          }, ms)
        let fresh = await hold(FRAME)
        while (fresh) {
          await p.screenshot()
          fresh = await hold(0)
        } // 剛開始的動畫要拍過一次才真的停下來，再退回開頭；慢一拍才開始的也要停住，不然會照真的時間跑
        const v = await look()
        const png = (await p.screenshot({ clip: { x: v.left, y: v.top, width: v.w, height: v.h } })).toString('base64')
        shots.push({ v, png, note })
      }
    }
  }
  await o.tick(1)
  await act(o)
  await o.tick(40, '停手')
  const out = []
  for (let i = 1; i < shots.length; i++) {
    const { v, png, note } = shots[i]
    const u = shots[i - 1]
    out.push({
      i,
      ms: i * FRAME,
      k: v.k,
      grow: Math.max(u.v.k / v.k, v.k / u.v.k),
      in: v.in,
      veil: v.veil,
      note,
      swap: v.names.filter((s) => !u.v.names.includes(s)).length + u.v.names.filter((s) => !v.names.includes(s)).length,
      off: await compare(u.png, png, u.v, v, [0, phone ? 64 : 0, Math.floor(v.w) - (phone ? 0 : 64), Math.floor(v.h) - (phone ? 44 : 56)])
    })
  }
  out.forEach((s, i) => {
    const near = [-2, -1, 1, 2].map((j) => out[i + j]?.off ?? 0).sort((a, b) => a - b)
    s.jump = Math.max(0, s.off - (near[1] + near[2]) / 2)
  }) // 字和牌子固定大小，放大時每一格本來就差一點；比前後四格的中間值多出來的才是跳（連著兩格一起跳也抓得到）
  if (process.env.SHOTS) {
    const d = `${process.env.SHOTS}/${name}`
    mkdirSync(d, { recursive: true })
    shots.forEach((s, i) => writeFileSync(`${d}/${String(i).padStart(3, '0')}.png`, Buffer.from(s.png, 'base64')))
  }
  const flat = out.filter((s) => !s.in && s.k < 0.24 && s.veil < 0.9).length * FRAME
  const worst = [...out]
    .sort((a, b) => b.off - a.off)
    .slice(0, 8)
    .sort((a, b) => a.i - b.i)
  const sum = out.filter((s) => s.off > 6).length
  console.log(
    `\n${name}：${out.length} 格，一格突然多出來最多 ${Math.max(...out.map((s) => s.jump)).toFixed(1)}%，一格放大最多 ${Math.max(...out.map((s) => s.grow)).toFixed(2)} 倍，跳超過 6% 的 ${sum} 格，地名一格換 6 個以上的 ${out.filter((s) => s.swap > 5).length} 格${flat ? `，放大到只剩色塊 ${flat} 毫秒` : ''}；最大的幾格：\n` +
      worst
        .map(
          (s) =>
            `  第 ${s.i} 格（${s.note}，一像素 ${(s.k * 100).toFixed(1)} 公尺，${s.in ? '社區' : '選區'}）${s.off.toFixed(1)}%（多出 ${s.jump.toFixed(1)}）${s.swap ? `，地名換 ${s.swap} 個` : ''}`
        )
        .join('\n')
  )
  if (process.env.FILM) console.log(out.map((s) => `${s.i}:${s.off.toFixed(1)}${s.swap ? '/' + s.swap : ''}`).join(' '))
  await c.close()
  return { name, jump: Math.max(...out.map((s) => s.jump)), grow: Math.max(...out.map((s) => s.grow)), flat }
}
// 某一區在畫面上的位置
const spot = async (o, t) => {
  const v = await o.look()
  const [x, y] = towns.find((z) => z.c + z.t === t).x
  return [(x - v.x) / v.k + v.left, (y - v.y) / v.k + v.top]
}
// 手指的移動要等瀏覽器真的畫一格才送到頁面，電腦忙的時候會晚到、好幾步併成一格，所以等它到了再往下
const touch = async (o, type, pts) => {
  const got = () => o.p.evaluate(() => moves)
  const was = await got()
  await o.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
  for (let i = 0; type === 'touchMove' && i < 20 && (await got()) === was; i++) await o.p.screenshot()
}
// 兩指：一次放大（或縮小）三倍，20 格，放開手 6 格再來一次
const pinch = async (o, [x, y], times, out) => {
  for (let n = 0; n < times; n++) {
    const a = out ? 90 : 30
    const z = out ? 30 : 90
    await touch(o, 'touchStart', [
      [x - a, y],
      [x + a, y]
    ])
    for (let i = 1; i <= 20; i++) {
      const d = a * (z / a) ** (i / 20)
      await touch(o, 'touchMove', [
        [x - d, y],
        [x + d, y]
      ])
      await o.tick(1, `${out ? '縮小' : '放大'}第 ${n + 1} 次`)
    }
    await touch(o, 'touchEnd', [])
    await o.tick(6, `第 ${n + 1} 次放手`)
  }
}
const wheel = async (o, [x, y], times, out) => {
  await o.p.mouse.move(x, y)
  for (let n = 0; n < times; n++) {
    await o.p.mouse.wheel(0, out ? 100 : -100)
    await o.tick(4, `滾輪${out ? '縮小' : '放大'}`)
  }
}
const button = async (o, z, times) => {
  for (let n = 0; n < times; n++) {
    await o.p.locator(`.zoom [aria-label=${z > 1 ? '放大' : '縮小'}]`).dispatchEvent('click')
    await o.tick(20, `按 ${z > 1 ? '＋' : '−'}`)
  }
}
// 一根手指往左上拖四次，每次 20 格，放開停一下
const drag = async (o, times) => {
  for (let n = 0; n < times; n++) {
    await touch(o, 'touchStart', [[300, 420]])
    for (let i = 1; i <= 20; i++) {
      await touch(o, 'touchMove', [[300 - 11 * i, 420 - 9 * i]])
      await o.tick(1, `拖第 ${n + 1} 次`)
    }
    await touch(o, 'touchEnd', [])
    await o.tick(24, `拖第 ${n + 1} 次放手`)
  }
}
export const PHONE = [390, 664]
export const PC = [1440, 900]
export const only = process.argv[2]
const runs = {
  '手機兩指放大，西屯': () => film('手機兩指放大，西屯', 'home', '/', PHONE, async (o) => pinch(o, await spot(o, '台中市西屯區'), 5)),
  '手機兩指縮小，西屯': () => film('手機兩指縮小，西屯', 'home', '/taichung/xitun', PHONE, async (o) => pinch(o, [195, 260], 4, true)),
  '電腦滾輪放大，板橋': () =>
    film('電腦滾輪放大，板橋', 'home', '/', PC, async (o) => {
      await wheel(o, await spot(o, '新北市板橋區'), 26)
    }),
  '電腦滾輪縮小，板橋': () =>
    film('電腦滾輪縮小，板橋', 'home', '/new-taipei/banqiao', PC, async (o) => {
      await wheel(o, [920, 480], 20, true)
    }),
  '手機按鈕，收租': () =>
    film('手機按鈕，收租', 'estate', '/buy', PHONE, async (o) => {
      await button(o, 1.6, 7)
    }),
  '手機兩指放大，租金地圖': () =>
    film('手機兩指放大，租金地圖', 'lease', '/rent-month', PHONE, async (o) => pinch(o, await spot(o, '台中市西屯區'), 5)),
  '電腦滾輪縮小，租金地圖': () =>
    film('電腦滾輪縮小，租金地圖', 'lease', '/rent-month?at=new-taipei/banqiao', PC, async (o) => {
      await wheel(o, [920, 480], 14, true)
    }),
  '手機拖曳，租金地圖': () =>
    film('手機拖曳，租金地圖', 'lease', '/rent-month?at=taipei/zhongzheng', PHONE, async (o) => {
      await button(o, 0.625, 2)
      await drag(o, 4)
    }),
  '手機拖曳，選家': () =>
    film('手機拖曳，選家', 'home', '/taipei/zhongzheng', PHONE, async (o) => {
      await button(o, 0.625, 1)
      await drag(o, 4)
    })
}
const all = []
for (const [name, run] of Object.entries(runs)) if (!only || name.includes(only)) all.push(await run())
await browser.close()
// 2026-12-29 改之前：一格突然多出來 55～99%、一格放大到 1.6 倍、只剩色塊 1.2 秒
const bad = all.filter((r) => r.jump > 30 || r.grow > 1.15 || r.flat > 500)
console.log(bad.length ? `\n有突然跳的：${bad.map((r) => r.name).join('、')}` : '\n每一段都沒有突然跳')
process.exit(bad.length ? 1 : 0)
