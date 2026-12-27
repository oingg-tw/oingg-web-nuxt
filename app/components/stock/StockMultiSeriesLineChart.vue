<script setup lang="ts">
import type { ChartLegendGroup, ChartLegendItem } from '~/components/shared/SharedChartLegend.vue'
import type { PeriodNote } from '#shared/types/metrics-history'
// Several metricCodes over the same periods, one line each — extracted from
// app/pages/stock/[code]/margins.vue on 2026-09-21 alongside StockWaterfallChart, when the
// 償債能力比率 page needed the identical chart for its own three ratios.
//
// Series are separated by LINE TYPE and SYMBOL SHAPE first and colour second（WCAG 1.4.1）, so
// shape alone still tells the lines apart. The colours come from getSeriesColors / the inks / the
// resolved accent, all checked against the card surface rather than new hand-picked hexes. Every
// consumer also renders the same numbers as a real table, so the chart is never the only path to
// this data.
export interface LineSeriesSpec {
  code: string
  name: string
  lineType: 'solid' | 'dashed' | 'dotted'
  symbol: 'circle' | 'triangle' | 'rect' | 'diamond'
  // Which y-axis this line is measured against. Omitted（the case for every consumer that plots
  // one unit）means the left axis, so nothing had to change when the right one was added.
  axis?: 'left' | 'right'
  // Per-series formatter for the tooltip, for the mixed-unit case where one `format` would print
  // 0.55 次 as「0.55%」. Falls back to `format`.
  format?: (value: number | null) => string
  // Bars for a LEVEL, lines for a RATE — the 月營收 page's reason for wanting both on one chart
  // (2026-09-23): revenue is an amount that stands on its own each month, while its year-on-year
  // change is a relationship between two of them. Drawing both as lines would invite reading the
  // gap between them as meaningful when the two axes are unrelated. Omitted = line, so no existing
  // caller changed.
  //
  // 'range'＝淡色帶，從這條的 code 畫到 rangeTo 那條（2026-11-02 手機掃描：ETF 折溢價的當月最高、最低兩條鋸齒虛線擠成一團，
  // 手機上換成一條帶子，圖上只剩一條線）
  type?: 'line' | 'bar' | 'range'
  rangeTo?: string
  // 柱子至少幾 px 寬：每月一格、只有少數月份有值的圖（ETF 配息一年兩次，近 5 年 60 格，柱子只剩 3px 的細針）
  barMinWidth?: number
  // 在這條線自己的軸上畫一條零基準線（2026-09-28「希望要加上一條 baseline，讓人容易看出哪幾季
  // 年增率大於零」）。掛在 series 上而不是 yAxis 上，所以雙軸圖會落在正確的那一軸——月營收那一頁
  // 的年增率走右軸，左軸是月均價，零對左軸沒有意義。
  //
  // 跟 negativeBand 是互補不是重複：色帶標「哪幾個月是負的」，基準線給「零在哪裡」這個參考，兩者
  // 一起看才讀得出「剛好在零附近」那種狀態。
  //
  // 給數字就畫在那個值（2026-12-28 採購經理人指數的 50）
  baseline?: boolean | number
  // Shade the PERIODS in which this series was negative — full-height vertical bands on the time
  // axis, the recession-shading idiom（2026-09-23）.
  //
  // Two earlier attempts at the same fact were both wrong, and the reason is worth keeping:
  //
  //   1. Colouring each BAR by its sign（`signBy`）spent the colour channel on something the zero
  //      axis already says, and then left the series itself with no hue to be identified by — the
  //      legend swatch had to be drawn neutral, which is the tell that the encoding was wrong.
  //   2. A horizontal band from the axis floor up to zero is anchored to ONE y-axis, and on a
  //      dual-axis chart the other series runs straight through it. Drawn and looked at: 2330's
  //      月均價 line sat inside the「negative」tint for three of five years, which is simply false
  //      information about the series it crosses.
  //
  // A vertical band is anchored to TIME, which every series on the chart shares, so it cannot say
  // anything about a value it does not own. It also answers the question in the words it was
  // asked in —「負成長的區段」.
  //
  // The tint follows this app's market-convention tokens rather than a literal green, because
  // which colour means「down」is a per-reader setting: Taiwan reads red as up, the West the other
  // way, and a third option swaps both for a colourblind-safe pair.
  //
  // Colour is not the only cue（「任何漲跌/數值類資訊禁止純靠色彩」）: the shaded months are exactly
  // the ones where this series is below its own labelled zero line, readable by position alone.
  negativeBand?: boolean
  // 柱子依正負上漲跌色（2026-10-14，使用者選「一格，年增率柱＋月均價線」，為了負成長的識別度）。跟指標頁柱狀圖同一條規則
  //（useMetricHistoryChartOption 的 itemStyle：按數值正負上色、跟著使用者的市場慣例翻轉，2026-10-01 使用者定的）。只對
  // type 'bar' 有效；圖例小方塊用漲色。零線（baseline）與柱子朝上朝下本身就說明正負，顏色不是唯一線索。
  signColored?: boolean
  // 年增率畫成「是去年的幾倍」的對數（2026-10-21，5314 月營收的年增率 +49,675% 把其餘月份壓成細條，使用者在真資料方案頁選了 A）：
  // 這條所在的那一軸整條換成這種刻度，刻度標回百分比；營收 0（−100%）沒有倍數，畫到最底、灰色。提示框照舊寫原始的百分比。
  // 換算與刻度在 app/utils/growth-log-scale.ts。離多數期別太遠的期別不決定軸，畫到邊上加箭頭（2026-11-26，8462 的 +42,329%）
  growthLog?: boolean
  // 利益率：這條所在的軸最多畫到 ±100%（2026-11-12，5314 的 −522% 把其餘期別壓成一條線，使用者選 B）。超出的點畫在邊上、換成箭頭，
  // 提示框照舊寫原數字；大多數期別都超出就照實撐開。規則在 app/utils/margin-cap.ts
  marginCap?: boolean
  // 這一軸看多數期別（2026-11-15，杜邦圖，使用者選 B）：四分位距外推 3 倍以外的點畫在邊上、換成箭頭，沒有離群值就不截。
  // 同一軸有一條開了就整軸照這條規則（app/utils/margin-cap.ts 的 fenceBounds）
  fenceCap?: boolean
}

