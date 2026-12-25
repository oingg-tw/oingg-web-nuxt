<script setup lang="ts">
import type { StockVolumePage } from '#shared/utils/trading-flows'

// 成交量的圖卡：上面股價、下面成交量。成交量頁與指標速覽的卡片是同一張。一年以內畫每一天、加 5 日與 20 日均量線，更長的（與自訂區間）畫每月日均
//（2026-12-25，使用者選甲「上漲日紅、下跌日綠」，設計待選頁 #volume-indicators）
const props = defineProps<{ page: StockVolumePage; compact?: boolean }>()

const { period, shown } = useChartPeriod({ all: computed(() => props.page.months), keyOf: month => month.month, perYear: 12, choices: DAILY_LOOKBACK_YEARS, window: ref('近3個月') })
const daily = computed(() => dailyWindowSince(period, props.page.days.at(-1)?.date))
const chart = computed(() => {
  if (daily.value === null) {
    return { dates: shown.value.map(month => month.month), close: shown.value.map(month => month.close), lines: [{ name: '每月日均成交量', data: shown.value.map(month => month.averageDailyLots), bar: true, directions: shown.value.map(month => month.change), directionNames: ['上漲月的日均成交量', '下跌月'] as [string, string] }] }
  }
  const days = props.page.days.filter(day => day.date > daily.value!)
  return {
    dates: days.map(day => day.date),
    close: days.map(day => day.close),
    lines: [{ name: '5 日平均', data: days.map(day => day.ma5) }, { name: '20 日平均', data: days.map(day => day.ma20) }, { name: '成交量', data: days.map(day => day.volume), bar: true, directions: days.map(day => day.change), directionNames: ['上漲日成交量', '下跌日'] as [string, string] }]
  }
})
</script>

<template>
  <SharedChartCard :period="period">
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <StockPriceIndicatorChart unit="張" :compact="compact" v-bind="chart" :format="volumeLots" />
  </SharedChartCard>
</template>
