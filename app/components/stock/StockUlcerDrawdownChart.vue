<script setup lang="ts">
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'
import type { UlcerBreakdown } from '~/utils/ulcer-index'

// 潰瘍指數的回落曲線（2026-12-05）：計算期間內每天離期間起點以來最高收盤跌多少（數據中台的 drawdown，含息還原、≤ 0），零是基準線；
// 最大回落那一段（高點到谷底）是灰底，圖例寫「最大回落」。個股頁的第一張卡片（指標速覽的卡片 2026-12-07 起改畫每個月底的歷史，StockUlcerHistoryChart）。
// 圖的範圍就是計算期間（頁首的切換），所以沒有自己的近N年選單
const props = defineProps<{ breakdown: UlcerBreakdown | null }>()

const entries = computed(() => ulcerDrawdownEntries(props.breakdown))
const periods = computed(() => ulcerDrawdownPeriods(props.breakdown))
const SERIES: LineSeriesSpec[] = [{ code: 'drawdown', name: '離高點', lineType: 'solid', symbol: 'circle', baseline: true, format: ulcerPercentText }]
</script>

<template>
  <StockMultiSeriesLineChart v-if="entries.length > 1" :entries="entries" :series="SERIES" palette="accent" unit="%" :format="ulcerPercentText" :periods="periods" />
</template>