// What this chart needs from a row, which is less than a MetricsHistoryEntry carries. Widened
// 2026-09-23 so a MONTHLY series can use the same component: `label` overrides the「2026 Q2」the
// fiscal fields produce, and a MetricsHistoryEntry still satisfies this structurally, so no
// existing caller changed.
export interface LineChartEntry {
  fiscalYear?: number
  fiscalQuarter?: number | null
  label?: string
  // 整期算不出來的原因，提示框只寫這一句（2026-11-11：近四季跨到只申報半年報的那一年，semiannualWindowNote）
  note?: string
  // 這一期的說明（2026-11-21，periodNotesText）：接在數字下面，數字照寫。不傳就讀畫出來的那幾條線的 notes（2026-12-16，原本每張圖自己算，
  // 杜邦與部落格的圖漏了）；說明不在格子上的（月營收）才傳
  remark?: string
  values: Record<string, { value: number | null; nullReason?: string | null; notes?: PeriodNote[] } | null | undefined>
}

const props = defineProps<{
  // Ascending (oldest first), as 業務中台 returns it — time runs left to right on the x-axis.
  entries: LineChartEntry[]
  // 資料還沒到：同樣高的骨架塊（2026-10-20，使用者：「載入之前，可以讓用戶看的出來畫面結構」「然後不要閃動」）
  loading?: boolean
  series: readonly LineSeriesSpec[]
  // 'category'（預設）＝主題色領頭、其餘用分類色（getSeriesColors）：杜邦、三率、流動/速動/現金比率等
  //（2026-10-17 使用者選「主題色＋分類色」，取代 2026-09-27 起的五階綠→紅漸層——綠紅是漲跌色，這些線沒有漲跌的意思）。
  //
  // 'accent' ＝使用者選的主題強調色領頭、其餘用墨色，給**量綱不同**的組合（2026-09-28「monthly-revenue
  // 這邊折線的要改回中性用色」→「請用主題色配色」）。月營收那一頁是月均價（元，左軸）配年增率
  // （%，右軸），兩條線之間沒有順序可言；但全灰又丟掉了主題識別，所以
  // 第一條拿強調色。那一頁唯一該帶顏色意義的是 negativeBand——年增率為負的月份用跌色淺淺鋪一層。
  palette?: 'category' | 'accent' | 'compare'
  unit: string
  format: (value: number | null) => string
  // Set this to put a SECOND y-axis on the right and allow series to opt into it. Omitted = one
  // axis, exactly as before（2026-09-22, added for 杜邦分析, whose four lines are two percentages
  // and two multiples）. A dual axis is the honest way to draw those together: the alternative,
  // indexing every line to a common base, breaks on a loss-making year because a negative base
  // flips the sign of everything after it.
  unitRight?: string
  // 時間上的區段，畫成灰底（2026-10-21，類股月營收圖的「景氣收縮期」）：跟 negativeBand 的漲跌色淡底用色相分開。from／to 是 x 軸上的
  // 標籤，to 是 null 就畫到最後一期；圖例多一項（說明每一段，連太窄寫不下字的那種），提示框標出這一期落在哪一段
  periods?: { from: string; to: string | null; label: string }[]
  // 第一條是主角（2026-12-06 杜邦分析，使用者：「杜邦分析按照建議改版」，設計 https://claude.ai/artifact/YX3Uo41NuoRJn7Uri38AYm）：
  // 主角 3.5px、畫點；其餘是配角，2px（2026-09-30 線寬規格的下限）、不畫點，被截到邊上的點照樣是箭頭。四條線碰在一起時一眼找得到主角
  hero?: boolean
  // 左軸至少畫到這個數字（2026-12-16 董監質押）：台積電最高只有 0.09%，軸自動縮到 0.1 會像衝到頂。資料超過就照常自動
  topAtLeast?: number
  // 左軸照資料的範圍，不從 0 開始（股價與均線：看的是線跟線的上下，從 0 開始全擠在一起）
  fitData?: boolean
}>()

