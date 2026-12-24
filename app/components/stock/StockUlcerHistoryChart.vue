<script setup lang="ts">
import type { UlcerBreakdown, UlcerHistoryKind } from '~/utils/ulcer-index'

// 潰瘍指數每個月底的歷史（2026-12-07 從指標頁抽出來）：指標頁的第一張就是指標速覽的卡片這一張（使用者 12-07：「按照慣例，速覽卡片圖表會與
// 該指標的圖表一樣」，12-08：「該指標頁面的第一個圖表 必須是 速覽的圖表 以維持全站風格一致」，看過兩案選甲），只畫潰瘍指數、控制列只有近N年；
// 指標頁第三張是同一個元件畫潰瘍表現指數（kind）。潰瘍表現指數在回落接近 0 的月份會很大，超出多數月份的畫到邊上（fenceCap，同杜邦分析）。
// 圖的近N年是畫哪幾年，跟計算期間（years，數據中台用哪一段時間算）是兩件事。2026-12-25 起上面一格是每個月底的收盤價（StockPriceIndicatorChart）
const props = withDefaults(defineProps<{ code: string, breakdown: UlcerBreakdown | null, years: number, kind?: UlcerHistoryKind, compact?: boolean }>(), { kind: 'ulcerIndex' })

const closes = useMonthCloses(() => props.code)
const entries = computed(() => ulcerHistoryEntries(props.breakdown, props.kind))
const { period, shown } = useChartPeriod({ all: entries, keyOf: entry => entry.label!, perYear: 12 })
const points = computed(() => shown.value.map(entry => entry.values[props.kind]))
const line = computed(() => ({
  name: `每個月底的近 ${props.years} 年${props.kind === 'ulcerIndex' ? '潰瘍指數' : '潰瘍表現指數'}`,
  data: points.value.map(point => point?.value ?? null),
  nullReasons: points.value.map(point => point?.nullReason),
  fenceCap: props.kind === 'ulcerPerformanceIndex'
}))
</script>

<template>
  <SharedChartCard :period="period">
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <StockPriceIndicatorChart :compact="compact" :unit="kind === 'ulcerIndex' ? '%' : undefined" :dates="shown.map(entry => entry.label!)" :close="shown.map(entry => closes.get(entry.label!) ?? null)" :lines="[line]" :format="kind === 'ulcerIndex' ? ulcerPercentText : ulcerRatioText" />
  </SharedChartCard>
</template>
