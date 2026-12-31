<script setup lang="ts">
// 安盈轉租的首頁（使用者 2026-12-31 看過圖說「完美」）
definePageMeta({ layout: 'estate' })
useHubPageSeo({
  title: '租下來再分租，會不會賺？',
  description:
    '簽約以前先算：付給房東多少、分租收多少，裝修幾個月回本，空幾個月就會賠。還在找地方的，各鄉鎮市區收的是付的幾倍都在地圖上。',
  path: '/lease',
  breadcrumbs: []
})
const { data, error } = await useFetch('/api/estate/doors', { key: 'lease-doors', query: { site: 'lease' } })
if (error.value) throw createError(error.value)
</script>

<template>
  <EstateStartPage v-if="data" site="lease" :h1="['租下來再分租，', '會不會賺？']" lead="簽約以前，先算多久回本" v-bind="data" />
</template>
