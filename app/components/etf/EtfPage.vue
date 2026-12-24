<script setup lang="ts">
import { Odometer } from '@element-plus/icons-vue'
import type { Etf } from '~/composables/etf/useEtf'
import type { EtfFacetKey } from '~/utils/etf-pages'
import type { StockNavNode } from '~/utils/stock-page-nav'
// ETF 個別頁每一個面向的骨架（2026-10-18，「類似現在股票那邊的架構」）：StockPageShell、面向側欄、麵包屑、SEO、頁尾。規則只寫在這裡一次
//（CLAUDE.md：慣例由一個負責元件擁有），頁面只放自己的問答段落。同 PreferredStockPage
const props = defineProps<{
  etfData: Etf
  facet: EtfFacetKey
  // meta description；資料還沒有時用預設句
  description: string | null
}>()

const { code, etf, stock, shortName, pending, error, notFound } = props.etfData
const topic = ETF_FACETS.find(facet => facet.key === props.facet)!.label
const path = computed(() => etfFacetPath(code.value, props.facet))

const breadcrumbs = computed(() => [
  { label: '首頁', to: '/' },
  { label: 'ETF 篩選', to: SCREENER_PATHS.etf },
  { label: `${shortName.value} ${code.value}`, to: etfPath(code.value) },
  ...(props.facet === 'overview' ? [] : [{ label: topic, to: path.value }])
])

useHubPageSeo({
  title: () => (etf.value ? `${shortName.value} ${code.value} ETF ${topic}` : '找不到這檔 ETF'),
  description: () => props.description ?? `${code.value} ETF 的${topic}。`,
  path: () => path.value,
  breadcrumbs,
  noindex: () => !etf.value
})

// 側欄跟個股頁同一個元件（StockPageNavList，2026-10-18「抽出共用元件重複使用」）：指標速覽固定在最上面，九個面向可以拖曳排序，順序存在
// 這個瀏覽器（useEtfFacetOrder，速覽首頁的卡片也照這個順序）。兩份副本（手機底部、桌機側欄）同個股頁的理由
const { facets, move } = useEtfFacetOrder()
// 圖示同個股頁的指標速覽（2026-10-21，「樣式全站沒有統一嗎」）：同一個用途的列長一樣
const overviewNodes: StockNavNode[] = [{ label: '指標速覽', icon: Odometer, to: () => etfPath(code.value) }]
const facetNodes = computed<StockNavNode[]>(() => facets.value.map(facet => ({ label: facet.label, to: () => etfFacetPath(code.value, facet.key) })))
const navLabel = computed(() => `${shortName.value} ${code.value}`)
// 手機底部條的前一頁、後一頁照側欄的順序：指標速覽，再來是面向（這個瀏覽器排過的順序）
const route = useRoute()
const steps = computed(() => {
  const pages = [...overviewNodes, ...facetNodes.value].map(node => ({ label: node.label, to: node.to!(code.value) }))
  return pageNeighbours(pages, pages.findIndex(page => page.to === route.path))
})

// 月份寫在各自的來源後面（2026-12-14）：集保戶數是集保結算所自己的月份，可能比基金月報早一個月；原本基金月報的月份寫在整串來源最後，
// 緊接在「每月集保戶數」後面，讀起來像集保戶數也出自基金月報
const monthOf = (month: string | null) => (month ? `（${month.slice(0, 4)} 年 ${Number(month.slice(5))} 月）` : '')
const footer = computed(() => ({
  // 集保的基金資訊觀測站（2026-11-21）：基本資料那一頁與速覽卡片的經理人、保管機構、收益分配、風險等級
  // 公開資訊觀測站（2026-11-25）：2019 年以前的配息（ETF 收益分配公告，2005 年 5 月起）
  sources: ['證交所、櫃買中心（股價、成交量）', ...(etf.value?.yearMonth ? [`投信投顧公會基金月報${monthOf(etf.value.yearMonth)}`] : []), '投信公告的配息與配息組成', '集保基金資訊觀測站（經理人、保管機構、風險等級）', '公開資訊觀測站（2019 年以前的配息）', `臺灣集中保管結算所：每月集保戶數${monthOf(etfFieldMonth('custodyAccountCount', etf.value))}、集保戶股權分散表`],
  links: [{ to: SCREENER_PATHS.etf, label: 'ETF 篩選' }]
}))
</script>

<template>
  <StockPageShell
    class="app-page etf-page"
    :code="code"
    :stock="stock"
    :pending="pending || (!!error && !notFound)"
    :short-name="shortName"
    :topic="topic"
    subject=" ETF"
    :breadcrumbs="breadcrumbs"
    :footer="footer"
  >
    <template #nav>
      <AppBottomNav :title="`${shortName}的頁面`" :current="topic" :steps="steps">
        <StockPageNavList :items="overviewNodes" :sortable-items="facetNodes" :label="navLabel" @reorder="move" />
      </AppBottomNav>
      <AppNavRail>
        <StockPageNavList :items="overviewNodes" :sortable-items="facetNodes" :label="navLabel" @reorder="move" />
      </AppNavRail>
    </template>
    <slot />
  </StockPageShell>
</template>
