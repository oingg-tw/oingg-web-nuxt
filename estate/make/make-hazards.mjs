// 看全台時的災害範圍：把 data/risk/ 每一區的合成一張圖，一種災害、深淺色各一張（data/hazards/<種類>-0.webp 淺色、-1 深色）。一格 200 公尺，走進一區才畫細的
// 用法：node estate/make/make-hazards.mjs（make-risk.mjs、make-salt.mjs 之後；要有 playwright）
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { islands } from '../src/ways.js'
const at = f => new URL('../' + f, import.meta.url), text = f => readFileSync(at(f), 'utf8'), KINDS = ['flood', 'wet', 'fault', 'slide', 'sink', 'salt'], W = 1400, H = 2000 // 畫的是選區那張地圖的 0～2800、0～4000
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => { throw e })
await p.route('http://x/**', r => { const f = new URL(r.request().url()).pathname; return r.fulfill(f === '/' ? { contentType: 'text/html', body: '<canvas></canvas>' } : { contentType: 'text/javascript', body: text('src' + f) }) }); await p.goto('http://x/')
await p.evaluate(async ([W, H, KINDS]) => { const { TONE } = await import('/blocks.js'); window.TONE = TONE; window.inks = Object.fromEntries(KINDS.flatMap(k => [0, 1].map(d => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [`${k}-${d}`, c.getContext('2d')] }))) }, [W, H, KINDS])
const { towns } = JSON.parse(text('data/towns.json'))
for (const t of towns) {
  const s = t.s?.[0] ?? JSON.parse(text('data/blocks/index.json')).towns[towns.indexOf(t)][0], f = s.replace('/', '-') + '.json'; if (!existsSync(at('data/risk/' + f))) continue // 烏坵什麼都沒有
  const h = JSON.parse(text('data/risk/' + f)), { ring } = JSON.parse(text('data/blocks/' + f))
  await p.evaluate(([h, ring, [f, x, y, u, v]]) => {
    const { DEEP, RED, HATCH, SINK, SUNK } = TONE, clip = new Path2D(ring), P = d => new Path2D(d)
    for (const [name, ink] of Object.entries(inks)) {
      const [k, d] = name.split('-'); if (!h[k]?.length && !(k === 'wet' && h.been)) continue
      ink.setTransform(f / 2, 0, 0, f / 2, (u - x * f) / 2, (v - y * f) / 2); ink.save(); ink.clip(clip); ink.translate(...h.at); ink.scale(.01, .01)
      const fill = (p, color, a = 1) => { ink.globalAlpha = a; ink.fillStyle = color; ink.fill(p, 'evenodd') }, dot = ([a, b], r) => { ink.beginPath(); ink.arc(a, b, r, 0, 7); ink.globalAlpha = 1; ink.fill() }
      if (k === 'flood') h.flood.forEach((q, i) => fill(P(q), DEEP[i][d]))
      else if (k === 'sink') h.sink.forEach((q, i) => fill(P(q), SINK[d], i ? 1 - (1 - SUNK[i]) / (1 - SUNK[i - 1]) : SUNK[0]))
      else if (k === 'slide') fill(P(h.slide), HATCH[d], .5)
      else if (k === 'fault') for (const [, q] of h.fault) { fill(P(q), RED[d]); ink.strokeStyle = RED[d]; ink.lineWidth = 400; ink.stroke(P(q)) } // 斷層帶只有兩百公尺寬，畫粗一點全台才看得到
      else if (k === 'wet') { for (const [q] of h.been ?? []) fill(P(q), DEEP[4][d], .45); ink.fillStyle = DEEP[4][d]; for (const q of h.wet ?? []) dot(q, 250) }
      else { ink.fillStyle = RED[d]; for (const q of h.salt) dot(q, 200) }
      ink.restore()
    }
  }, [h, ring, islands(t)])
}
rmSync(at('data/hazards/'), { recursive: true, force: true }); mkdirSync(at('data/hazards/'))
for (const k of KINDS) for (const d of [0, 1]) { const u = await p.evaluate(n => inks[n].canvas.toDataURL('image/webp', .8), `${k}-${d}`), f = at(`data/hazards/${k}-${d}.webp`); writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); console.log(k, d, Math.round(statSync(f).size / 1000), 'KB') }
await b.close()
