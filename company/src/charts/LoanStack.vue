<!-- 安盈選貸：每一年繳的錢裡，利息（深）和本金（淺）各多少 -->
<script setup>
import { COLORS, f1, loan } from '../data.js'
import ChartFrame from './ChartFrame.vue'

const { width, height, text } = defineProps({ width: { type: Number, required: true }, height: { type: Number, required: true }, text: Boolean })
const top = text ? 10 : 0, base = height - (text ? 28 : 0), step = width / 20, bar = step * .72
const years = loan.rows.map((share, y) => ({ x: f1(step * y + (step - bar) / 2), cut: top + share * (base - top) }))
</script>

<template>
  <ChartFrame label="房貸 600 萬元、年利率 2.6%、分 20 年還：每一年繳的錢裡，利息和本金各多少" :view="`0 0 ${width} ${height}`">
    <template v-for="{ x, cut } in years" :key="x">
      <path :fill="COLORS.ink" :d="`M${x},${top}h${f1(bar)}V${f1(Math.max(top + .5, cut - 1.5))}h${f1(-bar)}z`" />
      <path :fill="COLORS.soft" :d="`M${x},${f1(cut)}h${f1(bar)}V${base}h${f1(-bar)}z`" />
    </template>
    <template v-if="text"><text v-for="y in [1, 5, 10, 15, 20]" :key="y" :x="f1(step * (y - .5))" :y="height - 6">{{ y }}</text></template>
  </ChartFrame>
</template>
