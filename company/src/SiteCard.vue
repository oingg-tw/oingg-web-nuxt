<!-- 一個網站一張圖卡，整張都按得到。long、圖說（插槽 caption）電腦才有，brief 手機才有；圖放預設插槽 -->
<script setup>
const { name, site, long, brief } = defineProps({ name: { type: String, required: true }, site: { type: String, required: true }, long: { type: String, required: true }, brief: { type: String, required: true } })
const host = `${site}.oingg.com`
</script>

<template>
  <li class="card">
    <div>
      <h2><a :href="`https://${host}`">{{ name }}</a></h2>
      <p class="wide">{{ long }}</p>
      <p class="brief narrow">{{ brief }}</p>
    </div>
    <div class="pic"><slot /></div>
    <p class="cap wide"><slot name="caption" /></p>
    <p class="host wide">{{ host }}</p>
  </li>
</template>
