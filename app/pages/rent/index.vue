<script setup lang="ts">
// 安盈收租的首頁（使用者 2026-12-30：「首頁用深色第一屏那版」）
definePageMeta({ layout: 'estate' })
useHubPageSeo({
  title: '想當房東，選哪裡的房子？',
  description:
    '買來收租或當二房東，先看哪裡的租金占房價比較高、收的是付的幾倍。全台各鄉鎮市區的房價、月租和民宿收入都在地圖上，日租和月租的規定也整理好了。',
  path: '/rent',
  breadcrumbs: []
})
// 首頁以前就是地圖（2026-12-30 搬到 /rent/buy）：存過的 /?at=某一區、/?from=哪一種旅客 照樣打得開
useHead({ script: [{ src: '/moved.js', tagPosition: 'head', tagPriority: 'high' }] })
const { data, error } = await useFetch('/api/estate/doors', { key: 'estate-doors' })
if (error.value) throw createError(error.value)
</script>

<template>
  <EstateRentStart v-if="data" v-bind="data" />
</template>
