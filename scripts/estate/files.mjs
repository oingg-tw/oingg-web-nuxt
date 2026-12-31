// 資料放在哪裡：網頁也要讀的在 shared/data/estate/（進版控）；原始檔和做到一半的在 scripts/estate/data/，幾百 MB，只有這台電腦有。make/ 裡的 python 照這裡的寫法自己寫一份
import { readFileSync } from 'node:fs'

const KEPT = /^(towns|dots|places|freeway|metro|rail|hsr|visitors)\.json$/
export const file = (f) => new URL(KEPT.test(f) ? `../../shared/data/estate/${f}` : `data/${f}`, import.meta.url)
export const json = (f) => JSON.parse(readFileSync(file(f), 'utf8'))
