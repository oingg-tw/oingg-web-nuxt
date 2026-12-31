<!-- 安盈選家、安盈收租、安盈轉租：樣式自己一套（estate.css），不用安盈選股的外框。每一頁自己放頁首、頁尾（EstatePaperPage），地圖那一頁沒有頁尾 -->
<script setup lang="ts">
useHead({
  // 主色固定是金色：地圖的四階是照它調的
  htmlAttrs: { 'data-site': 'estate', 'data-theme-color': 'GOLD' },
  // 深淺色照裝置，右上角可以換：要比畫面早跑，放在 <head>、不等 Vue
  script: [{ src: '/look.js', tagPosition: 'head', tagPriority: 'high' }]
})
</script>

<template>
  <slot />
</template>

<style src="~/assets/css/estate.css"></style>
