<script setup lang="ts">
// 2026-10-07 手機改用全站共用的底部固定條（AppBottomNav），原本是頁首一段直式清單
const route = useRoute()
// /industries 畫的是殖利率分析（產業索引先隱藏，2026-11-09）：側邊欄與手機底部條也標它
const DIVIDEND_LABEL = '殖利率分析'
const onIndex = computed(() => route.path === '/industries')
const items = computed(() => (onIndex.value ? INDUSTRY_ZONE_ITEMS.map(item => (item.label === DIVIDEND_LABEL ? { ...item, current: true } : item)) : INDUSTRY_ZONE_ITEMS))
const current = computed(() => (onIndex.value ? DIVIDEND_LABEL : activeLabelFor(INDUSTRY_ZONE_ITEMS, '', route.path)))
// 手機底部條的前一頁、後一頁照清單的順序
const steps = computed(() => {
  const pages = INDUSTRY_ZONE_ITEMS.map(item => ({ label: item.label, to: item.to!('') }))
  return pageNeighbours(pages, pages.findIndex(page => (onIndex.value ? page.label === DIVIDEND_LABEL : page.to === route.path)))
})

// 產業特區的導覽。**版面與樣式全部來自 StockPageNavList**（2026-10-01「請使用共用元件。不可重造
// 車輪。」）——先前這裡自己刻了一份 el-menu 之外的膠囊列，跟個股頁面的側邊欄長得不一樣。
//
// 兩份都在 SSR HTML 裡、由 CSS 決定哪一份可見，跟 StockPageNav 同一個「複製而不是搬移」的安排
// （Teleport 在 Vue SSR 下不會把內容渲染進站內的具名目標，量過）。
//
// 不列 34 個類股：使用者的判斷是「這麼個塞法 UIUX 很難用」。類股入口在頁面裡（首頁的類股、各頁表格的每一列），
// 那裡還帶著數字，比一份純名稱清單能判斷的多（產業索引的表格 2026-11-09 隨那一頁先隱藏）。
</script>

<template>
  <AppBottomNav title="產業特區" :current="current" :steps="steps">
    <StockPageNavList :items="items" label="產業特區" />
  </AppBottomNav>

  <AppNavRail>
    <StockPageNavList :items="items" label="產業特區" />
  </AppNavRail>
</template>
