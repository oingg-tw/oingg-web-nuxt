<script setup lang="ts">
// 個股頁面導覽——/stock/:code 子頁之間的連結（清單本身在 StockPageNavList）。兩份真實的副本都在 SSR HTML 裡、純 CSS 決定哪一份可見
//（2026-09-21：Vue SSR 不會把 Teleport 內容渲染進應用內的具名目標，hydration 會報 node mismatch）。側欄 nav 放在 <main> 裡是刻意的：
// <nav> 本身就是地標，桌機 Tab 順序「頁首 → 摘要卡 → 這個 nav → 麵包屑 → 內容」。固定外殼 2026-09-22 搬到 AppNavRail。
// 手機版是底部吸附的 <details>（2026-09-23 使用者：「聽起來 UIUX 很棒」）：/stock/2330 在 375×812 實測內嵌清單佔第一屏 47%。原生
// <details> 不用 JS、鍵盤可用、不是對話框；不用 el-drawer 是因為它的內容打開前不在 SSR HTML 裡，而這些連結是站內連結圖
//（check-click-depth 讀 raw HTML）。2026-10-07 外殼搬到 AppBottomNav 全站共用，這裡只決定清單內容、目前在哪一頁與前後頁。
const props = defineProps<{
  code: string
  // 公司簡稱：手機清單打開時的標題「台積電的頁面」；還沒讀到就寫代號
  name?: string
  // 這一頁的名字：照型錄自動開的指標頁不在指標總覽裡，底部條照樣要寫出目前在哪一頁
  topic?: string
}>()

const route = useRoute()
// 手機底部條（2026-12-14 使用者選乙）：目前的頁名（沒釘的指標頁也寫得出來），前一頁、後一頁照指標總覽的順序，這家公司用不到的頁跳過，
// 同指標總覽不列的（數據中台判斷的 not-applicable 加上上市櫃別）。不適用的清單只在瀏覽器讀：伺服器輸出的 HTML 不等它（快取冷的時候要讀
// 好幾份財報），讀到之前照全部的順序走；同一檔換頁不再讀
const code = computed(() => props.code)
const { data: profile } = useCompanyProfile(code)
const { data: notApplicable } = useFetch<string[]>(() => `/api/stock/${props.code}/not-applicable`, {
  key: () => `stock-nav-not-applicable-${props.code}`,
  server: false,
  lazy: true,
  // 外殼掛兩份（側欄與手機底部條），同一個鍵：第二份沿用第一份還在讀的請求，不取消它重送（預設 cancel 會讓第一個請求在
  // Workers 上被取消，2026-12-19 查到 DEV 的 500 就是從這裡開始的，修在 patches/nitropack.patch）
  dedupe: 'defer',
  default: () => [],
  getCachedData: (key, nuxtApp) => nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]
})
const sequence = computed(() => stockPageSequence(props.code, route.path, new Set([...notApplicable.value, ...marketHiddenSlugs(profile.value?.market, profile.value?.departed)])))
const steps = computed(() => ({ prev: sequence.value.prev, next: sequence.value.next }))
const note = computed(() => (sequence.value.current?.section ? `指標總覽・${sequence.value.current.section}` : null))

// 自選指標可以拖曳排序（StockPageNavList 的 sortableItems），順序就是 pinnedSlugs，同步進帳號（useStockPinnedMetricsSync）。
// 那一段不寫小標題、只畫分隔線，同 ETF 與類股的面向（2026-11-30，使用者：「Sidebar自選指標的四個字現在似乎略顯多餘」）
const pinnedNodes = useStockPinnedMetricNodes(() => profile.value?.sectorCode)
const { pinnedSlugs } = useStockPinnedMetrics()
function reorderPinned(oldIndex: number, newIndex: number) {
  // 清單上看得到的才參與排序；存了但這裡沒列的 slug（已下架的、別的類股專用的，pinnedNodes 濾掉的）原樣留在後面
  const visible = pinnedNodes.value.map(navSlug)
  const [moved] = visible.splice(oldIndex, 1)
  visible.splice(newIndex, 0, moved!)
  pinnedSlugs.value = [...visible, ...pinnedSlugs.value.filter(slug => !visible.includes(slug))]
}
</script>

<template>
  <AppBottomNav :title="`${name || code}的頁面`" :current="sequence.current?.label ?? topic" :note="note" :steps="steps">
    <StockPageNavList :code="code" :sortable-items="pinnedNodes" @reorder="reorderPinned" />
  </AppBottomNav>

  <AppNavRail>
    <StockPageNavList :code="code" :sortable-items="pinnedNodes" @reorder="reorderPinned" />
  </AppNavRail>
</template>