const { resolvedMode, color: accentColorName, market } = useAppTheme()
const chartInk = computed(() => getChartInk(resolvedMode.value))
const priceColors = computed(() => getPriceColors(resolvedMode.value, market.value))

// 預設的 category 見 getSeriesColors（2026-10-17 取代綠→紅漸層，理由寫在那裡）。顏色仍然是最後一個線索：lineType 與 symbol
// 沒有動，單看形狀就能分辨（WCAG 1.4.1）。
const ACCENT_FOLLOWERS = ['primary', 'secondary', 'muted'] as const

const seriesColors = computed(() => {
  // compare：主角＋對照（2026-10-07「ROE 主角用強調色，對照用灰色」）。對照線灰（muted，≥4.5:1），不是 accent 的墨黑。
  // 第三條起（右軸那一條，例如金融業杜邦圖的權益乘數）接分類色：兩條灰線只剩線型可分，而右軸那一條是另一個量尺，顏色不同才不會被當成對照
  if (props.palette === 'compare') {
    const others = getSeriesColors(resolvedMode.value, accentColorName.value, props.series.length)
    return props.series.map((_, i) => (i === 1 ? chartInk.value.muted : i === 0 ? others[0]! : others[i - 1]!))
  }
  if (props.palette === 'accent') {
    const ink = chartInk.value
    // 第一條是使用者選的強調色，其餘接墨色。三個墨色都量過 ≥3:1（primary 12.37/14.89、
    // secondary 5.80/7.95、muted 5.30/4.70）。超過四條線就繞回去，但這個色盤本來就是給兩三條
    // 不同量綱的線用的——要分得開的多條線走預設的 category。
    // 跟線同框的柱子拿最淡的墨色（2026-11-02 手機掃描：殖利率圖的現金股利黑柱比殖利率線還搶眼），線才是主角
    return props.series.map((series, i) =>
      i === 0
        ? getAccentColor(resolvedMode.value, accentColorName.value)
        : series.type === 'bar' ? ink.muted : ink[ACCENT_FOLLOWERS[(i - 1) % ACCENT_FOLLOWERS.length]!])
  }
  return getSeriesColors(resolvedMode.value, accentColorName.value, props.series.length)
})

