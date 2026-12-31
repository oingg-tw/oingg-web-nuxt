<!-- 連到別的網站：另開新視窗，讀屏器念得到 -->
<script setup lang="ts">
defineProps<{ to: string }>()
</script>

<template>
  <a :href="to" target="_blank" rel="noopener"><slot /><span class="vh">（另開新視窗）</span></a>
</template>
