<script setup lang="ts">
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'
import type { UlcerBreakdown, UlcerHistoryKind } from '~/utils/ulcer-index'

// 潰瘍指數每個月底的歷史（2026-12-07 從指標頁抽出來）：指標頁的第一張就是指標速覽的卡片這一張（使用者 12-07：「按照慣例，速覽卡片圖表會與
// 該指標的圖表一樣」，12-08：「該指標頁面的第一個圖表 必須是 速覽的圖表 以維持全站風格一致」，看過兩案選甲），只畫潰瘍指數、控制列只有近N年；
// 指標頁第三張是同一個元件畫潰瘍表現指數（kind）。潰瘍表現指數在回落接近 0 的月份會很大，超出多數月份的畫到邊上（fenceCap，同杜邦分析）。
// 圖的近N年是畫哪幾年，跟計算期間（years，數據中台用哪一段時間算）是兩件事
// switchable：要不要放潰瘍指數／潰瘍表現指數的切換（乙案用過，現在沒有地方開）；不放就畫 kind 那一個
const props = defineProps<{ breakdown: UlcerBreakdown | null, years: number, switchable?: boolean }>()
const kind = defineModel<UlcerHistoryKind>('kind', { default: 'ulcerIndex' })

const entries = computed(() => ulcerHistoryEntries(props.breakdown, kind.value))
const { period, shown } = useChartPeriod({ all: entries, keyOf: entry => entry.label!, perYear: 12 })
const series = computed<LineSeriesSpec[]>(() => kind.value === 'ulcerIndex'
  ? [{ code: 'ulcerIndex', name: `每個月底的近 ${props.years} 年潰瘍指數`, lineType: 'solid', symbol: 'circle', format: ulcerPercentText }]
  : [{ code: 'ulcerPerformanceIndex', name: `每個月底的近 ${props.years} 年潰瘍表現指數`, lineType: 'solid', symbol: 'circle', format: ulcerRatioText, fenceCap: true, baseline: true }])
</script>

<template>
  <SharedChartCard :period="period">
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <template v-if="switchable" #controls>
      <el-radio-group v-model="kind" class="app-radio-fill" aria-label="看哪一個指數">
        <el-radio-button value="ulcerIndex">潰瘍指數</el-radio-button>
        <el-radio-button value="ulcerPerformanceIndex">潰瘍表現指數</el-radio-button>
      </el-radio-group>
    </template>
    <StockMultiSeriesLineChart :entries="shown" :series="series" palette="accent" :unit="kind === 'ulcerIndex' ? '%' : ''" :format="kind === 'ulcerIndex' ? ulcerPercentText : ulcerRatioText" />
  </SharedChartCard>
</template>
