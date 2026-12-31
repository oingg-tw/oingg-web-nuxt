<!-- 從地圖選到的地方去試算：安盈收租是自己租還是交給業者，安盈轉租是多久回本。t 是一個鄉鎮市區；g 是一個社區或門牌，附近就從那裡算 -->
<script setup lang="ts">
import type { Home, Town } from '~/utils/estate/types.ts'
import { leased, renting, state, sublet } from '~/utils/estate/ways.ts'

const { t, g } = defineProps<{ t?: Town; g?: Home }>()
const to = computed(() => {
  const lease = renting()
  const town = t ?? g!.of.town
  const k = g ? g.k : lease ? sublet(town) : leased(town)
  return {
    path: lease ? '/lease/payback' : '/estate/compare',
    query: { at: town.s[0], k, n: lease ? state.sub.n : 3, ...(lease && { as: state.sub.as }), ...(g && { x: g.x.toFixed(2), z: g.z.toFixed(2) }) }
  }
})
</script>

<template>
  <NuxtLink class="swap" :to="to">
    <span>
      <small>{{ g ? '用這附近的租金' : '用這一區的租金' }}</small>{{ renting() ? '簽下來，多久回本？' : '自己租，還是交給業者？' }}</span>
    <b>算一算 ›</b>
  </NuxtLink>
</template>
