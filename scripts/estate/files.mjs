// 資料放在哪裡：網頁也要讀的在 shared/data/estate/（進版控）；原始檔和做到一半的在 scripts/estate/data/，幾百 MB，只有這台電腦有。make/ 裡的 python 照這裡的寫法自己寫一份
import { readFileSync } from 'node:fs'

const KEPT = /^(towns|dots|places|freeway|metro|rail|hsr|visitors)\.json$/
export const file = (f) => new URL(KEPT.test(f) ? `../../shared/data/estate/${f}` : `data/${f}`, import.meta.url)
export const json = (f) => JSON.parse(readFileSync(file(f), 'utf8'))
// 一張表 → 一列一個物件。引號裡可以換行
export function rowsOf(l, name) {
  const rows = [[]]
  let c = ''
  let q = false
  for (let i = 0; i < l.length; i++) {
    const h = l[i]
    if (q) {
      if (h === '"') {
        if (l[i + 1] === '"') {
          c += '"'
          i++
        } else q = false
      } else c += h
    } else if (h === '"') q = true
    else if (h === ',') {
      rows.at(-1).push(c)
      c = ''
    } else if (h === '\n') {
      rows.at(-1).push(c)
      c = ''
      rows.push([])
    } else if (h !== '\r') c += h
  }
  rows.at(-1).push(c)
  const [head, ...data] = rows.filter((r) => r.length > 1)
  return data.map((r) => {
    if (r.length !== head.length) throw new Error(`${name} 有一列欄數不對：${r.join().slice(0, 80)}`)
    return Object.fromEntries(head.map((k, i) => [k, r[i]]))
  })
}
