<!-- 國道塞車：選哪一個時段；看得到的那幾段也念給讀屏器 -->
<script setup lang="ts">
import { inView } from '~/utils/estate/map/map.js'
import { exit, forecast, highway, jam, phone, ui } from '~/utils/estate/store.ts'
import type { Picker } from '~/utils/estate/tiles.ts'

defineProps<{ x: Picker }>()
const seen = computed(() => {
  void ui.tick
  const [x, y, u, v] = inView() as number[]
  return (ui.jams?.list ?? []).filter((o) => o.t[jam()] && o.box[0] < u! + 10 && o.box[1] < v! + 10 && o.box[2] > x! - 10 && o.box[3] > y! - 10)
})
</script>

<template>
  <EstateConditionOptions :x="x" />
  <p v-if="!phone()" class="small">{{ forecast() }}</p>
  <ul v-if="seen.length" class="vh">
    <li v-for="(o, i) in seen" :key="i">{{ highway(o) }}{{ o.w }}，{{ o.m ? exit(o) : `${o.a}到${o.b}` }}，{{ o.t[jam()] }}</li>
  </ul>
</template>
