<!-- 一個社區（門牌）附近有什麼：走路 30 分鐘內的景點和設施、15 分鐘內的嫌惡設施 -->
<script setup lang="ts">
import { LAYERS, conds, groupOf, mins, pct } from '~/utils/estate/homes.ts'
import { guestName, ui } from '~/utils/estate/store.ts'
import type { Home } from '~/utils/estate/types.ts'

const { g } = defineProps<{ g: Home }>()
const far = (k: string) => conds()[k]?.get(g) ?? g.near[k]![0]
const list = (group: string, most: number) => Object.keys(LAYERS).filter((k) => k !== 'seen' && groupOf(k) === group && g.near[k] && far(k) <= most)
const good = computed(() => {
  void ui.tick
  return list('near', 30)
})
const bad = computed(() => {
  void ui.tick
  return list('far', 15).sort((a, b) => g.near[a]![0] - g.near[b]![0])
})
const spots = computed(() => {
  void ui.tick
  return [...(g.spots ?? [])].sort((a, b) => pct(b[0]) - pct(a[0])).slice(0, 5)
})
</script>

<template>
  <template v-if="spots.length">
    <h3 class="cap">外國客去過的景點（走路 30 分鐘內）</h3>
    <ul class="nearby">
      <li v-for="[o, m] in spots" :key="o.n">
        <i :style="{ background: LAYERS.seen![2] }">景</i><span>{{ o.n }}</span>
        <small>{{ m ? `${!o.g ? '走到中心點' : o.to ? `走到${o.to}` : '走路'} ${m} 分鐘` : '在裡面' }}</small>
        <b>{{ pct(o) }}%</b>
      </li>
    </ul>
    <p class="small">% 是受訪的{{ guestName() }}旅客裡去過的比例，2025 年。</p>
  </template>
  <template
    v-for="{ title, l } in [
      { title: '附近（走路時間）', l: good },
      { title: '嫌惡設施（走路 15 分鐘內）', l: bad }
    ]"
    :key="title"
  >
    <h3 v-if="l.length || l === bad" class="cap">{{ title }}</h3>
    <ul v-if="l.length" class="nearby">
      <li v-for="k in l" :key="k">
        <i :style="{ background: LAYERS[k]![2] }">{{ LAYERS[k]![1] }}</i>
        <span>{{ g.near[k]![1] || LAYERS[k]![0] }}</span>
        <b>{{ mins(far(k)) }}</b>
      </li>
    </ul>
  </template>
  <p class="small">{{ bad.length ? '' : '圖上查不到。' }}沒列出來的不代表沒有。</p>
</template>