// Index ranges of the consecutive periods where a series is below zero. A null period BREAKS a run
// rather than extending it —「not reported」is not「negative」, and shading it would assert a fall
// that was never filed.
function negativeRuns(list: LineChartEntry[], code: string): [number, number][] {
  const runs: [number, number][] = []
  let start: number | null = null
  list.forEach((entry, index) => {
    const value = entry.values[code]?.value
    if (value != null && value < 0) {
      if (start === null) start = index
    } else if (start !== null) {
      runs.push([start, index - 1])
      start = null
    }
  })
  if (start !== null) runs.push([start, list.length - 1])
  return runs
}

// 線疊在柱子上時，線底下多畫一條卡片底色的寬線、點加底色外框（2026-10-14，使用者：「顏色上應該沒有符合 a11y」）。量過：月均價的金
//（#8a6823）對紅柱 1.09:1、對綠柱 1.08:1，落在柱子上就融在一起，不符 WCAG 1.4.11。加了這圈底色後，金對白 5.14、白對紅 5.62、
// 白對綠 5.55（深色模式底色 #1e1e1e 對紅 5.48、對綠 7.43），線的兩側都 ≥3:1，而且不用改線或柱的顏色。只在圖上有柱子時才畫。
const HALO_WIDTH = 2
const hasBars = computed(() => props.series.some(series => series.type === 'bar'))

const periodLabel = (entry: LineChartEntry): string => entry.label ?? (entry.fiscalQuarter === null ? `${entry.fiscalYear} 年` : `${entry.fiscalYear} Q${entry.fiscalQuarter}`)

// periods 換成 x 軸上的索引；標籤不在軸上的區段不畫
const periodRanges = computed(() => {
  const labels = props.entries.map(periodLabel)
  return (props.periods ?? []).flatMap((period) => {
    const from = labels.indexOf(period.from)
    const to = period.to === null ? labels.length - 1 : labels.indexOf(period.to)
    return from >= 0 && to >= from ? [{ from, to, label: period.label }] : []
  })
})
const periodNames = computed(() => [...new Set(periodRanges.value.map(range => range.label))])
const periodFill = computed(() => ({ color: chartInk.value.muted, opacity: 0.16 }))

interface AxisTooltipParam { dataIndex?: number }

const axisIndexOf = (series: LineSeriesSpec) => (series.axis === 'right' ? 1 : 0)

// 有 marginCap／fenceCap 序列的軸：截不截、截哪一邊從這段畫得到的值算（左軸、右軸各自）
const capsAxis = (series: LineSeriesSpec) => series.marginCap || series.fenceCap
const fencedAxis = (axisIndex: number) => props.series.some(series => series.fenceCap && axisIndexOf(series) === axisIndex)
const capBounds = computed(() => [0, 1].map((axisIndex) => {
  const capped = props.series.filter(series => capsAxis(series) && axisIndexOf(series) === axisIndex)
  if (!capped.length) return null
  const groups = capped.map(series => props.entries.flatMap((entry) => {
    const value = entry.values[series.code]?.value
    return value == null ? [] : [value]
  }))
  return fencedAxis(axisIndex) ? fenceBounds(groups) : marginBounds(groups.flat())
}))
const capOf = (series: LineSeriesSpec, value: number | null) => (capsAxis(series) && value !== null ? cappedPoint(value, capBounds.value[axisIndexOf(series)]!) : null)
// 截到邊上的點換成箭頭，往裡收半個箭頭，不被繪圖區切掉
const arrowPoint = (cap: { value: number, up: boolean }) => ({ value: cap.value, symbol: 'arrow', symbolSize: 12, symbolRotate: cap.up ? 0 : 180, symbolOffset: [0, cap.up ? 6 : -6] })

