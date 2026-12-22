<script setup lang="ts">
// 政府開放資料的出處一行，照授權條款附件要的三項寫：提供機關（年份）資料集名稱、依本條款提供、條款連結（2026-12-22，政府資料後台校閱三份法律文件時
// 指出總經特區只寫了機關與俗稱；條款第三條：沒有標示視為自始未取得授權）。資料集名稱照 data.gov.tw 登記的，不用俗稱。個股頁寫在 StockPageFooter
defineProps<{ source: string }>()
</script>

<template>
  <p class="hub-answer hub-sources"><NuxtLink to="/data-sources" class="hub-inline-link">資料來源</NuxtLink>：{{ source }}，依<a href="https://data.gov.tw/license" target="_blank" rel="noopener noreferrer" class="hub-inline-link">政府資料開放授權條款第 1 版（另開新視窗）</a>提供的開放資料。<slot /></p>
</template>
