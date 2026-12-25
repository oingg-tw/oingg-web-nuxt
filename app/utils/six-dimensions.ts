// 個股輪廓（原名六面向；/stock/{code}/six-dimensions 與指標速覽的小卡，2026-11-27 使用者設計；設計圖 https://claude.ai/artifact/FWP3mJfa44md4csrM31MAb）：
// 一家公司在六件事上各排在上市櫃公司的哪個位置（2026-12-04 起五個、12-10 起六個，見 SIX_DIMENSIONS）。數字與每個組成指標的百分位都是數據中台算好的
//（GET /companies/radar-breakdown，經業務中台），這裡只排版：固定的軸序、雷達圖的座標、答句。算法在數據中台 crates/domain/src/market/radar.rs，
// 2026-11-27 核對過：每支組成指標轉成越大越好、在上市櫃普通股裡排百分位（同分取中間，最低 0、最高 100），至少一半有值才平均，平均再排一次
// 全體百分位。所以畫面寫「百分位 N」，不寫「高過 N% 的公司」（同分的是一大群），也不寫強弱好壞。
// scripts/check-six-dimensions.mjs 直接 import 這個檔案，所以不寫 import

export interface RadarComponent {
  fieldId: string
  // 真的改讀別支時才有值（2026-12-10 數據中台，估值倍數：企業價值 ≤ 0 時營業現金流那支改讀 priceToOcf.TTM、營收那支改讀 psr.TTM）。
  // 有值時 value、knowledgeDate、percentile、nullReason 都是它的，fieldId 照舊是原本那支；明細表的名稱、單位與連結照它
  substituteFieldId?: string | null
  order: 'asc' | 'desc'
  negativeLast: boolean
  // sector：跟同產業比（原本是價值比率的指標，2026-12-04 那個面向拿掉後沒有了，契約還有）；market：跟全部上市櫃公司比
  scope: 'market' | 'sector'
  value: number | string | null
  knowledgeDate: string | null
  percentile: number | null
  nullReason: string | null
}

export interface RadarAxis {
  metricCode: string
  value: number | null
  nullReason: string | null
  components: RadarComponent[]
}

export interface RadarBreakdown {
  symbol: string
  asOf: string | null
  entries: RadarAxis[]
  // 總分（2026-12-01，見 profileTotal）。上游還沒帶這一格的快照沒有它
  total?: { metricCode: string; value: number | null; nullReason: string | null } | null
}

// 軸的順序與名稱固定（詞彙表「個股輪廓」那一列）：每家公司的形狀才比得起來。上游多給的不畫、少給的當沒有值。
// 2026-12-04 拿掉價值比率（valuePercentile：股價淨值比與企業價值倍數在同產業裡的位置）：數據中台說是使用者同日依兩個完整景氣循環的回測定的。
// 網站先停讀，數據中台同日上午從明細與型錄拿掉；舊快取裡還有的話也不畫（上游多給的）。名字照舊叫 SIX_DIMENSIONS，同網址 six-dimensions
// 2026-12-10 加第六個「估值倍數」（valuationPercentile，代號不沿用 valuePercentile；數據中台說是使用者同日依回測第一百零六～一百一十輪在它那邊
// 確認「改」）：evToOcf、priceToResearchRatio、evToSales 三支倍數在上市櫃全體的位置，倍數越低、百分位越高。名稱是使用者在這裡選的，選之前
// 知道方向跟名稱相反（「估值倍數 90」是倍數低），所以頁面的定義寫明方向。放最後一軸（詞彙表的順序），六邊形的左上
// 2026-12-21 換「新長期版＋股東回饋」（數據中台說是使用者當晚定的）：一般業的成長動能、價格趨勢、財務安全、估值倍數換組成（3～5 支，含幾支 0／1），
// 金融保險業的成長動能、價格趨勢照舊組成。網站照每家公司自己明細裡的 fieldId 畫，不讀型錄的 components，所以兩套都不用另外處理
// 四個名稱 2026-12-22 改成只說看哪一類數字（投顧法檢查；使用者看過對照後「按照建議」）：成長動能→營收變化、價格趨勢→股價位置、體質改善→三率變化、
// 財務安全→獲利與波動（「安全」會讀成這檔股票很安全）。上面的註解還是舊名稱。代號不變，型錄的名稱數據中台同一批換
export const SIX_DIMENSIONS = [
  { code: 'growthMomentumPercentile', label: '營收變化' },
  { code: 'priceTrendPercentile', label: '股價位置' },
  { code: 'fundamentalImprovementPercentile', label: '三率變化' },
  { code: 'financialSafetyPercentile', label: '獲利與波動' },
  { code: 'shareholderReturnPercentile', label: '股東回饋' },
  { code: 'valuationPercentile', label: '估值倍數' }
] as const
// 「六個面向」：問句、答句、表格名稱與頁面的定義共用，軸數改了跟著改（12-04 從六個改成五個時，這幾句各寫了一個「六」）
export const PROFILE_AXES_TEXT = `${'〇一二三四五六七八'[SIX_DIMENSIONS.length]}個面向`

