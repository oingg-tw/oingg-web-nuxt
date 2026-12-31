<script setup lang="ts">
import type { Site } from '~/utils/estate/types.ts'

defineProps<{ site: Site }>()
</script>

<template>
  <EstatePaperPage :site="site" look="lost gut">
    <h1>找不到這一頁</h1>
    <p>網址可能打錯了，或是這一頁已經改名。</p>
    <p><NuxtLink :to="`/${site}`">回到首頁</NuxtLink></p>
  </EstatePaperPage>
</template>
