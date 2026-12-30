<!-- 靜態網站的頁尾：每個網站共用的 siteFooter，接成 Vue 元件。links 是 [網址, 文字]，notes 一段一個 <p>（插槽 note-0、note-1… 可以放連結） -->
<script setup>
import { h } from 'vue'
import { siteFooter } from '../../shared/utils/site-footer.ts'

const { links, size } = defineProps({ links: { type: Array, default: () => [] }, size: { type: String, default: undefined } })
const slots = defineSlots()
const Footer = () => siteFooter({ links: links.map(([href, text]) => h('a', { href }, text)), notes: Object.values(slots).map(note => note()), size }, h)
</script>

<template><Footer /></template>
