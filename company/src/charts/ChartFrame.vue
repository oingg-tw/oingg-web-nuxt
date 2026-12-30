<!-- 圖卡上的圖：整張是一個有名字的圖片，字的顏色和大小一樣 -->
<script setup>
import { COLORS } from '../data.js'

defineProps({ label: { type: String, required: true }, view: { type: String, required: true } })
</script>

<template>
  <svg role="img" :aria-label="label" :viewBox="view"><g :fill="COLORS.muted" font-size="13" text-anchor="middle"><slot /></g></svg>
</template>