// 有 growthLog 序列的軸：刻度從這段畫得到的值算（左軸、右軸各自）；離多數期別太遠的不算進軸，畫到邊上（growthLogAxis、growthLogCap）
const logAxis = computed(() => [0, 1].map((axisIndex) => {
  const growth = props.series.filter(series => series.growthLog && axisIndexOf(series) === axisIndex)
  return growth.length
    ? growthLogAxis(props.entries.flatMap(entry => growth.flatMap((series) => {
        const value = entry.values[series.code]?.value
        return value == null ? [] : [value]
      })))
    : {}
}))
const logCapOf = (series: LineSeriesSpec, value: number | null) => (series.growthLog && value !== null ? growthLogCap(value, logAxis.value[axisIndexOf(series)]!) : null)
const logCapped = computed(() => [0, 1].map(axisIndex => props.series.some(series => axisIndexOf(series) === axisIndex
  && props.entries.some(entry => logCapOf(series, entry.values[series.code]?.value ?? null)))))

// 主角與配角（hero）。右軸自己定刻度、整張高度：12-06 起放在下方一條道（右軸畫到資料最大值的 2.5 倍），2026-12-19 使用者：
// 「圖表縱軸我不再採用那種一半高度的y軸，請換成之前版本」，拿掉
const isHero = (index: number) => !!props.hero && index === 0
const isSupport = (index: number) => !!props.hero && index > 0

// 圖例與單位畫在圖外（SharedChartLegend）：單軸一組；雙軸左右各一組，各帶自己那一軸的單位。截了的那一軸多一項箭頭的說明
const legendGroups = computed<ChartLegendGroup[]>(() => {
  const items: ChartLegendItem[] = props.series.map((series, index) => series.type === 'bar'
    ? { name: series.name, color: series.signColored ? priceColors.value.up : seriesColors.value[index]!, kind: 'bar' }
    : series.type === 'range'
      ? { name: series.name, color: seriesColors.value[index]!, kind: 'band' }
      : { name: series.name, color: seriesColors.value[index]!, kind: 'line', dash: series.lineType, symbol: isSupport(index) ? undefined : series.symbol })
  const periods: ChartLegendItem[] = periodNames.value.map(name => ({ name, color: periodFill.value.color, kind: 'band' }))
  const cap = (axis: number): ChartLegendItem[] => (capBounds.value[axis] || logCapped.value[axis]
    ? [{ name: fencedAxis(axis) || logCapped.value[axis] ? FENCE_NOTE : MARGIN_CAP_NOTE, color: chartInk.value.muted, kind: 'arrow' }]
    : [])
  const onAxis = (axis: number) => items.filter((_, index) => axisIndexOf(props.series[index]!) === axis)
  // 線名已經帶了這一組的單位（杜邦的「資產週轉率（次）」「權益乘數（倍）」），組單位就不再寫一次：手機上「倍 / 次」會自己掉到第三列（2026-12-19，使用者「按照建議實作」）
  const unitOf = (unit: string, named: ChartLegendItem[]) => (unit.split(' / ').every(part => named.some(item => item.name.endsWith(`（${part}）`))) ? undefined : unit)
  return props.unitRight
    ? [{ unit: props.unit, items: [...onAxis(0), ...periods, ...cap(0)] }, { unit: unitOf(props.unitRight, onAxis(1)), items: [...onAxis(1), ...cap(1)], right: true }]
    : [{ unit: props.unit, items: [...items, ...periods, ...cap(0)] }]
})

