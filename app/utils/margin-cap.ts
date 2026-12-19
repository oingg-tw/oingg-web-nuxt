// 利益率圖的縱軸上限（2026-11-12，使用者選 B）。5314 世紀 2021～2023 年每季營收只有一兩百萬元，營業利益率到 −522%，近 5 年的圖
// 縱軸撐到 ±600%，2024 年起 10～50% 的走勢被壓成一條線。超過 ±100% 表示虧損或業外損益比整季營收還大，比率已經不是在說獲利能力：
// 圖只畫到 ±100%，超出的點畫在邊上、換成箭頭；提示框與表格照舊是原數字。大多數期別都超出（營收很少的控股公司）就照實撐開。
// 財報三率圖（StockMultiSeriesLineChart 的 marginCap）與三率各自的指標頁（useMetricHistoryChartOption）共用。
// scripts/check-margin-cap.mjs 用 node 跑，所以這裡不碰自動匯入的東西
export const MARGIN_CAP = 100
export const MARGIN_CAP_METRICS = new Set(['grossMargin', 'operatingMargin', 'netProfitMargin'])
// 圖例裡的這一句越短越好（2026-11-29，使用者看 3260 的杜邦分析：「文字太多了 折到第二行就認知負擔略大了」）：17 個字的「超出多數期別的範圍
//（原數字見表格）」把圖例擠到第二行（1280 寬以下）。箭頭已經畫在邊上，原數字在提示框與下面的表格，這裡只說超出：杜邦圖的圖例一行 742px，
// 1100 寬的卡片（763px）放得下，1024 寬照圖例的規則換行
export const MARGIN_CAP_NOTE = '超過 ±100%'

export interface MarginBounds { min?: number, max?: number }

// 這一段要不要截、截哪一邊；不截回 null
export function marginBounds(values: number[]): MarginBounds | null {
  const over = values.filter(value => Math.abs(value) > MARGIN_CAP)
  if (!over.length || over.length * 2 >= values.length) return null
  return {
    ...(over.some(value => value < 0) ? { min: -MARGIN_CAP } : {}),
    ...(over.some(value => value > 0) ? { max: MARGIN_CAP } : {})
  }
}

// 截掉的點畫在邊上的哪裡、箭頭朝上還是朝下；沒截的回 null
export function cappedPoint(value: number, bounds: MarginBounds | null): { value: number, up: boolean } | null {
  if (bounds?.min !== undefined && value < bounds.min) return { value: bounds.min, up: false }
  if (bounds?.max !== undefined && value > bounds.max) return { value: bounds.max, up: true }
  return null
}

// 杜邦圖的左軸看多數期別（2026-11-15，使用者選 B：「因為她更好的呈現了ROE這個主軸資訊」）。3708 處分事業後營收幾乎是零，近四季
// 稅後淨利率 +379%／−487%，±100% 的上限還是讓 ROE（2%～39%）只佔五分之一高。這一軸的值（ROE 與稅後淨利率）取四分位距外推 3 倍
//（Tukey 的極端值界線）以內的範圍，往外留一點空間、取整到好讀的刻度；界線外的點畫在邊上、換成箭頭（cappedPoint）。
// 沒有離群值（多數公司）就不截。邊界只決定這一段怎麼畫，提示框與表格照舊是原數字
export const FENCE_NOTE = '超出範圍'

export function fenceBounds(groups: number[][]): MarginBounds | null {
  const values = groups.flat()
  if (values.length < 4) return null
  // 每條線各自算界線（2026-12-19）：杜邦圖的「淨利率三項」同一軸有 −40～7% 的淨利率與 80～99% 的兩個負擔，放在一起算四分位距
  // 大到 2731 的稅務負擔 197% 也在界線內，軸撐到 200。各自界線內的點合起來定軸，超出這個範圍的才截
  const inside = groups.flatMap((group) => {
    if (group.length < 4) return group
    const sorted = [...group].sort((a, b) => a - b)
    const quantile = (p: number) => {
      const at = (sorted.length - 1) * p
      const low = Math.floor(at)
      return sorted[low]! + (sorted[Math.ceil(at)]! - sorted[low]!) * (at - low)
    }
    const q1 = quantile(0.25)
    const q3 = quantile(0.75)
    const reach = (q3 - q1) * 3
    return sorted.filter(value => value >= q1 - reach && value <= q3 + reach)
  }).sort((a, b) => a - b)
  if (!inside.length) return null
  const below = values.some(value => value < inside[0]!)
  const above = values.some(value => value > inside.at(-1)!)
  if (!below && !above) return null
  let min = Math.min(0, inside[0]!)
  let max = Math.max(0, inside.at(-1)!)
  const pad = (max - min) * 0.12 || 1
  if (below) min -= pad
  if (above) max += pad
  // 刻度間距：1、2、2.5、5 乘上十的次方裡最接近五格的那個（取第一個不小於的，2731 的 31 會跳到 50，軸頂多出一大格）
  const raw = (max - min) / 5
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(multiple => multiple * magnitude)
    .reduce((best, candidate) => (Math.abs(Math.log(candidate / raw)) < Math.abs(Math.log(best / raw)) ? candidate : best))
  return {
    ...(below ? { min: Math.floor(min / step) * step } : {}),
    ...(above ? { max: Math.ceil(max / step) * step } : {})
  }
}
