<script setup lang="ts">
// Personal page (2026-09-19): nothing here is content for a crawler — keep it out of the index, and
// out of the sitemap via nuxt.config's own sitemap.exclude.
useSeoMeta({ title: '股東月曆', robots: 'noindex, nofollow' })

// 登入後的首頁：只有配息月曆（2026-09-10「應該以配息月曆為核心才對」）。原本是儀表板卡片格，2026-09-16 依
// 「總覽 除了配息月曆以外的卡片都先拿掉」關閉、2026-10-08 連程式碼一起刪（git 找得回來）；同日由 dashboard.vue
// 改名 calendar.vue。
</script>

<template>
  <div class="calendar-page">
    <div class="calendar-page__header">
      <h1 class="app-page__title app-page__title--app calendar-page__title">股東月曆</h1>
      <p class="calendar-page__subtitle">每一天有哪些股票除權息、哪天發放</p>
    </div>
    <CalendarNav />

    <!-- ClientOnly：月曆用 new Date() 決定起始月份，SSR 與瀏覽器的時間不同會造成 hydration 不一致 -->
    <ClientOnly>
      <DashboardDividendCalendarCard class="calendar-page__hero" />
    </ClientOnly>
    <!-- 月曆不分除息、除權、除權息以後（2026-12-03 方案 A），這三個詞只在這裡說一次：標題、彈窗還是寫「除權息」 -->
    <p class="calendar-page__note">除息是發現金，除權是配股，同一天兩個都有叫除權息。</p>

  </div>
</template>

<style scoped>
.calendar-page {
  width: 100%;
}

.calendar-page__header {
  margin: 0 0 32px;
}

.calendar-page__title {
  margin: 0 0 8px;
}

.calendar-page__subtitle {
  font-size: 1rem;
  color: var(--el-text-color-secondary);
  margin: 0;
}

.calendar-page__hero {
  margin-bottom: 24px;
}

.calendar-page__note {
  margin: 0;
  color: var(--el-text-color-secondary);
}
</style>
