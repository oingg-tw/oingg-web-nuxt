<script setup lang="ts">
import type { NavNode } from '~/components/shared/SharedNavList.vue'

// 一個區塊的導覽（2026-10-05 從 MacroNav.vue 一般化出來，持股管理是第二個使用者）：同一份清單在 DOM
// 裡有兩份，窄螢幕是換行的膠囊列、寬螢幕是釘選的側欄，純 CSS 決定顯示哪一份。下面是當初在
// MacroNav.vue 寫下的設計理由，原封搬過來——它們講的是這個元件的形狀，不是總經的內容。
//
// 總經特區's own nav. TWO real copies, always both in the SSR HTML, pure CSS decides which is
// visible — the same "duplicate, don't relocate" arrangement StockPageNav.vue settled on (see its
// own top comment for why a Teleport is not an option: Vue's SSR genuinely does not render
// Teleport content into an in-app named target, measured).
//
// The desktop copy became a pinned rail 2026-09-22（「macro-nav 能做成sidebar嗎」）, replacing a
// single wrapping pill row that was all this component used to be. The original reasoning for that
// row — recorded here at the time — was that this zone is flat（seven siblings, no groups, no
// depth）and so had no need for the stock pages' rail. That argument was about the DEPTH of the
// list and it still holds; what it missed is the LAYOUT: layouts/default.vue reserves
// --app-sidebar-width on every page at ≥1280px unconditionally, whether or not anything occupies
// it（see its own comment）, so these seven pages were rendering a 240px empty gutter and then
// spending content-column width on a pill row. The rail costs nothing that was not already
// reserved, and a visitor comparing indicators can switch between them without scrolling back up.
//
// The narrow copy stays a wrapping pill row rather than becoming a vertical list（which is what
// StockPageNavList does at that width）: seven short labels wrap into two or three compact rows,
// where a vertical list would push the page's own first heading most of a screen down. That
// difference is exactly why the two-copy split lives in each nav component rather than in
// AppNavRail.vue — the rail owns its chrome, the caller owns what its narrow layout should be.
//
// Real <a href> on every destination: Element Plus's el-menu in router mode emits no anchors at all
// (the reason the header's AppNavMenu stopped using it, 2026-10-21), and scripts/check-click-depth.mjs
// walks these hrefs to prove every sitemap URL is reachable. A plain list, like StockPageNavList.
//
// aria-current="page" comes from vue-router's own exact-active match and is styled with weight +
// underline + background, never colour alone.
//
// 列、組標題、分隔線的樣子不在這裡：main.css 的 .rail-*（2026-10-20，使用者：「我們全站的sidbear樣式請統一管理」），
// StockPageNavList 與 SharedScopeSwitch 用同一套。
//
// No `current` prop: the pages passed one from the day this component was written and nothing ever
// read it — the active state has always come from the router. Dropped 2026-09-22 along with the
// three call sites that were feeding it.
const props = defineProps<{
  // 地標名稱，例如「總經特區」；釘選那份會接上「導覽（釘選）」
  label: string
  // divided：這一項上面加一條分隔線（2026-10-19 使用者：「帳戶管理上面希望有條分隔線」——設定類的頁面跟上面的內容頁分開）
  // heading：從這一項開始是新的一組，上面加組標題與分隔線（2026-10-19 持股：「把現在持有的與期間持有的分開看」）
  items: { label: string; to: string; divided?: boolean; heading?: string }[]
  // 不在清單上的頁面（例如新手專區的指標頁）要標成哪一項底下：那一項加 aria-current="true"（2026-10-12）
  activeTo?: string
  // 那種頁自己的名字（選股策略）：手機底部條與清單最上面寫它，不寫它掛的那一項
  currentLabel?: string
  // 手機底部條頁名後面再接的狀態（2026-10-19，持股的帳戶：「持股總覽・元大」）。手機看不到側欄，這是唯一看得到的地方
  currentDetail?: string | null
  // 手機清單打開時的標題，預設同 label（特別股、REIT 寫「國泰特的頁面」，同個股頁）
  title?: string
}>()

// 2026-10-07 手機改用全站共用的底部固定條（AppBottomNav），原本是頁首一排會被捲走的按鈕
const route = useRoute()
// 組標題開始新的一組，那一組的清單在它底下；第一個組標題之前的項目直接放在外層清單。不在清單上的頁面標它掛的那一項（activeTo）
const nodes = computed(() => props.items.reduce<NavNode[]>((all, { heading, label, to, divided }) => {
  if (heading) all.push({ label: heading, items: [] })
  const siblings = all.at(-1)?.items ?? all
  siblings.push({ label, to, divided, current: to === props.activeTo && to !== route.path })
  return all
}, []))
const exactIndex = computed(() => props.items.findIndex(item => item.to === route.path))
const parentIndex = computed(() => (exactIndex.value < 0 && props.activeTo ? props.items.findIndex(item => item.to === props.activeTo) : -1))
const current = computed(() => {
  const page = props.items[exactIndex.value]?.label ?? (parentIndex.value >= 0 ? props.currentLabel ?? props.items[parentIndex.value]!.label : null)
  return page && props.currentDetail ? `${page}・${props.currentDetail}` : page
})
// 手機底部條的前一頁、後一頁照清單的順序；掛在某一項底下的頁當作排在那一項後面，前一頁就回到那一項
const steps = computed(() => {
  const pages = props.items.map(({ label, to }) => ({ label, to }))
  if (parentIndex.value < 0) return pageNeighbours(pages, exactIndex.value)
  return { prev: pages[parentIndex.value]!, next: pages[parentIndex.value + 1] ?? null }
})
</script>

<template>
  <AppBottomNav :title="title ?? label" :current="current" :steps="steps">
    <nav :aria-label="label"><SharedNavList :nodes="nodes" /></nav>
    <!-- 清單之後的區塊（持股的帳戶切換）：放在頁面連結下面，晚一步出現時不會把連結往下推 -->
    <slot name="after" />
  </AppBottomNav>

  <AppNavRail>
    <nav :aria-label="label"><SharedNavList :nodes="nodes" /></nav>
    <slot name="after" />
  </AppNavRail>
</template>
