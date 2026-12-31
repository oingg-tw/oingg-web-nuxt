<!-- 一個網站一張圖卡，整張都按得到。long、圖說（插槽 caption）電腦才有，brief 手機才有；圖放預設插槽 -->
<script setup lang="ts">
const { site } = defineProps<{ name: string; site: string; long: string; brief: string }>()
const host = `${site}.oingg.com`
const to = site === 'stock' ? '/' : `/${site}`
</script>

<template>
  <li class="card">
    <div>
      <h2>
        <NuxtLink :to="to">{{ name }}</NuxtLink>
      </h2>
      <p class="wide">{{ long }}</p>
      <p class="brief narrow">{{ brief }}</p>
    </div>
    <div class="pic"><slot /></div>
    <p class="cap wide"><slot name="caption" /></p>
    <p class="host wide">{{ host }}</p>
  </li>
</template>
