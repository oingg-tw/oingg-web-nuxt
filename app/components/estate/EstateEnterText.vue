<!-- 走進一區的按鈕上寫什麼 -->
<script setup lang="ts">
import { own, sub, ui } from '~/utils/estate/store.ts'
import type { Town } from '~/utils/estate/types.ts'

const { t } = defineProps<{ t: Town }>()
const text = computed(() => {
  void ui.tick
  return ui.coming ? '讀取中' : t.lost ? '再試一次' : `${own() ? '看社區' : sub() && t.s[5] ? '看租約' : '看週邊'} ›`
})
</script>

<template>{{ text }}</template>
