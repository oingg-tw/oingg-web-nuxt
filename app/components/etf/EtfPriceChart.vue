<script setup lang="ts">
import type { LineChartEntry, LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'

// ETF 價格走勢的圖卡：收盤價與含息還原價。價格走勢頁與速覽卡片是同一張。近一年畫每一天，更長的畫每週最後一天（同均線）
const props = defineProps<{ page: EtfPricePage }>()

const entriesOf = ({ dates, close, total }: EtfPriceColumns): LineChartEntry[] => dates.map((label, index) => ({ label, values: { close: { value: close[index]! }, ...(total ? { total: { value: total[index]! } } : {}) } }))
const weeks = computed(() => entriesOf(props.page.weeks))
const days = computed(() => entriesOf(props.page.days))
const { period, shown: shownWeeks } = useChartPeriod({ all: weeks, keyOf: entry => entry.label!, perYear: 52 })
const shown = computed(() => (!period.active.value && (period.window.value === '近1年' || period.window.value === null) ? days.value : shownWeeks.value))
const format = (value: number | null) => (value === null ? '－' : `${etfPriceText(value)} 元`)
const series = computed<LineSeriesSpec[]>(() => [
  { code: 'close', name: '收盤價', lineType: 'solid', symbol: 'circle', format },
  ...(props.page.weeks.total ? [{ code: 'total', name: '含息還原價', lineType: 'solid', symbol: 'triangle', format } as const] : [])
])
</script>

<template>
  <SharedChartCard :period="period">
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <StockMultiSeriesLineChart hero fit-data :entries="shown" :series="series" unit="元" :format="format" />
  </SharedChartCard>
</template>