// 區間帶：一條透明的下緣，上面疊「上緣 − 下緣」塗淡色。stackStrategy 'all'：下緣是負的（折價）時照樣往上疊，預設只疊同號的
function rangeSeries(series: LineSeriesSpec, index: number) {
  const lower = props.entries.map(entry => entry.values[series.code]?.value ?? null)
  const upper = props.entries.map(entry => entry.values[series.rangeTo ?? '']?.value ?? null)
  const common = { type: 'line', stack: `range-${series.code}`, stackStrategy: 'all', yAxisIndex: axisIndexOf(series), symbol: 'none', silent: true, lineStyle: { opacity: 0 }, emphasis: { disabled: true } }
  return [
    // 不給名字：SharedChart 用各 series 的名字組 aria-label，下緣不是資料
    { ...common, name: '', tooltip: { show: false }, data: lower },
    { ...common, name: series.name, areaStyle: { color: seriesColors.value[index], opacity: 0.2 }, data: lower.map((low, i) => (low === null || upper[i] == null ? null : upper[i]! - low)) }
  ]
}

// 刻度：百萬以上縮成萬（ETF 受益人數 4,000,000 → 400萬，右軸窄一半）；加權指數 48,000 這種照舊寫千分位
const axisNumber = (value: number) => (Math.abs(value) >= 1e6 ? formatSignificantDigits(value, 3) : groupThousands(value))

