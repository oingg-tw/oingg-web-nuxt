<script setup lang="ts">
// 安盈收租的首頁（使用者 2026-12-31 看過圖說「完美」）
definePageMeta({ layout: 'estate' })
useHubPageSeo({
  title: '手上的房子，怎麼租？',
  description:
    '自己租、交給包租業者，一年各拿到多少？先看附近租多少，再填你的數字。想買來收租的，全台各鄉鎮市區的房價、月租和民宿收入都在地圖上。',
  path: '/estate',
  breadcrumbs: []
})
const { data, error } = await useFetch('/api/estate/doors', { key: 'estate-doors', query: { site: 'estate' } })
if (error.value) throw createError(error.value)
</script>

<template>
  <EstateStartPage v-if="data" site="estate" :h1="['手上的房子，', '怎麼租？']" lead="自己租、交給業者，或再買一間" v-bind="data" />
</template>
