<script setup lang="ts">
// 篩選區的導覽（2026-10-15，使用者：「股票篩選功能我知道要怎麼設計了，Sidebar那邊就放普通股篩選 特別股篩選 ETF 篩選」）。
// 版面與兩份 DOM 的理由在 SharedSectionNav.vue（總經、持股管理、新手專區同一套）；清單在 app/utils/screener-zone.ts。
// activeTo：清單外的子頁（選股策略）標在哪一項底下；currentLabel：那一頁自己的名字，手機底部條寫它
defineProps<{ activeTo?: string, currentLabel?: string }>()
</script>

<template>
  <SharedSectionNav label="股票篩選" :items="SCREENER_NAV_ITEMS" :active-to="activeTo" :current-label="currentLabel" />
</template>
