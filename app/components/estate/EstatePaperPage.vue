<!-- 不是地圖的頁：上面一條、內文、頁尾（連到資料來源；notes 是頁尾要多寫的那一段） -->
<script setup lang="ts">
import type { Site } from '~/utils/estate/types.ts'

const { site, notes = [] } = defineProps<{ site: Site; look: string; notes?: string[] }>()
const SOURCE: [string, string][] = [[`${{ home: '/home', estate: '/estate/buy', lease: '/lease/rent' }[site]}#credits`, '資料來源']]
</script>

<template>
  <EstateSiteHeader :site="site" />
  <main :class="look"><slot /></main>
  <SharedSiteFooter :links="SOURCE" :notes="notes" />
</template>
