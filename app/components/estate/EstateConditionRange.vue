<!-- 一根拉桿，chart 是上面要不要畫分布。能拉哪幾格在打開的時候就定下來，拖到一半不會變；換了地方由外面用 key 重開一根 -->
<script setup lang="ts">
import { local, region, spread, track, update } from '~/utils/estate/found.ts'
import { conds } from '~/utils/estate/homes.ts'
import { says, ui } from '~/utils/estate/store.ts'
import { loose, notch, on, state } from '~/utils/estate/ways.ts'

const { k, chart } = defineProps<{ k: string; chart?: boolean }>()
const c = conds()[k]!
const stops = c.stops && local(k)
const [min, max, step] = track(k, stops)
const value = computed(() => {
  const v = on()[k] ?? loose(c)
  return stops ? notch(stops, v) : v
})
const at = computed(() => (value.value - min) / (max - min))
let wait = 0
function drag(e: Event) {
  const v = +(e.target as HTMLInputElement).value
  on()[k] = stops ? stops[v]! : v
  cancelAnimationFrame(wait)
  wait = requestAnimationFrame(update)
}
onBeforeUnmount(() => cancelAnimationFrame(wait))
// 分布跟拉桿的頭尾對齊；沒讀到檔之前是空的
const bars = shallowRef<number[]>([])
if (chart)
  watch(
    () => [ui.loads, ui.place, ui.city, region(), JSON.stringify(state.block)],
    () => {
      const l = spread(k, stops)
      const m = l && Math.max(...l, 1)
      if (l) bars.value = l.map((n) => (n ? Math.max(4, (n / m!) * 100) : 0))
    },
    { immediate: true }
  )
const past = (i: number) => {
  const x = (i + 0.5) / bars.value.length
  return c.max ? x > at.value : x < at.value
}
</script>

<template>
  <div v-if="chart" class="hist" aria-hidden="true">
    <i v-for="(h, i) in bars" :key="i" :class="{ past: past(i) }" :style="{ height: `${h}%` }" />
  </div>
  <input
    :id="`c-${k}`"
    type="range"
    :class="{ max: c.max }"
    :min="min"
    :max="max"
    :step="step"
    :value="value"
    :aria-label="c.name()"
    :aria-valuetext="says(k)"
    :style="{ '--at': at }"
    :stops.prop="stops"
    @input="drag"
  />
</template>
