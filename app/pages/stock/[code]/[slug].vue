<script setup lang="ts">
import type { MetricPageDefinition } from '#shared/utils/metric-pages'
import type { MetricCategory } from '~/composables/screener/useFilterSchema'
// /stock/{code}/{slug}：個股 × 指標專頁的分派（2026-09-20）。Nuxt 一個目錄只能有一個動態段，所以這個檔案接住所有登記在 METRIC_PAGES
// 的 slug，自己不畫頁面，交給 StockMetricDetailPage（目前值 → 逐期數據 → 計算依據 → 是什麼）。原本還分派徽章頁（StockBadgeDetailPage），
// 2026-11-26 那七頁搬進 METRIC_PAGES，徽章頁整套拿掉（見 shared/utils/metric-pages.ts 的檔頭）。
// 有自己路由檔的兄弟頁（dividend.vue、balance-sheet.vue…）Nuxt 會先解析，不會到這裡；登記表裡沒有的 slug 是真的 404，不畫空殼。
const route = useRoute()
// 併進母頁的舊網址 301 過去（MERGED_METRIC_SLUGS：股東回饋組成、營業費用組成、保障倍數的近 3 年與近 5 年）
const slug = String(route.params.slug)
const merged = MERGED_METRIC_SLUGS[slug]
if (merged) await navigateTo(`/stock/${String(route.params.code)}/${merged}`, { redirectCode: 301, replace: true })
// 不在登記表的，看是不是照型錄自動開的頁（findAutoMetric，2026-12-22）：名稱照型錄，「近 1 年」這種期間後綴由版型寫在句子裡
const metricPage = merged ? null : findMetricPage(slug) ?? autoMetricPage((await useFilterSchema()).data.value.categories)
if (!merged && !metricPage) throw createError({ statusCode: 404, statusMessage: 'unknown stock sub-page', fatal: true })

function autoMetricPage(categories: MetricCategory[]): MetricPageDefinition | null {
  // 型錄讀不到：不知道有沒有這一頁，不能說 404
  if (!categories.length) throw createError({ statusCode: 503, statusMessage: 'metric catalog unavailable', fatal: true })
  const metrics = categories.flatMap(category => category.metrics)
  const auto = findAutoMetric(slug, metrics.map(metricSupportOf), route.query.period)
  const metric = auto && metrics.find(item => item.key === auto.metricCode)
  if (!metric) return null
  const topic = metric.nameSuffix?.startsWith('近') ? metric.name : metricDisplayName(metric)
  // 銀行專屬的（代碼 bank 開頭）：別的公司說誰才有，不寫「目前沒有資料」
  return { slug, topic, titleKeywords: `${topic}怎麼算出來的`, auto: true, ...(metric.key.startsWith('bank') ? { bankOnly: '只有銀行與金控有' } : {}), ...auto }
}
</script>

<template>
  <StockMetricDetailPage v-if="metricPage" :metric-page="metricPage" />
</template>
