<script setup lang="ts">
import type { ChartLegendGroup, ChartLegendItem } from '~/components/shared/SharedChartLegend.vue'

// 技術面的圖：上面一格收盤價、下面一格指標，共用時間軸（2026-12-24，使用者：「請把股價與kd分開，但是tooltip位置連動」；疊在同一格試過，
// 他說「圖表突然喪失任何識別度」）。按哪一格，直線都穿過兩格，一個提示框寫出全部。只畫數字：不畫 20／80 的線、不標交叉。
// 兩格畫在同一個 ECharts 裡才共用一個提示框，所以格子的位置在這裡算，指標那一格的圖例疊在兩格中間
export interface IndicatorLine {
  name: string
  data: (number | null)[]
  // 柱子。signed：正負兩色照讀者的漲跌顏色，位置（零線上下）也看得出來，不只靠顏色
  bar?: boolean
  signed?: boolean
  // 柱子照這一天（這個月）的漲跌上色：1 漲、-1 跌、0 沒有漲跌。成交量用：數值沒有正負。directionNames 是圖例上漲、下跌各寫什麼
  directions?: number[]
  directionNames?: [string, string]
  // 超出多數期別的畫到邊上、換成箭頭（同 StockMultiSeriesLineChart 的 fenceCap）；提示框照舊是原數字
  fenceCap?: boolean
  // 空值的原因，提示框照原因寫（無法計算／不適用）
  nullReasons?: (string | null | undefined)[]
}
const props = defineProps<{
  dates: string[]
  close: (number | null)[]
  lines: IndicatorLine[]
  // 指標的單位，寫在它那一格的左上角；沒有單位的（KD、RSI）不給
  unit?: string
  format?: (value: number, index: number) => string
  // 上面那一格不是收盤價時（全國房市的卡片，2026-12-28）：名稱、單位與提示框裡的寫法
  top?: { name: string; unit: string; format: (value: number, index: number) => string }
  // 刻度固定 0～100（KD、RSI）
  percentile?: boolean
  // 指標速覽的卡片：寬的時候跟同一排的折線圖一樣高（320）
  compact?: boolean
}>()

const { resolvedMode, color, market } = useAppTheme()
const { scale } = useTextScale()
const rem = computed(() => scale.value / 100)
const ink = computed(() => getChartInk(resolvedMode.value))
const closeColor = computed(() => getSeriesColors(resolvedMode.value, color.value, 1)[0]!)
const directions = computed(() => getPriceColors(resolvedMode.value, market.value))
const DASH = ['solid', 'dashed'] as const
const lineColor = (index: number) => (index === 0 ? ink.value.primary : ink.value.secondary)

// 整張圖 400，同折線圖在手機上的高度（StockMultiSeriesLineChart 的 frame）；438 也是那裡的門檻。圖例與日期那兩列跟著字級變高，畫圖的格子不變
const width = ref(0)
const small = computed(() => props.compact && width.value >= 438)
const priceHeight = computed(() => (small.value ? 122 : 164))
const linesHeight = computed(() => (small.value ? 80 : 118))
const TOP = 10
// 圖例折成兩行時（320 寬＋放大字級的 MACD）照實際高度讓開，不壓到上面那格的刻度
const legendRef = ref<{ $el: HTMLElement } | null>(null)
const measured = ref(0)
const legendHeight = computed(() => Math.max(48 * rem.value, measured.value + 12))
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    measured.value = entry!.borderBoxSize[0]!.blockSize
    width.value = entry!.borderBoxSize[0]!.inlineSize
  })
  observer.observe(legendRef.value!.$el)
})
onUnmounted(() => observer?.disconnect())
const linesTop = computed(() => TOP + priceHeight.value + legendHeight.value)
const height = computed(() => linesTop.value + linesHeight.value + 32 * rem.value)
// 兩格的左緣要對齊，所以左邊留的寬度自己算：照兩格裡最長的那個刻度（一個數字約 9px）
const longest = (values: (number | null)[]) => Math.max(...values.map(value => (value === null ? 0 : groupThousands(Math.round(value)).length)))
const left = computed(() => Math.max(52, 16 + 9 * Math.max(longest(props.close), ...props.lines.map(line => longest(line.data)))) * rem.value)

// 半年以內寫月／日，更長的寫年月
const byDay = computed(() => props.dates.length > 1 && props.dates[0]!.length > 7 && Date.parse(props.dates.at(-1)!) - Date.parse(props.dates[0]!) < 200 * 86_400_000)
const dateLabel = (date: string) => (byDay.value ? `${Number(date.slice(5, 7))}/${Number(date.slice(8))}` : date.slice(0, 7))
function valueText(line: IndicatorLine, index: number): string {
  const value = line.data[index]
  if (value != null) return props.format ? props.format(value, index) : value.toFixed(2)
  const reason = line.nullReasons?.[index]
  return reason ? nullReasonShortText(reason) : '－'
}