const chartOption = computed(() => {
  const list = props.entries
  return {
    // 圖例和單位在圖外（legendGroups），上緣只留最上面那個刻度的半格。左右貼齊：刻度的邊緣跟上面那列單位對齊。單軸圖右邊留 24px：
    // X 軸標籤置中在每一期上，月資料一格只有 4～5px，倒數兩三期的標籤有半個凸出圖外（00679B 折溢價的「2026-09」切成「2026-0」，
    // containLabel 沒算到）；雙軸圖凸出去的落在右軸刻度那一欄，不會被切
    grid: { left: 0, right: props.unitRight ? 0 : 24, top: 12, bottom: 28, containLabel: true },
    tooltip: {
      trigger: 'axis',
      formatter: (params: AxisTooltipParam | AxisTooltipParam[]) => {
        const index = (Array.isArray(params) ? params[0] : params)?.dataIndex ?? 0
        const entry = list[index]
        if (!entry) return ''
        const valueText = (series: LineSeriesSpec) => {
          // 空值照原因寫，同表格（reasonedCellText）：無法計算／不適用；沒帶原因的照各自的格式
          const text = (code: string) => {
            const point = entry.values[code]
            return point?.value == null && point?.nullReason ? nullReasonShortText(point.nullReason) : (series.format ?? props.format)(point?.value ?? null)
          }
          return series.type === 'range' && series.rangeTo ? `${text(series.code)}～${text(series.rangeTo)}` : text(series.code)
        }
        const remark = entry.remark ?? periodNotesText(props.series.map(series => entry.values[series.code]))
        // 提示框預設不折行（ECharts 的 white-space:nowrap），原因那一句在手機上要折
        const rows = entry.note
          ? `<div style="white-space:normal;max-width:min(16em,calc(100vw - 48px))">${entry.note}</div>`
          : props.series.map(series => `<div>${series.name}：${valueText(series)}</div>`).join('')
            + (remark ? `<div style="white-space:normal;max-width:min(16em,calc(100vw - 48px));margin-top:4px">${remark}</div>` : '')
        const inPeriod = periodRanges.value.find(range => index >= range.from && index <= range.to)
        return `<div style="font-size:1rem"><div style="font-weight:600;margin-bottom:4px">${periodLabel(entry)}${inPeriod ? `（${inPeriod.label}）` : ''}</div>${rows}</div>`
      }
    },
    xAxis: {
      type: 'category',
      data: list.map(entry => periodLabel(entry)),
      // 最後一期的標籤靠右對齊在它的刻度上，整個標籤都在圖裡（倒數第二、三期的由上面 grid.right 的 24px 接住）
      axisLabel: { alignMaxLabel: 'right' }
    },
    // The right axis draws no gridlines of its own — two interleaved sets of horizontal lines
    // read as a grid that belongs to neither series.
    yAxis: [
      {
        type: 'value',
        axisLabel: { formatter: axisNumber },
        ...(props.fitData ? { scale: true } : {}),
        ...(props.topAtLeast ? { max: (range: { max: number }) => (range.max < props.topAtLeast! ? props.topAtLeast : null) } : {}),
        ...logAxis.value[0],
        ...capBounds.value[0]
      },
      ...(props.unitRight
        ? [{
            type: 'value',
            splitLine: { show: false },
            axisLabel: { formatter: axisNumber },
            ...logAxis.value[1],
            ...capBounds.value[1]
          }]
        : [])
    ],
    series: [...props.series.flatMap<Record<string, unknown>>((series, index) => series.type === 'range' ? rangeSeries(series, index) : [
      ...(hasBars.value && series.type !== 'bar'
        ? [{
            // 不給名字：SharedChart 用各 series 的名字組圖表的 aria-label，外框不是資料
            name: '',
            type: 'line',
            yAxisIndex: series.axis === 'right' ? 1 : 0,
            z: 2,
            silent: true,
            tooltip: { show: false },
            emphasis: { disabled: true },
            symbol: series.symbol,
            symbolSize: 8 + HALO_WIDTH * 2,
            lineStyle: { width: 2.5 + HALO_WIDTH * 2, color: CARD_SURFACE[resolvedMode.value] },
            itemStyle: { color: CARD_SURFACE[resolvedMode.value] },
            connectNulls: false,
            data: list.map((entry) => {
              const value = entry.values[series.code]?.value ?? null
              return capOf(series, value)?.value ?? value
            })
          }]
        : []),
      {
      name: series.name,
      type: series.type ?? 'line',
      yAxisIndex: series.axis === 'right' ? 1 : 0,
      // Bars draw behind lines regardless of source order, so a line is never hidden by the
      // column it sits over.
      z: series.type === 'bar' ? 1 : 3,
      ...(series.baseline
        ? {
            markLine: {
              silent: true,
              symbol: 'none',
              // 用 baseline 的墨色而不是資料線的顏色：它是刻度不是資料，要讀得出來但不能跟線爭。
              lineStyle: { color: chartInk.value.baseline, width: 1, type: 'solid' },
              label: { show: false },
              data: [{ yAxis: Number(series.baseline === true ? 0 : series.baseline) }]
            }
          }
        : {}),
      ...(series.type === 'bar'
        ? { barMaxWidth: 18, barMinWidth: series.barMinWidth, itemStyle: { color: series.signColored ? priceColors.value.up : seriesColors.value[index] } }
        : {
            symbol: isSupport(index) ? 'none' : series.symbol,
            // 高齡友善介面的線條規格（2026-09-30 直接指示）：折線 ≤ 2 條、線寬 ≥ 2.5px、轉折點
            // ≥ 8px 實心標記。規格表寫主要資料折線最小 2.0px、建議 2.5–3.0px，這裡取建議區間的下緣。
            symbolSize: 8,
            // 截了的線每一點都畫：ECharts 在窄圖上會自動略過一些點，箭頭也跟著不見（375 寬時 5314 的 −100% 那排只剩一兩個）
            showAllSymbol: capsAxis(series) && capBounds.value[axisIndexOf(series)] ? true : 'auto',
            lineStyle: { width: isHero(index) ? 3.5 : isSupport(index) ? 2 : 2.5, type: series.lineType, color: seriesColors.value[index] },
            itemStyle: { color: seriesColors.value[index] },
            // `connectNulls: false` on purpose — a period with no filed figure leaves a real gap
            // in the line rather than a straight segment implying a value that was never reported.
            connectNulls: false
          }),
      // One band per CONTIGUOUS run of negative periods, rather than one per period: adjacent bands
      // would draw their edges against each other and read as stripes within a single downturn.
      // The ±0.5 puts each edge on the category boundary instead of on a point, so a one-period
      // run is a band the width of a period rather than a zero-width line.
      // `silent` so it never takes the axis tooltip from the points drawn over it.
      ...(series.negativeBand
        ? {
            markArea: {
              silent: true,
              itemStyle: { color: priceColors.value.down, opacity: 0.14 },
              data: negativeRuns(list, series.code).map(([from, to]) => [{ xAxis: from - 0.5 }, { xAxis: to + 0.5 }])
            }
          }
        : {}),
      data: list.map((entry) => {
        const value = entry.values[series.code]?.value ?? null
        const cap = capOf(series, value)
        if (cap) return arrowPoint(cap)
        // growthLog 超出軸的：線上的點同樣換成箭頭；柱子畫到邊上，箭頭由下面那一條補
        const logCap = logCapOf(series, value)
        if (logCap && series.type !== 'bar') return arrowPoint(logCap)
        const plotted = logCap?.value ?? (value !== null && series.growthLog ? growthLogValue(value) : value)
        if (value === null || !(series.type === 'bar' && series.signColored)) return plotted
        const color = series.growthLog && value <= -100 ? chartInk.value.muted : value < 0 ? priceColors.value.down : priceColors.value.up
        return { value: plotted, itemStyle: { color } }
      })
    },
    // 畫到邊上的柱子，邊上補一個箭頭：只有箭頭、沒有線的一條折線（同 useMetricHistoryChartOption）。不給名字：箭頭不是資料
    ...(series.type === 'bar' && series.growthLog && logCapped.value[axisIndexOf(series)]
      ? [{
          name: '',
          type: 'line',
          yAxisIndex: axisIndexOf(series),
          silent: true,
          z: 4,
          tooltip: { show: false },
          emphasis: { disabled: true },
          lineStyle: { opacity: 0 },
          itemStyle: { color: chartInk.value.muted },
          showAllSymbol: true,
          connectNulls: false,
          data: list.map((entry) => {
            const logCap = logCapOf(series, entry.values[series.code]?.value ?? null)
            return logCap ? arrowPoint(logCap) : null
          })
        }]
      : [])]), ...periodNames.value.map(name => ({
      // 只承載區段的灰底（與圖例那一項），沒有資料、不進提示框；灰底跨整個繪圖區的高度，所以掛在哪一軸都一樣
      name,
      type: 'line',
      data: [],
      silent: true,
      tooltip: { show: false },
      itemStyle: periodFill.value,
      markArea: {
        silent: true,
        itemStyle: periodFill.value,
        data: periodRanges.value.filter(range => range.label === name).map(range => [{ xAxis: range.from - 0.5 }, { xAxis: range.to + 0.5 }])
      }
    }))]
  }
})
</script>

