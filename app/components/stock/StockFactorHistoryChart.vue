<script setup lang="ts">
import type { LineChartEntry, LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'

// 個股輪廓組成指標的逐月歷史（2026-12-22，factor-history.ts）：一張圖一個數字，同潰瘍指數頁（使用者選「一張一個指數」），控制列只有近N年。
// 零基準線：月營收的兩支正負各有意思，距 52 週高點的 0 就是新高。超出多數月份的畫到邊上（fenceCap，同杜邦分析；距 52 週高點不會超過 0，不需要）
// closes：股價算出來的那幾支，上面多一格每個月底的收盤價（2026-12-25，StockPriceIndicatorChart）
const props = defineProps<{ entries: LineChartEntry[]; code: string; name: string; unit: string; fenceCap?: boolean; closes?: Map<string, number | null> }>()

const entries = computed(() => props.entries)
const { period, shown } = useChartPeriod({ all: entries, keyOf: entry => entry.label!, perYear: 12 })
const format = (value: number | null) => metricCellText({ value, nullReason: null }, props.unit)
const series = computed<LineSeriesSpec[]>(() => [{ code: props.code, name: props.name, lineType: 'solid', symbol: 'circle', format, fenceCap: props.fenceCap, baseline: true }])
</script>

<template>
  <SharedChartCard :period="period">
    <StockPriceIndicatorChart v-if="closes" :unit="unit" :dates="shown.map(entry => entry.label!)" :close="shown.map(entry => closes!.get(entry.label!) ?? null)" :lines="[{ name, data: shown.map(entry => entry.values[code]?.value ?? null), fenceCap }]" :format="format" />
    <StockMultiSeriesLineChart v-else :entries="shown" :series="series" palette="accent" :unit="unit" :format="format" />
  </SharedChartCard>
</template>
