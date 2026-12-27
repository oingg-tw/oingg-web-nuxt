<script setup lang="ts">
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'
import type { MacroSeriesPoint } from '#shared/types/hub'
import type { MacroSectionSpec } from '#shared/utils/macro-pages'

// 總經參考序列頁的一段：問題、最新一期一句話、走勢圖（近N年與自訂區間）。主序列與第二段（海關進出口、住宅建照）共用
const props = defineProps<{ id: string; section: MacroSectionSpec; points: MacroSeriesPoint[]; perYear: number }>()

const { section } = props
const specs = section.series.filter(spec => !spec.tableOnly)
// 頭尾每一支都沒有值的期別不畫（1987 年貨幣總計數的頭 12 個月沒有年增率），中間的留空白
const shownPoints = computed(() => trimEmptyEnds(props.points, point => specs.some(spec => point.values[spec.key] != null)))
const valueText = (value: number | null | undefined) => macroValueText(value, section)
const changeText = (point: MacroSeriesPoint) => specs.flatMap(spec => {
  const change = spec.change ? point.values[spec.change.key] : null
  return change == null ? [] : [`${specs.length > 1 ? spec.name : ''}${change < 0 ? spec.change!.less : spec.change!.more} ${Math.abs(change).toFixed(2)}%`]
}).join('、')
const entries = computed(() => shownPoints.value.map(point => ({ label: point.period, values: Object.fromEntries(specs.map(spec => [spec.key, { value: point.values[spec.key] ?? null }])), remark: changeText(point) || undefined })))
const series: LineSeriesSpec[] = specs.map((spec, index) => ({ code: spec.key, name: spec.name, lineType: spec.lineType, symbol: spec.symbol, format: valueText, ...(index === 0 && section.reference !== undefined ? { baseline: section.reference } : {}) }))
const { period, shown } = useChartPeriod({ all: entries, keyOf: entry => entry.label, perYear: props.perYear })
</script>

<template>
  <section class="stock-page-section" :aria-labelledby="`macro-${id}-heading`">
    <h2 :id="`macro-${id}-heading`" class="stock-page-section__title">{{ section.question ?? `最新一期的${section.topic}是多少？` }}</h2>
    <p class="hub-answer">{{ macroSectionAnswer(section, shownPoints.at(-1)) }}</p>
    <SharedChartCard v-if="entries.length > 1" :period="period">
      <StockMultiSeriesLineChart :entries="shown" :series="series" palette="accent" :unit="section.unit" :format="valueText" :fit-data="section.reference !== undefined" />
    </SharedChartCard>
  </section>
</template>