<template>
  <div v-if="loading || entries.length > 1" class="stock-multi-line-chart" :aria-hidden="loading || undefined">
    <div v-if="loading" class="stock-multi-line-chart__frame app-skeleton" />
    <div v-else class="stock-multi-line-chart__frame">
      <SharedChartLegend :groups="legendGroups" />
      <SharedChart class="stock-multi-line-chart__plot" :option="chartOption" autoresize />
    </div>
  </div>
</template>

<style scoped>
/* 總高不變（骨架同高、載入不跳）：圖例占幾列，圖就少幾列的高度。手機加高，因為圖例在窄的時候會折成兩列。看的是圖自己的寬度，不是視窗：
   門檻 438 是桌機上最窄的圖（速覽格子一欄至少 480，扣框線 2、內距 40），所以桌機照舊 320，比它窄的只有手機直拿（2026-11-14 量的，
   375 寬 301px 圖例兩行）。手機的 400 是基本樣式，不支援容器查詢的舊瀏覽器照樣是手機的高度。根元素是容器，高度放在裡面那一層
   （容器查詢改不到容器自己） */
.stock-multi-line-chart {
  container-type: inline-size;
  width: 100%;
}

/* --line-chart-extra-height：呼叫的元件要圖再高一點時設（StockDupontChart：沒有切換鈕時補那一列） */
.stock-multi-line-chart__frame {
  display: flex;
  flex-direction: column;
  gap: 4px;
  height: calc(400px + var(--line-chart-extra-height, 0px));
}

@container (min-width: 438px) {
  .stock-multi-line-chart__frame {
    height: calc(320px + var(--line-chart-extra-height, 0px));
  }
}

.stock-multi-line-chart__plot {
  flex: 1;
  min-height: 0;
  width: 100%;
}
</style>
