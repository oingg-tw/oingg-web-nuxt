<script setup lang="ts">
// 股東回饋組成（2026-10-14 拆出的組成頁）2026-12-08 併回股東總回饋率（使用者：「股東回饋組成 與 股東總回饋率 似乎功能有重疊了？」選「併成一頁」，
// 營業費用「一起併」）：那一頁的圖就是疊起來的長條、歷年表有成分欄（METRIC_PAGES 的 partsOnPage）。舊網址 301 過去
await navigateTo(`/stock/${String(useRoute().params.code)}/shareholder-yield`, { redirectCode: 301, replace: true })
</script>

<template>
  <div />
</template>
