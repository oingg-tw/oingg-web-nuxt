<!-- 公司官網：樣式自己一套（company.css），只有淺色。頁首、頁尾在 CompanyPageFrame -->
<script setup lang="ts">
useHead({ htmlAttrs: { 'data-site': 'company' }, meta: [{ name: 'theme-color', content: '#faf9f5' }] })
</script>

<template>
  <slot />
</template>

<style src="~/assets/css/company.css"></style>