const bounds = computed(() => (props.lines.some(line => line.fenceCap) ? fenceBounds(props.lines.map(line => line.data.filter(value => value !== null))) : null))
const barColor = (line: IndicatorLine) => (line.signed ? directions.value.up : ink.value.muted)
const topName = computed(() => props.top?.name ?? '收盤價')
function topText(index: number): string {
  const value = props.close[index]
  if (!props.top) return `${averagePriceText(value)} 元`
  return value == null ? '－' : props.top.format(value, index)
}
const byDirection = (direction: number) => ({ color: direction > 0 ? directions.value.up : direction < 0 ? directions.value.down : ink.value.muted, opacity: 0.6 })
const legend = computed<ChartLegendGroup[]>(() => [{
  unit: props.unit,
  items: [
    ...props.lines.flatMap((line, index): ChartLegendItem | ChartLegendItem[] => (line.directions
      ? [directions.value.up, directions.value.down].map((color, at) => ({ name: line.directionNames?.[at] ?? '', color, kind: 'bar' as const }))
      : line.bar ? { name: line.name, color: barColor(line), kind: 'bar' as const } : { name: line.name, color: lineColor(index), kind: 'line' as const, dash: DASH[index] })),
    ...(bounds.value ? [{ name: FENCE_NOTE, color: ink.value.muted, kind: 'arrow' as const }] : [])
  ]
}])

function linePoint(value: number | null) {
  const cap = value === null ? null : cappedPoint(value, bounds.value)
  return cap ? { value: cap.value, symbol: 'arrow', symbolSize: 12, symbolRotate: cap.up ? 0 : 180, symbolOffset: [0, cap.up ? 6 : -6] } : value
}
function barPoint(line: IndicatorLine, value: number | null, index: number) {
  if (line.directions) return { value, itemStyle: byDirection(line.directions[index] ?? 0) }
  return line.signed ? { value, itemStyle: byDirection((value ?? 0) < 0 ? -1 : 1) } : value
}

const option = computed(() => ({
  grid: [
    { left: left.value, right: 28, outerBoundsMode: 'none', top: TOP, height: priceHeight.value },
    { left: left.value, right: 28, outerBoundsMode: 'none', top: linesTop.value, height: linesHeight.value }
  ],
  axisPointer: { link: [{ xAxisIndex: 'all' }] },
  tooltip: {
    trigger: 'axis',
    formatter: (params: { dataIndex: number }[]) => {
      const index = params[0]?.dataIndex ?? 0
      const rows = [`${topName.value}：${topText(index)}`, ...props.lines.map(line => `${line.name}：${valueText(line, index)}`)]
      return `<div style="font-size:1rem"><div style="font-weight:600;margin-bottom:4px">${props.dates[index]}</div>${rows.map(row => `<div>${row}</div>`).join('')}</div>`
    }
  },
  xAxis: [
    { type: 'category', gridIndex: 0, data: props.dates, axisTick: { show: false }, axisLabel: { show: false } },
    { type: 'category', gridIndex: 1, data: props.dates, axisTick: { show: false }, axisLabel: { alignMaxLabel: 'right', formatter: dateLabel } }
  ],
  yAxis: [
    { type: 'value', gridIndex: 0, scale: true, splitNumber: 4 },
    // 上面那格不是股價時兩格都是量，刻度用同一種（都不從 0），起伏才能互相比
    { type: 'value', gridIndex: 1, scale: !!props.top, splitNumber: props.top ? 2 : 3, ...(props.percentile ? { min: 0, max: 100, interval: 50 } : bounds.value) }
  ],
  series: [
    { name: topName.value, type: 'line', symbol: 'none', data: props.close, lineStyle: { width: 2.5, color: closeColor.value }, itemStyle: { color: closeColor.value } },
    ...props.lines.map((line, index) => ({
      name: line.name, xAxisIndex: 1, yAxisIndex: 1,
      ...(line.bar
        ? { type: 'bar', z: 1, barMaxWidth: 18, itemStyle: { color: barColor(line) }, data: line.data.map((value, index) => barPoint(line, value, index)) }
        : { type: 'line', symbol: 'none', showAllSymbol: true, data: line.data.map(linePoint), lineStyle: { width: 2, type: DASH[index], color: lineColor(index) }, itemStyle: { color: lineColor(index) } })
    }))
  ]
}))
</script>

<template>
  <div class="price-indicator">
    <SharedChartLegend :groups="[{ unit: top?.unit ?? '元', items: [{ name: topName, color: closeColor, kind: 'line' }] }]" />
    <div class="price-indicator__plot" :style="{ height: `${height}px` }">
      <SharedChart :option="option" autoresize />
      <SharedChartLegend ref="legendRef" class="price-indicator__legend" :style="{ bottom: `${height - linesTop}px` }" :groups="legend" />
    </div>
  </div>
</template>

<style scoped>
.price-indicator {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.price-indicator__plot {
  position: relative;
}

/* 疊在兩格中間：靠近下面那一格，滑鼠與手指照樣碰得到圖 */
.price-indicator__legend {
  position: absolute;
  right: 0;
  left: 0;
  padding-bottom: 8px;
  pointer-events: none;
}
</style>
