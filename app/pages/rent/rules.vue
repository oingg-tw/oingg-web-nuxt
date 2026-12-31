<script setup lang="ts">
definePageMeta({ layout: 'estate' })
useHubPageSeo({
  title: '日租和月租怎麼分？有什麼規定？',
  description: '想當房東，日租要先登記民宿，月租是租給要長住的人。自己買的、跟房東租來的各要什麼，沒照規定會罰多少，每一條都附法條。',
  path: '/rent/rules',
  breadcrumbs: [
    { label: '首頁', to: '/rent' },
    { label: '規定', to: '/rent/rules' }
  ]
})
</script>

<template>
  <EstateRulesPage />
</template>
