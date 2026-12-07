<script setup lang="ts">
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'
import type { UlcerBreakdown, UlcerHistoryKind } from '~/utils/ulcer-index'

// 潰瘍指數每個月底的歷史（2026-12-07 從指標頁抽出來）：指標頁的第二張卡片，指標速覽的卡片也畫這一張（使用者：「按照慣例，速覽卡片圖表會與
// 該指標的圖表一樣，但是潰瘍指數沒有按照這個慣例，請務必修正」：速覽原本畫第一張的回落曲線，標題寫潰瘍指數、圖卻是離高點）。
// 一次畫一個指數，用切換看；潰瘍表現指數在回落接近 0 的月份會很大，超出多數月份的畫到邊上（fenceCap，同杜邦分析）。
// 圖的近N年是畫哪幾年，跟計算期間（years，數據中台用哪一段時間算）是兩件事
const props = defineProps<{ breakdown: UlcerBreakdown | null, years: number }>()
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
    <template #controls>
      <el-radio-group v-model="kind" class="app-radio-fill" aria-label="看哪一個指數">
        <el-radio-button value="ulcerIndex">潰瘍指數</el-radio-button>
        <el-radio-button value="ulcerPerformanceIndex">潰瘍表現指數</el-radio-button>
      </el-radio-group>
    </template>
    <StockMultiSeriesLineChart :entries="shown" :series="series" palette="accent" :unit="kind === 'ulcerIndex' ? '%' : ''" :format="kind === 'ulcerIndex' ? ulcerPercentText : ulcerRatioText" />
  </SharedChartCard>
</template>
