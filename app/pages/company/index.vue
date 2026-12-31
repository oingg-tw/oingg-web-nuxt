<script setup lang="ts">
// 公司官網（https://oingg.com）：安盈系列五個網站的入口。圖上的數字是 company/make.mjs 做的
definePageMeta({ layout: 'company' })
useHubPageSeo({
  title: '安盈系列',
  description:
    '蔓馥金融科技做的安盈系列，五個網站各查一件事：安盈選股看公司財報與股利，安盈總經看物價與利率，安盈選貸算貸款利息，安盈選家與安盈收租比各區的房價和租金。',
  path: '/company',
  breadcrumbs: []
})
useHead({ titleTemplate: null, title: '蔓馥金融科技｜安盈系列' })
</script>

<template>
  <CompanyHomePage />
</template>
