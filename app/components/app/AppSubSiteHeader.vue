<script setup lang="ts">
// 子網站（shared/utils/sub-sites.ts）的頁首，手機與桌機同一條（2026-12-26，設計待選 #macro-site）：不用登入、沒有搜尋，頁面都在側欄與「目錄」裡
const barRef = ref<HTMLElement>()
useHeaderHeightMeasure(barRef)
</script>

<template>
  <header ref="barRef" class="app-sub-site-header app-frosted">
    <AppLogo always-show-name home-accesskey />
    <nav class="app-sub-site-header__links" aria-label="網站連結">
      <NuxtLink to="/" class="app-bar-item">安盈選股</NuxtLink>
      <NuxtLink to="/appearance" class="app-bar-item">外觀設定</NuxtLink>
    </nav>
  </header>
</template>

<style scoped>
.app-sub-site-header {
  position: fixed;
  inset: 0 0 auto;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  box-sizing: border-box;
  min-height: 60px;
  padding: calc(8px + env(safe-area-inset-top, 0px)) calc(8px + env(safe-area-inset-right, 0px)) 8px calc(16px + env(safe-area-inset-left, 0px));
  box-shadow: 0 2px 8px rgb(0 0 0 / 40%);
  container-type: inline-size;
}

/* 兩個連結的左右內距：字級 100% 時 logo＋兩個連結＋間距要 288px（18rem），放不下（320 寬的手機把字放大）就收成 4px，按鈕還是 44px 高 */
.app-sub-site-header__links {
  display: flex;

  .app-bar-item {
    padding-inline: 4px;

    @container (min-width: 18rem) {
      padding-inline: 12px;
    }
  }
}
</style>
