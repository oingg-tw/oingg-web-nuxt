<!-- 自己一套樣式的網站（官網、選家、收租）的頁尾：公司共用的 siteFooter 接成元件，顏色由那個網站給（--foot-*）。links 是 [網址, 文字]，notes 一段一句。安盈選股、總經、選貸用 SharedFooter -->
<script setup lang="ts">
import { NuxtLink } from '#components'

const { links = [], notes = [] } = defineProps<{ links?: [string, string][], notes?: string[] }>()
const Footer = () => siteFooter({ links: links.map(([to, text]) => h(NuxtLink, { to }, () => text)), notes }, (tag, attrs, kids) => h(tag, attrs, kids))
</script>

<template>
  <Footer />
</template>

<style src="~/assets/css/site-footer.css"></style>
