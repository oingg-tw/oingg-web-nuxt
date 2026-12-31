<!-- 安盈選家、安盈收租、安盈轉租、公司官網的找不到這一頁：app/error.vue 也用這一支 -->
<script setup lang="ts">
import type { Site } from '~/utils/estate/types'
import App from './app.vue'

const site = useCurrentSite()
useSeoMeta({ title: '找不到這一頁', robots: 'noindex, nofollow' })
</script>

<template>
  <App>
    <NuxtLayout :name="site.prefix === '/company' ? 'company' : 'estate'">
      <CompanyLostPage v-if="site.prefix === '/company'" />
      <EstateLostPage v-else :site="site.prefix.slice(1) as Site" />
    </NuxtLayout>
  </App>
</template>
