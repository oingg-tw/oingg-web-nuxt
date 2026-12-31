<!-- 安盈總經：消費者物價年增率，近十年 -->
<script setup lang="ts">
import { COLORS, f1, inflation, monthOf } from '~/utils/company/data.ts'

const { width, height, text } = defineProps<{ width: number; height: number; text?: boolean }>()
const v = inflation.line
const [year, month] = monthOf(inflation.period)
const low = text ? -1.6 : Math.min(...v)
const high = text ? 4 : Math.max(...v)
if (Math.min(...v) < low || Math.max(...v) > high) throw new Error('物價超出圖的範圍，改 low、high')

const left = text ? 34 : 2
const top = text ? 14 : 6
const base = height - (text ? 28 : 8)
const x = (i: number) => f1(left + (i / (v.length - 1)) * (width - left - (text ? 14 : 8)))
const y = (a: number) => f1(base - ((a - low) / (high - low)) * (base - top))
const january = (back: number) => x(v.length - month - back * 12)
const last = v.length - 1
</script>

<template>
  <CompanyChartFrame :label="`消費者物價年增率近十年，${year} 年 ${month} 月是 ${v.at(-1)}%`" :view="`0 0 ${width} ${height}`">
    <template v-for="tick in text ? [0, 2, 4] : [0]" :key="tick">
      <path :d="`M${left},${y(tick)}H${width}`" :stroke="COLORS.rule" stroke-width="1.5" />
      <text v-if="text" :x="left - 8" :y="f1(y(tick) + 4.5)" text-anchor="end">{{ tick }}</text>
    </template>
    <template v-if="text">
      <text v-for="back in [9, 6, 3, 0]" :key="back" :x="january(back)" :y="height - 6">{{ year - back }}</text>
    </template>
    <path
      fill="none"
      :stroke="COLORS.ink"
      :stroke-width="text ? 2.5 : 2"
      stroke-linejoin="round"
      :d="`M${v.map((a, i) => `${x(i)},${y(a)}`).join('L')}`"
    />
    <circle :cx="x(last)" :cy="y(v.at(-1)!)" :r="text ? 5 : 4.5" :fill="COLORS.ink" />
  </CompanyChartFrame>
</template>