// 雷達圖上方那一列（全站圖表的畫法：單位在左、說明在右）：頁面與指標速覽的卡片共用。單位只寫「百分位」（2026-11-29，使用者：「六面向卡片手機版
// 請微調」）：原本「百分位（0 最低、100 最高）」在 375 寬的卡片上把這一列折成兩行，圖少 28px；0 到 100 寫在頁面的定義。
// 虛線只寫「50」（2026-12-01，使用者：「圖表中，上市櫃公司的中間 文字說明請移除」）
export const SIX_DIMENSIONS_LEGEND = [
  { unit: '百分位', items: [] },
  { right: true, items: [{ name: '50', color: 'currentColor', kind: 'line' as const, dash: 'dashed' as const }] }
]

export interface SixDimensionAxis {
  code: string
  label: string
  value: number | null
  nullReason: string | null
  components: RadarComponent[]
}

// 不適用的面向（2026-11-27 晚上起，數據中台說是使用者看過回測第二十四輪後定的；使用者 11-28 在這裡照這個前提要了三角形，見
// sixDimensionChartAxes）：金融保險業與異業合併格式申報的公司（和泰車、新纖、中纖、三商）只看成長動能、價格趨勢、股東回饋，體質改善、
// 財務安全、估值倍數（2026-12-10 起）整個面向是 not_applicable_industry。這種面向不列組成指標：上游還是會帶組成（例如金控的應計比率），但沒有排名，
// 列出來只是數字配一格「－」
const NOT_APPLICABLE = 'not_applicable_industry'

// 圖上畫哪幾個面向（2026-11-28 使用者：「雷達圖要是只有三個面向解釋就改成三角形吧」）：不適用的面向不畫，剩幾個就是幾邊形，一般公司是
// 六邊形、那 44 家是三角形（答句與兩張表照舊列六個，其餘三個寫「不適用」）。算不出來的照畫、那一個軸不連線：它只是現在沒有值，不適用是
// 這家公司一直不看。適用的不到三個畫不成多邊形，六個軸都畫（現在沒有這種公司）
export function sixDimensionChartAxes<T extends { value: number | null; nullReason?: string | null }>(axes: T[]): T[] {
  const applicable = axes.filter(axis => axis.value !== null || axis.nullReason !== NOT_APPLICABLE)
  return applicable.length >= 3 ? applicable : axes
}

export function sixDimensionAxes(breakdown: Pick<RadarBreakdown, 'entries'> | null | undefined): SixDimensionAxis[] {
  return SIX_DIMENSIONS.map(({ code, label }) => {
    const axis = breakdown?.entries.find(item => item.metricCode === code)
    const value = typeof axis?.value === 'number' && Number.isFinite(axis.value) ? axis.value : null
    const nullReason = value === null ? axis?.nullReason ?? null : null
    return { code, label, value, nullReason, components: nullReason === NOT_APPLICABLE ? [] : axis?.components ?? [] }
  })
}

