<!-- 每一頁上面那一條：站名、這一站的其他頁、另一站、深淺色。<span> 裡的字手機不顯示；插槽放地圖頁那一句資料期間 -->
<script setup lang="ts">
import type { Site } from '~/utils/estate/types.ts'
import { SITES } from '~/utils/estate/ways.ts'

const { site, from } = defineProps<{ site: Site; from?: string }>() // from：在看哪一種旅客，帶到觀光客那一頁
const path = useRoute().path
const to = site === 'home' ? 'rent' : 'home'
const other = SITES[to]
const there = useRouter().resolve(`/${to}`).href // 另一站整頁過去：兩站的地圖是同一個 key，在這裡換頁會留著舊的
</script>

<template>
  <header class="bar gut">
    <NuxtLink :to="`/${site}`">{{ SITES[site].name }}</NuxtLink>
    <nav aria-label="主選單">
      <template v-if="site === 'rent' && path !== '/rent'">
        <NuxtLink to="/rent/rules"><span>日租、月租的</span>規定</NuxtLink>
        <NuxtLink :to="{ path: '/rent/attractions', query: from ? { from } : {} }">觀光客<span>去的景點</span></NuxtLink>
      </template>
      <a :href="there">
        <span v-if="site === 'rent'">{{ other.ask }}</span>
        <template v-else>{{ other.ask }}</template>{{ other.name }}</a>
    </nav>
    <slot />
    <EstateLookButton />
  </header>
</template>
