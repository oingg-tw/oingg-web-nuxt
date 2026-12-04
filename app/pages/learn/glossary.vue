<script setup lang="ts">
import type { MetricCatalog } from '~/composables/screener/useFilterSchema'
// /learn/glossary — 指標辭典（2026-12-04，新手專區 v3 首頁的「遇到看不懂的詞，查這裡」）。暫時的版本：原本新手專區首頁下半的六組
// 搬到這裡（依投資人的問題分組，每組先列編輯挑的幾個），組頁列出那一組全部的指標。畫布 v1 畫過的辭典（分組＋搜尋、照常用程度排）
// 之後再做。
const GLOSSARY_METRICS = new Set(LEARN_GROUPS.flatMap(group => group.core.flatMap(item => ('metric' in item ? [item.metric] : []))))
// payload 只帶「代號 → 名稱」，不帶完整型錄（261K，2026-11-12 PSI）
const { data: metricNames } = await useAsyncData('learn-metric-names', async () => {
  const catalog = await $fetch<MetricCatalog>('/api/hub/metrics')
  return Object.fromEntries(catalog.categories.flatMap(category => category.metrics).filter(metric => GLOSSARY_METRICS.has(metric.key)).map(metric => [metric.key, metricDisplayName(metric)]))
}, { default: () => ({}) as Record<string, string> })

const groups = computed(() =>
  LEARN_GROUPS.map(group => ({
    ...group,
    links: group.core.flatMap((item) => {
      if ('topic' in item) {
        const topic = findLearnTopic(item.topic)
        return topic ? [{ key: topic.slug, label: topic.topic, to: learnTopicPath(topic.slug) }] : []
      }
      const label = metricNames.value[item.metric]
      return label ? [{ key: item.metric, label, to: metricPath(item.metric) }] : []
    })
  }))
)

const { breadcrumbs } = useHubPageSeo({
  title: '指標辭典：照六個問題分組查財報名詞',
  description: '新手專區的指標辭典：照賺不賺錢、配給股東多少、現在貴不貴、賺的是不是真錢、會不會倒、還會不會成長六個問題分組，每組先列最常用的指標。',
  path: '/learn/glossary',
  breadcrumbs: [
    { label: '首頁', to: '/' },
    { label: '新手專區', to: '/learn' },
    { label: '指標辭典', to: '/learn/glossary' }
  ]
})
</script>

<template>
  <div class="app-page app-page--compact">
    <h1 class="app-page__title">指標辭典</h1>
    <StockBreadcrumb :items="breadcrumbs" />
    <LearnNav active-to="/learn/glossary" />

    <StockQuestionSection
      v-for="group in groups"
      :id="`learn-group-${group.slug}`"
      :key="group.slug"
      :question="group.question"
      :answer="group.answer"
    >
      <p class="hub-answer">
        先看：<template v-for="(link, linkIndex) in group.links" :key="link.key"><template v-if="linkIndex">、</template><NuxtLink :to="link.to" class="hub-inline-link">{{ link.label }}</NuxtLink></template>。<NuxtLink :to="learnTopicPath(group.slug)" class="hub-inline-link">看這一組的全部指標</NuxtLink>
      </p>
    </StockQuestionSection>

    <p class="hub-disclaimer">以上為指標與方法本身的說明，不代表本站對任何個股之評等或投資建議。</p>
  </div>
</template>