// 指標頁頁尾連回個股輪廓（2026-12-22，#factor-pages）：這家公司的哪個面向用到這一頁的數字。照它自己的明細（一般業與金融保險業的組成不同，
// 改讀別支的算那一支），組成指標連到哪一頁照 slugOf（stockMetricPath 的對照，0／1 條件連到它看的數字頁）；面向不適用的沒有組成，不算
export function axisUsingPage(breakdown: Pick<RadarBreakdown, 'entries'> | null | undefined, slug: string, slugOf: (metricCode: string) => string | null): string | null {
  return sixDimensionAxes(breakdown).find(axis => axis.components.some(part => slugOf((part.substituteFieldId ?? part.fieldId).split('.')[0]!) === slug))?.label ?? null
}

// 一個面向的組成指標跟誰比（明細表分組列括號裡那一句）：都跟同產業比的才寫；跟全部上市櫃公司比的不寫。
// 金融保險業的財務安全分五類、只跟同類比的那一套（financialType）只活了 2026-11-27 一個上午：同一天財務安全改成三支風險分數
//（Zmijewski、Beneish、應計比率）、金融保險業整個面向不適用，數據中台把分類比拿掉。不適用的面向沒有組成（sixDimensionAxes），這裡自然不寫
export function sixDimensionScopeText(axis: Pick<SixDimensionAxis, 'components'>): string {
  return axis.components.length > 0 && axis.components.every(component => component.scope === 'sector') ? '跟同產業比' : ''
}

// 明細表之後那一段的比較對象：哪些面向跟同產業比（12-04 價值比率拿掉之後沒有），其餘跟全部上市櫃公司比。都從資料來，組成改了跟著改
export function sixDimensionScopeNote(axes: Pick<SixDimensionAxis, 'label' | 'components'>[]): string {
  const sector = axes.filter(axis => sixDimensionScopeText(axis)).map(axis => axis.label)
  return sector.length ? `${sector.join('、')}的指標跟同產業的公司比（同產業不到 5 家的跟全部上市櫃公司比）。其餘跟全部上市櫃公司比。` : ''
}

// 表格寫兩位（資料的精度）；圖上與答句寫整數
export const percentileText = (value: number | null | undefined): string => (typeof value === 'number' && Number.isFinite(value) ? value.toFixed(2) : '－')
// 沒有值的面向寫什麼：不適用的寫「不適用」（全站同一個原因碼的格子都這樣寫），其餘是「無法計算」。圖上、兩張表、替代文字共用
export const sixDimensionMissingLabel = (nullReason: string | null | undefined): string => (nullReason === NOT_APPLICABLE ? '不適用' : '無法計算')
export const percentileLabel = (value: number | null, nullReason?: string | null): string => (value === null ? sixDimensionMissingLabel(nullReason) : String(Math.round(value)))

// 一個面向為什麼沒有值（數據中台 2026-11-27）：not_applicable_industry 是整個面向不適用（見上面 NOT_APPLICABLE；原本寫「組成指標不適用於
// 這個產業」，但價值比率的股價淨值比對金融股明明有數字，而且和泰車的產業是汽車工業）。格子已經寫「不適用」，這裡只補「依產業或財報格式」
//（使用者 2026-11-28 照建議選的；原本是全站這個原因碼的「依產業別」（全站 2026-12-23 也改成這個寫法），對和泰車、新纖、中纖、三商不準：它們是因為用異業合併格式申報，
// 不是因為產業）：是哪些公司寫在頁面最後的定義，一句話不在三列各寫一遍。扣掉歷史不足的之後不到一半是 insufficient_history
//（剛掛牌的價格趨勢、月營收不滿一年的成長動能）；其餘是 missing_input。不認得的原因只寫無法計算，不猜
const NULL_TEXTS = new Map([
  [NOT_APPLICABLE, '依產業或財報格式'],
  ['insufficient_history', '組成指標的歷史資料不夠長'],
  ['missing_input', '組成指標不到一半有值']
])
export const sixDimensionNullText = (nullReason: string | null | undefined): string => NULL_TEXTS.get(nullReason ?? '') ?? ''

