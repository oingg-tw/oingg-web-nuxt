<!-- 圖卡上的圖：整張是一個有名字的圖片，字的顏色和大小一樣 -->
<script setup lang="ts">
import { COLORS } from '~/utils/company/data.ts'

defineProps<{ label: string; view: string }>()
</script>

<template>
  <svg role="img" :aria-label="label" :viewBox="view">
    <g :fill="COLORS.muted" font-size="13" text-anchor="middle"><slot /></g>
  </svg>
</template>
