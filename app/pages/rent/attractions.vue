<script setup lang="ts">
definePageMeta({ layout: 'estate' })
const { data, error } = await useFetch('/api/estate/visits', { key: 'estate-visits' })
if (error.value) throw createError(error.value)
useHubPageSeo({
  title: '觀光客都去哪裡？',
  description: () =>
    data.value
      ? `2025 年 ${data.value.n.toLocaleString('en-US')} 位受訪的來台旅客去過哪些縣市、最喜歡哪些景點，可以換成日本、韓國、有住民宿的等 ${data.value.kinds.length - 1} 種旅客看；台灣人國內旅遊常去的 ${data.value.trips.length} 個地方，可以選縣市。`
      : '',
  path: '/rent/attractions',
  breadcrumbs: [
    { label: '首頁', to: '/rent' },
    { label: '觀光客去的景點', to: '/rent/attractions' }
  ]
})
</script>

<template>
  <EstateAttractionsPage v-if="data" :data="data" />
</template>