// 總分（2026-12-01，使用者：「希望六面向可以合成數字，放在篩選，也放在個股輪廓卡片標題右邊當作總分」；12-05 中午拿掉，同日晚上放回：「還是把
// 個股輪廓的加權總分放回來。但是不要讓它是任何情況的預設值就好」，選了四個地方全部放回，個股輪廓卡片拿出指標速覽的預設）：數據中台把各個面向平均，再換成
// 上市櫃全體的百分位（radar-breakdown 的 total；篩選欄位 profileTotalPercentile.EOD）。所以它也是百分位、同分取中間，畫面寫「總分 N」、取整數。
// 權重：2026-12-10 起六個面向各占 1/6（加估值倍數，數據中台 formulaVersion 6）；2026-12-08 起五個面向各占 1/5（使用者：「個股輪廓已經可以按照個別指標去篩選了 所以可以把 個股輪廓總分改回為每軸權重鈞等了」，數據中台 formulaVersion 3）；
// 12-04～12-07 是迴歸係數（a0cb752d），更早是六個面向等權。頁面的定義寫這一句。
// 每個面向都有值才有：金融保險業與異業合併格式的公司是 not_applicable_industry（三個面向的平均跟六個的不是同一把尺）；
// 其餘是缺了哪個面向，原因上面那幾列已經寫了，這一格只說有面向算不出來
// 2026-12-22 投顧法檢查時拿掉過，使用者當天：「輪廓總分拿掉就變難用了，不能只是把它藏在某個地方嗎？」只留要自己去找的地方：篩選打字搜尋才出現
//（PICKER_SEARCH_ONLY_METRICS）、個股輪廓頁表格最後一列「整體」、自己釘選的速覽卡片標題。答句與 description 不寫
export function profileTotal(breakdown: Pick<RadarBreakdown, 'total'> | null | undefined): { value: number | null; nullReason: string | null } {
  const value = breakdown?.total?.value
  return typeof value === 'number' && Number.isFinite(value) ? { value, nullReason: null } : { value: null, nullReason: breakdown?.total?.nullReason ?? null }
}
// 速覽卡片標題後面那一格；沒有就空著。寫「百分位 N」不寫「總分 N」（2026-12-08，使用者：「避免直接對個股評分下判斷」）
export const profileTotalText = (breakdown: Pick<RadarBreakdown, 'total'> | null | undefined): string => {
  const { value } = profileTotal(breakdown)
  return value === null ? '' : `百分位 ${percentileLabel(value)}`
}
export const profileTotalNullText = (nullReason: string | null | undefined): string => (nullReason === NOT_APPLICABLE ? sixDimensionNullText(NOT_APPLICABLE) : '有面向算不出來')

// 第 k 個軸在半徑 r 的座標：第一個軸在正上方，順時針；原點是圖的中心
function radarPoint(k: number, r: number, count: number): [number, number] {
  const angle = (-90 + (360 / count) * k) * Math.PI / 180
  // + 0：四捨五入出來的 −0 變成 0
  return [Math.round(r * Math.cos(angle) * 10) / 10 + 0, Math.round(r * Math.sin(angle) * 10) / 10 + 0]
}
const pointsText = (points: [number, number][]) => points.map(point => point.join(',')).join(' ')

// 第 k 個軸的名稱放在圖四周六個位置的哪一個（0 正上，順時針：1 右上、2 右下、3 正下、4 左下、5 左上）：離那個軸最近的位置。
// 六個軸一個位置放一個；三個軸是 0、2、4（上、右下、左下）
export const radarSlot = (k: number, count: number): number => Math.round(k * 6 / count)

// 最外圈四周留給頂點圓點（半徑 5）的邊
const RADAR_MARGIN = 6

export interface RadarGeometry {
  // SVG 的 viewBox（左、上、寬、高）：最外圈的範圍加四周的邊。六個軸是 -93 -106 186 212；三個軸的底邊在 50，是 -93 -106 186 162
  //（放寬到六邊形的高度，見 StockSixDimensionsRadar）
  box: [number, number, number, number]
  // 25、50、75、100 四圈的多邊形頂點
  rings: { percent: number; points: string }[]
  // 每個軸的外端
  spokes: [number, number][]
  // 有值的頂點；沒有值的軸是 null
  dots: ([number, number] | null)[]
  // 填色與連線：相鄰兩個軸都有值才畫那一段（沒有值的軸不連線、不填色，同全站「缺值留空、不畫過去」）
  fill: string
  line: string
}

