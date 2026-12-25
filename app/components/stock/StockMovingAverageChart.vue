<script setup lang="ts">
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'

// 均線的圖卡：收盤價與 20、60、120 日均線四條線。均線頁與指標速覽的卡片是同一張。近一年畫每一天，更長的畫每週最後一天
const props = defineProps<{ page: MovingAveragePage }>()

const weeks = computed(() => movingAverageEntries(props.page.weeks))
const days = computed(() => movingAverageEntries(props.page.days))
const { period, shown: shownWeeks } = useChartPeriod({ all: weeks, keyOf: entry => entry.label!, perYear: 52, window: ref('近1年') })
const shown = computed(() => (!period.active.value && (period.window.value === '近1年' || period.window.value === null) ? days.value : shownWeeks.value))
const format = (value: number | null) => (value === null ? '－' : `${averagePriceText(value)} 元`)
const SERIES: LineSeriesSpec[] = MOVING_AVERAGE_LINES.map((line, index) => ({ code: line, name: MOVING_AVERAGE_NAMES[line], lineType: 'solid', symbol: (['circle', 'triangle', 'rect', 'diamond'] as const)[index]!, format }))
</script>

<template>
  <SharedChartCard :period="period">
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <StockMultiSeriesLineChart hero fit-data :entries="shown" :series="SERIES" unit="元" :format="format" />
  </SharedChartCard>
</template>
