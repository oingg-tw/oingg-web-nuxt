// 看全台時的災害範圍和都市計畫分區：把 data/risk/ 每一區的合成一張圖，一種災害、深淺色各一張（data/hazards/<種類>-0.webp 淺色、-1 深色）。一格 200 公尺，分區一格 50 公尺，有圖的縣市一塊一塊往下排（draw.js 的 ZONED）；走進一區才畫細的
// 用法：node scripts/estate/make/make-hazards.mjs（make-risk.mjs、make-salt.mjs、make-zones.mjs 之後；要有 playwright）
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { TONE, ZONED } from '../../../app/utils/estate/map/draw.js'
import { MAPPED, islands } from '../../../app/utils/estate/ways.ts'
import { file, json } from '../files.mjs'
const KINDS = ['flood', 'wet', 'fault', 'slide', 'sink', 'salt']
const W = 1400
const H = 2000 // 畫的是選區那張地圖的 0～2800、0～4000
const b = await chromium.launch()
const p = await b.newPage()
p.on('pageerror', (e) => {
  throw e
})
await p.setContent('<canvas></canvas>')
await p.evaluate(
  ([W, H, KINDS, TONE]) => {
    window.TONE = TONE
    window.inks = Object.fromEntries(
      KINDS.flatMap((k) =>
        [0, 1].map((d) => {
          const c = document.createElement('canvas')
          c.width = W
          c.height = H
          return [`${k}-${d}`, c.getContext('2d')]
        })
      )
    )
  },
  [W, H, KINDS, TONE]
)
const { towns } = json('towns.json')
for (const t of towns) {
  const s = t.s?.[0] ?? json('blocks/index.json').towns[towns.indexOf(t)][0]
  const f = s.replace('/', '-') + '.json'
  if (!existsSync(file('risk/' + f))) continue // 烏坵什麼都沒有
  const h = json('risk/' + f)
  const { ring } = json('blocks/' + f)
  await p.evaluate(
    ([h, ring, [f, x, y, u, v]]) => {
      const { DEEP, RED, HATCH, SINK, SUNK } = TONE
      const clip = new Path2D(ring)
      const P = (d) => new Path2D(d)
      for (const [name, ink] of Object.entries(inks)) {
        const [k, d] = name.split('-')
        if (!h[k]?.length && !(k === 'wet' && h.been)) continue
        ink.setTransform(f / 2, 0, 0, f / 2, (u - x * f) / 2, (v - y * f) / 2)
        ink.save()
        ink.clip(clip)
        ink.translate(...h.at)
        ink.scale(0.01, 0.01)
        const fill = (p, color, a = 1) => {
          ink.globalAlpha = a
          ink.fillStyle = color
          ink.fill(p, 'evenodd')
        }
        const dot = ([a, b], r) => {
          ink.beginPath()
          ink.arc(a, b, r, 0, 7)
          ink.globalAlpha = 1
          ink.fill()
        }
        if (k === 'flood') h.flood.forEach((q, i) => fill(P(q), DEEP[i][d]))
        else if (k === 'sink') h.sink.forEach((q, i) => fill(P(q), SINK[d], i ? 1 - (1 - SUNK[i]) / (1 - SUNK[i - 1]) : SUNK[0]))
        else if (k === 'slide') fill(P(h.slide), HATCH[d], 0.5)
        else if (k === 'fault')
          for (const [, q] of h.fault) {
            fill(P(q), RED[d])
            ink.strokeStyle = RED[d]
            ink.lineWidth = 400
            ink.stroke(P(q))
          } // 斷層帶只有兩百公尺寬，畫粗一點全台才看得到
        else if (k === 'wet') {
          for (const [q] of h.been ?? []) fill(P(q), DEEP[4][d], 0.45)
          ink.fillStyle = DEEP[4][d]
          for (const q of h.wet ?? []) dot(q, 250)
        } else {
          ink.fillStyle = RED[d]
          for (const q of h.salt) dot(q, 200)
        }
        ink.restore()
      }
    },
    [h, ring, islands(t)]
  )
}
// 都市計畫分區：住宅區、商業區、工業區，只畫有圖的縣市裡面的
await p.evaluate(
  ([lots, clip, parts, ZONE]) => {
    for (const d of [0, 1]) {
      const c = document.createElement('canvas')
      c.width = Math.max(...parts.map((p) => p[2])) * 2
      c.height = parts.reduce((s, p) => s + p[3], 0) * 2
      const ink = (inks[`zoning-${d}`] = c.getContext('2d'))
      let top = 0
      for (const [x, y, w, h] of parts) {
        ink.save()
        ink.beginPath()
        ink.rect(0, top, w * 2, h * 2)
        ink.clip()
        ink.setTransform(2, 0, 0, 2, -x * 2, top - y * 2)
        ink.clip(new Path2D(clip))
        for (const [k, ...rings] of lots) {
          ink.fillStyle = ZONE[k - 1][d]
          ink.beginPath()
          for (const l of rings) {
            for (let i = 0; i < l.length; i += 2) ink[i ? 'lineTo' : 'moveTo'](l[i], l[i + 1])
            ink.closePath()
          }
          ink.fill()
        }
        ink.restore()
        top += h * 2
      }
    }
  },
  [
    json('zoning.json').filter((z) => typeof z[0] === 'number'),
    towns
      .filter((t) => MAPPED[t.c])
      .map((t) => t.d)
      .join(''),
    ZONED,
    TONE.ZONE
  ]
)
KINDS.push('zoning')
rmSync(file('hazards/'), { recursive: true, force: true })
mkdirSync(file('hazards/'))
for (const k of KINDS)
  for (const d of [0, 1]) {
    const u = await p.evaluate((n) => inks[n].canvas.toDataURL('image/webp', 0.8), `${k}-${d}`)
    const f = file(`hazards/${k}-${d}.webp`)
    writeFileSync(f, Buffer.from(u.split(',')[1], 'base64'))
    console.log(k, d, Math.round(statSync(f).size / 1000), 'KB')
  }
await b.close()