export function radarGeometry(values: (number | null)[], radius: number): RadarGeometry {
  const count = values.length
  const dots = values.map((value, k) => (value === null ? null : radarPoint(k, radius * Math.min(100, Math.max(0, value)) / 100, count)))
  const fill: string[] = []
  const line: string[] = []
  dots.forEach((dot, k) => {
    const next = dots[(k + 1) % count]
    if (!dot || !next) return
    fill.push(`M0,0L${dot.join(',')}L${next.join(',')}Z`)
    line.push(`M${dot.join(',')}L${next.join(',')}`)
  })
  const spokes = values.map((_, k) => radarPoint(k, radius, count))
  const [xs, ys] = [spokes.map(point => point[0]), spokes.map(point => point[1])]
  const [left, top] = [Math.floor(Math.min(...xs) - RADAR_MARGIN), Math.floor(Math.min(...ys) - RADAR_MARGIN)]
  return {
    box: [left, top, Math.ceil(Math.max(...xs) + RADAR_MARGIN) - left, Math.ceil(Math.max(...ys) + RADAR_MARGIN) - top],
    rings: [25, 50, 75, 100].map(percent => ({ percent, points: pointsText(values.map((_, k) => radarPoint(k, radius * percent / 100, count))) })),
    spokes,
    dots,
    fill: fill.join(''),
    line: line.join('')
  }
}

// 卡片之前那一句（至多 80 字）：最高與最低各在哪個位置；不適用與算不出來的面向分開說。一個都沒有回 null，由頁面寫原因
export function sixDimensionsAnswer(axes: (Pick<SixDimensionAxis, 'label' | 'value'> & { nullReason?: string | null })[], asOf: string | null | undefined): string | null {
  const known = axes.filter((axis): axis is { label: string; value: number } => axis.value !== null)
  if (!known.length) return null
  const labelsOf = (notApplicable: boolean) => axes.filter(axis => axis.value === null && (axis.nullReason === NOT_APPLICABLE) === notApplicable).map(axis => axis.label)
  const [notApplicable, missing] = [labelsOf(true), labelsOf(false)]
  const missingText = `${notApplicable.length ? `${notApplicable.join('、')}不適用。` : ''}${missing.length ? `${missing.join('、')}算不出來。` : ''}`
  const dateText = asOf ? `資料日期 ${asOf}。` : ''
  const highest = known.reduce((best, axis) => (axis.value > best.value ? axis : best))
  const lowest = known.reduce((best, axis) => (axis.value < best.value ? axis : best))
  if (known.length === 1) return `${PROFILE_AXES_TEXT}裡只有${highest.label}算得出來，百分位 ${percentileLabel(highest.value)}。${dateText}`
  // 照畫面上的數字比：100 與 99.6 都寫成 100，不會一個叫最高、一個叫最低
  if (percentileLabel(highest.value) === percentileLabel(lowest.value)) return `${known.length === axes.length ? PROFILE_AXES_TEXT : `算得出來的 ${known.length} 個面向`}的百分位都是 ${percentileLabel(highest.value)}。${missingText}${dateText}`
  return `${PROFILE_AXES_TEXT}裡，${highest.label}的百分位最高（${percentileLabel(highest.value)}），${lowest.label}最低（${percentileLabel(lowest.value)}）。${missingText}${dateText}`
}

// 給螢幕閱讀器的一句：圖上每個軸的名稱與數字
export const sixDimensionsAriaLabel = (shortName: string, axes: (Pick<SixDimensionAxis, 'label' | 'value'> & { nullReason?: string | null })[]): string =>
  `${shortName}個股輪廓雷達圖：${axes.map(axis => `${axis.label} ${percentileLabel(axis.value, axis.nullReason)}`).join('、')}`
