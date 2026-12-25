<!-- 首頁、部落格（definePageMeta({ layout: 'landing' })）與錯誤頁（error.vue）：跟其他頁同一個外框（AppShell），沒有側欄與系統狀態列，
     內容是置中的一欄 1080px，頁尾滿版 -->
<template>
  <AppShell>
    <main id="main-content" class="landing-content" tabindex="-1">
      <AppNoticeBanner />
      <slot />
    </main>
    <SharedFooter />
  </AppShell>
</template>

<style scoped>
/* 頁首是 position: fixed，不佔版面，內容自己讓開它的高度（--app-header-height 由看得到的那個頁首量，useHeaderHeightMeasure） */
.landing-content {
  max-width: 1080px;
  margin: 0 auto;
  padding: calc(var(--app-header-height) + 32px) 16px 32px;
}

/* 首頁最上面是滿版的深色條，緊貼頁首；有全站公告（AppNoticeBanner）時照舊讓出空間 */
.landing-content:has(> .landing-page:first-child) {
  padding-top: var(--app-header-height);
}
</style>
