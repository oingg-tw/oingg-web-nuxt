<!-- 安盈總經：消費者物價年增率，近十年 -->
<script setup>
import { COLORS, f1, inflation } from '../data.js'
import ChartFrame from './ChartFrame.vue'

const { width, height, text } = defineProps({ width: { type: Number, required: true }, height: { type: Number, required: true }, text: Boolean })
const v = inflation.line, [year, month] = inflation.period.split('-').map(Number), low = text ? -1.6 : Math.min(...v), high = text ? 4 : Math.max(...v)
if (Math.min(...v) < low || Math.max(...v) > high) throw new Error('物價超出圖的範圍，改 low、high')

const left = text ? 34 : 2, top = text ? 14 : 6, base = height - (text ? 28 : 8)
const x = i => f1(left + i / (v.length - 1) * (width - left - (text ? 14 : 8))), y = a => f1(base - (a - low) / (high - low) * (base - top))
const january = back => x(v.length - month - back * 12), last = v.length - 1
</script>

<template>
  <ChartFrame :label="`消費者物價年增率近十年，${year} 年 ${month} 月是 ${v.at(-1)}%`" :view="`0 0 ${width} ${height}`">
    <template v-for="tick in text ? [0, 2, 4] : [0]" :key="tick">
      <path :d="`M${left},${y(tick)}H${width}`" :stroke="COLORS.rule" stroke-width="1.5" />
      <text v-if="text" :x="left - 8" :y="f1(y(tick) + 4.5)" text-anchor="end">{{ tick }}</text>
    </template>
    <template v-if="text"><text v-for="back in [9, 6, 3, 0]" :key="back" :x="january(back)" :y="height - 6">{{ year - back }}</text></template>
    <path fill="none" :stroke="COLORS.ink" :stroke-width="text ? 2.5 : 2" stroke-linejoin="round" :d="`M${v.map((a, i) => `${x(i)},${y(a)}`).join('L')}`" />
    <circle :cx="x(last)" :cy="y(v[last])" :r="text ? 5 : 4.5" :fill="COLORS.ink" />
  </ChartFrame>
</template>
