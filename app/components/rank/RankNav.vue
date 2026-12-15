<script setup lang="ts">
import type { NavNode } from '~/components/shared/SharedNavList.vue'

// 排行的側欄（2026-11-25，使用者在方案頁選 C：https://claude.ai/artifact/9JJaUodgKjP5kQhFG8G94L ，原因是「從menu點進來看不太出來使用流程」）：
// 側欄就是總覽的目錄。排行總覽在最上面，下面是普通股與 ETF 的分類，跟總覽的卡片同名同順序（RANK_CATEGORIES）；點分類在原地展開它的
// 排行，排行頁打開時那一類自己展開、目前那一個標起來。取代 10-21 的「類別」切換與 11-23 的熱門清單：普通股與 ETF 用組標題分開，
// 每一種排行都在兩下之內。手機的「目錄」面板是同一份，兩份 DOM 的理由在 SharedSectionNav.vue
const route = useRoute()
const GROUPS = [{ name: '普通股', etf: false }, { name: 'ETF', etf: true }].map(group => ({
  name: group.name,
  categories: RANK_CATEGORIES
    .map(category => ({ ...category, pages: RANK_PAGES.filter(page => page.category === category.key && (page.universe === 'etf') === group.etf) }))
    .filter(category => category.pages.length)
}))
const currentPage = computed(() => RANK_PAGES.find(page => rankPath(page.slug) === route.path) ?? null)
const nodes = computed<NavNode[]>(() => [
  { label: '排行總覽', to: '/rank' },
  ...GROUPS.map(group => ({
    label: group.name,
    items: group.categories.map(category => ({
      label: category.title,
      count: category.pages.length,
      collapsible: true,
      current: currentPage.value?.category === category.key,
      items: category.pages.map(page => ({ label: page.short ?? page.label, to: rankPath(page.slug) }))
    }))
  }))
])
const categoryTitle = (key: string) => RANK_CATEGORIES.find(category => category.key === key)?.title ?? ''
// 手機底部條的頁名「獲利・五年平均 ROE」
const current = computed(() => (currentPage.value ? `${categoryTitle(currentPage.value.category)}・${currentPage.value.short ?? currentPage.value.label}` : '排行總覽'))
// 前一頁、後一頁照目錄的順序：排行總覽，再來是普通股、ETF 每一類的排行，跨類接著走
const PAGES = [{ label: '排行總覽', to: '/rank' }, ...GROUPS.flatMap(group => group.categories.flatMap(category => category.pages.map(page => ({ label: page.short ?? page.label, to: rankPath(page.slug) }))))]
const steps = computed(() => pageNeighbours(PAGES, PAGES.findIndex(page => page.to === route.path)))
</script>

<template>
  <AppBottomNav title="排行" :current="current" :steps="steps">
    <nav aria-label="排行"><SharedNavList :nodes="nodes" /></nav>
  </AppBottomNav>

  <AppNavRail>
    <nav aria-label="排行"><SharedNavList :nodes="nodes" /></nav>
  </AppNavRail>
</template>
