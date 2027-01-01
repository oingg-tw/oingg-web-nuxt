<script setup lang="ts">
// 安盈總經的導覽。版面與兩份 DOM 的理由都在 SharedSectionNav.vue（2026-10-05 一般化出去，持股管理共用）。
// 不在側欄上的頁（一種職業）：activeTo 是它掛在哪一項底下，currentLabel 是它自己的名字
defineProps<{ activeTo?: string; currentLabel?: string }>()
</script>

<template>
  <SharedSectionNav label="安盈總經" :items="MACRO_NAV_ITEMS" :active-to="activeTo" :current-label="currentLabel" />
</template>
