// 只留住家：登記成商業、辦公、工業用的成交從 blocks/ 每一區的檔、rest.json 和總表拿掉，整個社區都不是住家的就不列。
// 只看建物型態分不出來：2020 年 7 月起，實價登錄把辦公大樓、廠辦都寫成住宅大樓或華廈（政府資料後台，2026-12-31；拿掉以前，內湖成交最多的「社區」是一棟企業總部）
// 用法：node scripts/estate/make/make-use.mjs <有 main_use 的買賣檔>。換過社區（make-blocks.mjs）要重跑，跑完接著 make-doors.mjs；社區少了，後面認順序的（學區、災害、走路）也都要重跑
import { file, json, rowsOf } from '../files.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { floorNo } from './names.mjs'
// 跟數據核心中臺算每一區房價的規則一樣（使用者 2026-12-31 在它那邊同意）：寫到「住」的是住家，商業、辦公、工業、農業不是。沒寫的（空白、其他、見使用執照）看同一個社區其他筆，都沒寫就照收
// 只差農舍：登記寫「農業用」、有房間的留著，「可能獨棟」有四分之一是這種；每一區的房價不算它，因為總價連著農地
export const isHome = (use, beds = 0) => (/住|農舍/.test(use) || (/農/.test(use) && beds > 0) ? true : /[商辦工農]/.test(use) ? false : null)

if (process.argv[1]?.endsWith('make-use.mjs')) {
  const DIR = file('blocks/')
  const read = (f) => JSON.parse(readFileSync(new URL(f, DIR), 'utf8'))
  const save = (f, d) => writeFileSync(new URL(f, DIR), JSON.stringify(d))
  const towns = json('towns.json').towns
  const index = read('index.json')
  const rest = read('rest.json')
  const plain = (s) => s.replaceAll('臺', '台')
  const place = (c, t) => (/^(新竹市|嘉義市)$/.test(c) ? c : c + t) // 這兩個市的來源只寫整個市
  const told = new Map()
  for (const r of rowsOf(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''), '主要用途')) {
    const at = place(plain(r.county_name), plain(r.township_name))
    const y = r.completion_date.slice(0, 7)
    const m = (+r.transaction_date.slice(0, 4) - 2023) * 12 + +r.transaction_date.slice(5, 7) - 12
    const k = [at, m, Math.round(+r.total_price_ntd / 1e4), +r.bedroom_count || 0]
    const o = [floorNo(r.floor_label), isHome(r.main_use, +r.bedroom_count)]
    for (const key of [[...k, y], [...k, 'rest', +y.slice(0, 4) || 0]].map((l) => l.join('|'))) (told.get(key) ?? told.set(key, []).get(key)).push(o)
  }
  const n = { 留下: 0, 拿掉: 0, 對不到: 0, 沒寫用途: 0 }
  // 同一區同一個月同價同房數的，樓層一樣的先對
  const use = (key, floor) => {
    const l = told.get(key.join('|'))
    if (!l?.length) {
      n.對不到++
      return null
    }
    return l.splice(Math.max(0, l.findIndex((o) => o[0] === floor)), 1)[0][1]
  }
  const count = (keep) => {
    n[keep ? '留下' : '拿掉']++
    return keep
  }
  const gone = []
  for (const [i, t] of Object.entries(index.towns)) {
    const at = place(towns[i].c, towns[i].t)
    if (t[1]) {
      const f = t[0].replace('/', '-') + '.json'
      const d = read(f)
      for (const g of d.list) {
        const l = g.s.map((s) => use([at, s[0], s[4], s[3], g.y ?? ''], s[1]))
        const yes = l.filter((v) => v === true).length
        const no = l.filter((v) => v === false).length
        const was = g.s.length
        g.s = g.s.filter((_, j) => {
          if (l[j] === null) n.沒寫用途++
          return count(l[j] ?? yes >= no)
        })
        if (!g.s.length) gone.push({ was, at: towns[i].c + towns[i].t, a: g.nm ?? g.a, x: g.x, z: g.z, y: g.y })
      }
      d.list = d.list.filter((g) => g.s.length).sort((a, b) => b.s.length - a.s.length)
      if (!d.list.length) throw new Error(`${at} 一個社區都不剩，要改成沒有社區的區`)
      t[1] = d.list.length
      t[2] = d.list.reduce((a, g) => a + g.s.length, 0)
      save(f, d)
    } else if (rest[i]) {
      rest[i] = rest[i].filter((s) => count(use([at, s[2], s[5], s[4], 'rest', s[1]]) !== false))
      if (!t[2]) t[3] = rest[i].length
    }
  }
  // 沒有門牌位置的成交只有筆數：圖上沒對走、又不是住家的，就是它們裡面要扣掉的
  const left = {}
  for (const [k, l] of told) if (!k.includes('|rest|')) for (const [, is] of l) if (is === false) left[k.split('|')[0]] = (left[k.split('|')[0]] ?? 0) + 1
  for (const [i, t] of Object.entries(index.towns)) if (t[1]) t[3] = Math.max(0, t[3] - (left[towns[i].c + towns[i].t] ?? 0))
  save('rest.json', rest)
  if (gone.length) writeFileSync(file('office.json'), JSON.stringify(gone)) // make-poi.mjs 看都更案蓋好了沒有，蓋成辦公大樓的也算
  save('index.json', { ...index, homes: true }) // build.mjs 看這個知道跑過了
  console.log(n, `整個社區拿掉 ${gone.length} 個，成交最多的：`, gone.sort((a, b) => b.was - a.was).slice(0, 12).map((g) => `${g.was} ${g.at} ${g.a}`))
  if (n.對不到 > n.留下 / 1000) throw new Error('對不到的太多，這份和社區不是同一批')
}
