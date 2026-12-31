<!-- 一把尺：塗滿的是打平要多少（need），直線是現在多少（avg、mark）。at、mark 是 0～1；months 是十二格的尺；needs、avgs 是那兩行字的一半寬（rem），字才不會超出兩邊 -->
<script setup lang="ts">
const { needs = 3.4, avgs = 6 } = defineProps<{ need: string; at: number; avg?: string; mark?: number; months?: boolean; label: string; needs?: number; avgs?: number }>()
const spot = (r: number, half: number) => `clamp(${half}rem,${Math.min(100, r * 100)}%,calc(100% - ${half}rem))`
</script>

<template>
  <div class="ruler" role="img" :aria-label="label">
    <span class="need" :style="{ left: spot(at, needs) }">{{ need }}</span>
    <div class="ruler__bar" :class="{ months }"><i :style="{ width: `${Math.min(1, at) * 100}%` }" /></div>
    <template v-if="mark !== undefined">
      <div class="ruler__mark" :style="{ left: `${Math.min(100, mark * 100)}%` }" />
      <span class="avg" :style="{ left: spot(mark, avgs) }">{{ avg }}</span>
    </template>
  </div>
</template>
