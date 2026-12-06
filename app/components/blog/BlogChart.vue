<script setup lang="ts">
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'
import type { MetricCatalog } from '~/composables/screener/useFilterSchema'
import type { BlogChartSpec } from '~/utils/blog-chart'

// 部落格文章裡的一張圖（2026-12-07，資料形狀與規則在 app/utils/blog-chart.ts）：用個股頁同一套圖表元件畫業務中台凍結的數字，
// 圖說底下寫資料截至哪一天，接「看最新」連到那一張圖在個股頁的位置。讀不懂就整張換成「圖表暫時無法顯示」，圖說照樣在
const props = defineProps<{ spec: BlogChartSpec | null; caption: string }>()

const model = computed(() => blogChartModel(props.spec))

// 指標走勢：端點只給代號，名稱與單位讀型錄（同排行頁，伺服器有快取）。單位最多兩種，第二種放右軸；型錄沒有的代號整張不畫
const isMetrics = model.value?.kind === 'metrics'
const { data: catalog, pending: catalogPending } = await useFetch<MetricCatalog>('/api/hub/metrics', { key: 'hub-metrics', default: () => ({ categories: [] }), immediate: isMetrics })
const LINE_TYPES = ['solid', 'dashed', 'dotted'] as const
const SYMBOLS = ['circle', 'triangle', 'rect'] as const
const valueText = (unit: string | null) => (value: number | null) => (value === null ? '－' : minusSign(unit === '%' ? `${value.toFixed(2)}%` : `${value.toFixed(2)}${unit ? ` ${unit}` : ''}`))
const metricChart = computed(() => {
  const current = model.value
  if (current?.kind !== 'metrics') return null
  const metrics = catalog.value.categories.flatMap(category => category.metrics)
  const found = current.codes.map(code => metrics.find(metric => metric.key === code))
  if (found.some(metric => !metric)) return null
  const units = [...new Set(found.map(metric => metric!.unit ?? ''))]
  if (units.length > 2) return null
  const series: LineSeriesSpec[] = found.map((metric, index) => ({
    code: current.codes[index]!,
    name: metricDisplayName(metric!),
    lineType: LINE_TYPES[index]!,
    symbol: SYMBOLS[index]!,
    axis: (metric!.unit ?? '') === units[0] ? 'left' : 'right',
    format: valueText(metric!.unit ?? null)
  }))
  return { series, unit: units[0] ?? '', unitRight: units[1], format: valueText(units[0] || null) }
})

const drawable = computed(() => !!model.value && (model.value.kind !== 'metrics' || catalogPending.value || !!metricChart.value))
const latest = computed(() => (model.value ? blogChartLatestPath(model.value) : null))
</script>

<template>
  <figure class="blog-chart">
    <template v-if="model && drawable">
      <StockDividendYieldHistoryChart v-if="model.kind === 'yield'" :entries="model.entries" :cash-dividends="[]" />
      <StockMonthlyRevenueChart v-else-if="model.kind === 'revenue'" :measure="model.measure" :entries="model.entries" :monthly-prices="[]" :price-break-months="[]" />
      <SharedChartCard v-else>
        <StockMultiSeriesLineChart
          :loading="!metricChart"
          :entries="model.entries"
          :series="metricChart?.series ?? []"
          :unit="metricChart?.unit ?? ''"
          :unit-right="metricChart?.unitRight"
          :format="metricChart?.format ?? valueText(null)"
        />
      </SharedChartCard>
    </template>
    <p v-else class="app-card blog-chart__fallback">圖表暫時無法顯示</p>
    <figcaption class="blog-chart__caption">{{ caption }}</figcaption>
    <p v-if="model && drawable && latest" class="blog-chart__meta">
      <template v-if="spec?.asOf">資料截至 {{ spec.asOf }}・</template><NuxtLink :to="latest" class="hub-inline-link">看最新 ›</NuxtLink>
    </p>
  </figure>
</template>

<style scoped>
.blog-chart {
  margin: 28px 0;
}

.blog-chart__fallback {
  margin: 0;
  padding: 32px 16px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.blog-chart__caption {
  margin-top: 8px;
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);
}

.blog-chart__meta {
  margin: 4px 0 0;
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);
}
</style>
