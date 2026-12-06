<script setup lang="ts">
// 舊版新手專區的網址（2026-12-06 淘汰，使用者：「我認為舊版本的新手專區可以全部刪掉了。即使要保留，也要確保新流程的圖文教學風格，按部就班」）：
// 六組的組頁、主題與每個指標的教學頁、指標辭典（/learn/glossary）。301 到教同一件事的那一堂、那一步，沒有的回新手專區（retiredLearnTarget）
await navigateTo(retiredLearnTarget(String(useRoute().params.slug)), { redirectCode: 301, replace: true })
</script>

<template>
  <div />
</template>
