<script setup lang="ts">
import type { MacroPageData } from '#shared/types/hub'

// 全國房市的卡片（2026-12-28，使用者 12-26 選甲，設計待選頁 #housing-card）：建材營造公司才釘得到、不在預設。上面是買賣移轉棟數、下面是住宅
// 建照的樓地板面積，都是到那個月為止 12 個月的合計，資料同安盈總經的房市頁。是全國的數字，卡片上寫明；不寫對股價的影響
const props = defineProps<{ page: MacroPageData; shortName: string }>()

const months = computed(() => housingMonths(props.page))
const { period, shown } = useChartPeriod({ all: months, keyOf: month => month.period, perYear: 12 })
const top = computed(() => ({ name: '房屋買賣移轉（近 12 個月）', unit: '萬棟', format: (value: number, index: number) => `${value.toFixed(1)}萬棟${yearChangeText(shown.value[index]?.salesYoy)}` }))
const areaText = (value: number, index: number) => `${groupThousands(Math.round(value))} 萬平方公尺${yearChangeText(shown.value[index]?.areaYoy)}`
</script>

<template>
  <SharedChartCard :period="period">
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <StockPriceIndicatorChart compact :dates="shown.map(month => month.period)" :close="shown.map(month => month.sales)" :top="top" :lines="[{ name: '住宅建照（近 12 個月）', data: shown.map(month => month.area) }]" unit="萬平方公尺" :format="areaText" />
    <p class="housing-card__note">全國的數字，不是{{ shortName }}的。移轉按登記的月份算，通常比簽約晚一個月左右。<NuxtLink :to="macroPagePath('housing')" class="hub-inline-link">看全國房市的完整數字</NuxtLink></p>
  </SharedChartCard>
</template>

<style scoped>
.housing-card__note {
  margin: 12px 0 0;
  line-height: 1.6;
}
</style>
