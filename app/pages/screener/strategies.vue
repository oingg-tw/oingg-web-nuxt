<script setup lang="ts">
import type { ScreenerTemplateSummary } from '#shared/types/hub'

// 選股策略（2026-11-26，使用者「有沒有畫面是可以集中看到所有選股策略介紹的？」；版面是方案 D：一組一列，出處收在名稱底下）。
// 2026-12-22 只留五組（投顧法檢查，使用者經管理站台）：一張卡片五列，每一列寫指標與範圍，「套用」打開普通股篩選（數字當時拿掉過，2026-12-28 使用者
// 要帶回來）；不寫符合幾檔，也不分類（一類只剩一組）。條件說明頁 /screener/common/{代稱} 的舊網址 301 到 #代稱，那一組自己展開。
// 入口只有「新增篩選」彈窗與網站導覽（使用者：「這樣使用流程我認為比較合理」）：篩選側欄、首頁都不連過來，側欄亮在普通股篩選
const { data: templates, error, refresh } = await useFetch<ScreenerTemplateSummary[]>('/api/hub/screener-templates', { key: 'hub-screener-templates', default: () => [] })
watchLoadFailure('hub-screener-templates', () => error.value, refresh)
const { data: catalog } = await useFilterSchema()

const items = computed(() => templates.value.filter(item => item.status === 'AVAILABLE').map((item) => {
  // 市場別這類勾選的條件不列：每一組都只看上市櫃公司，寫在頁首
  const metrics = item.filters.filter(filter => !filter.values?.length).flatMap((filter) => {
    const located = locateFieldInSchema(catalog.value?.categories ?? [], filter.field)
    if (!located) return []
    const name = metricDisplayName(located.metric)
    // 名稱以「）」結尾的已經有空，不再空一格
    const label = located.metric.fields.length > 1 ? formatFieldLabel(name, located.field) : name
    return [{ name, label: `${label}${label.endsWith('）') ? '' : ' '}${strategyRange(filter, located.field.unit ?? '')}`.trim() }]
  })
  return {
    ...item,
    metrics: metrics.map(metric => metric.label).join('・'),
    // 教這個名詞的那一課；沒有哪一課教的不連
    links: metrics.flatMap(metric => (learnStepForTerm(metric.name) ? [{ to: learnStepForTerm(metric.name)!, label: metric.name }] : [])),
    intro: strategyIntro(item.description)
  }
}))
const lead = computed(() => (items.value.length ? `${items.value.length} 組條件，只看上市櫃公司。點「套用」到普通股篩選，直接列出符合的公司，數字都可以再改。` : null))

// 舊的條件說明頁轉過來帶 #代稱：那一組展開。伺服器畫的是收起來的，掛上之後才打開；打開只往下長，不推動上面
const openSlug = ref<string | null>(null)
const syncHash = () => {
  openSlug.value = location.hash.slice(1) || null
}
onMounted(() => {
  syncHash()
  window.addEventListener('hashchange', syncHash)
})
onBeforeUnmount(() => window.removeEventListener('hashchange', syncHash))

const { breadcrumbs } = useHubPageSeo({
  title: '選股策略：每一組的指標與範圍',
  description: () => clampDescription(`${items.value.map(item => item.name).join('、')}：每一組寫指標與範圍，套用之後列出符合的上市櫃公司，數字都可以自己改。`),
  path: STRATEGIES_PATH,
  breadcrumbs: [
    { label: '首頁', to: '/' },
    { label: '普通股篩選', to: SCREENER_PATHS.common },
    { label: '選股策略', to: STRATEGIES_PATH }
  ]
})

const GUIDE = [
  '套用之後，每個條件的數字都可以改，也可以加上或移除條件。',
  '帶入的數字只是先填好，不是好壞的標準。',
  '參考研究或著作的寫明出處，點名稱展開。條件只是把公開的財報與股價數字做區間過濾，不含任何評等；指標的定義與資料來源在各指標的頁面。',
  '登入後能把條件存成自己的篩選。'
]
</script>

<template>
  <div class="app-page strategies-page">
    <h1 class="app-page__title">選股策略</h1>
    <StockBreadcrumb :items="breadcrumbs" />
    <ScreenerNav :active-to="SCREENER_PATHS.common" current-label="選股策略" />
    <p v-if="lead" class="hub-answer">{{ lead }}</p>
    <div v-if="items.length" class="app-card strategies-page__card">
      <div v-for="item in items" :id="item.slug" :key="item.id" class="strategies-row">
        <details class="app-disclosure app-disclosure--wrap strategies-row__more" :open="openSlug === item.slug">
          <summary>
            <h2 class="strategies-row__name">{{ item.name }}</h2>
            <span v-if="item.metrics" class="strategies-row__conditions">{{ item.metrics }}</span>
          </summary>
          <p v-if="item.intro" class="strategies-row__text">{{ item.intro }}</p>
          <p v-if="item.links.length" class="strategies-row__text">
            指標的定義：<template v-for="(link, index) in item.links" :key="link.to"><template v-if="index">、</template><NuxtLink :to="link.to">{{ link.label }}</NuxtLink></template>
          </p>
        </details>
        <a :href="commonScreenerPath({ template: item.slug })" class="strategies-row__apply">套用<span class="visually-hidden">（{{ item.name }}）</span><span aria-hidden="true">&nbsp;›</span></a>
      </div>
    </div>

    <StockMetricGuide id-prefix="strategies" topic="選股策略" definition-question="選股策略怎麼看？" :definition="GUIDE" />
    <p class="hub-disclaimer">本頁面提供之客觀排行與指標統計僅供研究參考，非屬投顧法之推薦買賣建議，使用者應獨立審慎評估風險。</p>
  </div>
</template>

<style scoped>
/* 一組一列：名稱與條件在左、「套用」在右；窄的時候（手機的基本樣子）「套用」在下面一行。寬 600px 起排成一列 */
.strategies-page__card {
  container-type: inline-size;
}

.strategies-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas: 'more more' '. apply';
  column-gap: 16px;
  padding: 2px 16px;
  border-top: 1px solid var(--app-divider);
  scroll-margin-top: calc(var(--app-header-height) + var(--app-banner-height) + 16px);
}

.strategies-row:first-child {
  border-top: 0;
}

.strategies-row__more {
  grid-area: more;
  min-width: 0;
}

/* 名稱一行、條件另起一行，都從左邊 23px 起：箭頭在留白裡（app-disclosure--wrap），展開的說明也縮 23px */
.strategies-row__more > summary {
  row-gap: 2px;
}

/* 折行的名稱兩行差不多長：320 寬的「高殖利率＋財務體質＋低淨值／比」第二行只剩一個字 */
.strategies-row__name {
  margin: 0;
  font-size: 1.0625rem;
  line-height: 1.5;
  font-weight: 600;
  text-wrap: balance;
}

.strategies-row__conditions {
  flex-basis: 100%;
  font-weight: 400;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.strategies-row__text {
  margin: 0 0 12px;
  padding-left: 23px;
  line-height: 1.7;
  color: var(--el-text-color-regular);
}

.strategies-row__apply {
  grid-area: apply;
  align-self: baseline;
  justify-self: end;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 600;
  white-space: nowrap;
  color: var(--el-color-primary);
  text-decoration: none;
}

.strategies-row__apply:hover,
.strategies-row__apply:focus-visible {
  text-decoration: underline;
}

@container (min-width: 600px) {
  /* 名稱與「套用」對齊同一條基線 */
  .strategies-row {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas: 'more apply';
    align-items: baseline;
    padding: 0 20px;
  }
}
</style>
