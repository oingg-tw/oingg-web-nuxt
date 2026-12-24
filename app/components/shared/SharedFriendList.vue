<script setup lang="ts">
import { Share } from '@element-plus/icons-vue'

// 傳給朋友（2026-12-22，取代分享連結）：把這份名單變成一段純文字（friendListText）。手機叫出系統的分享選單，電腦或沒有分享選單的瀏覽器複製起來。
// 不經過我們的伺服器；最後一行是現在這個網站的首頁網址
const props = defineProps<{
  // 「我的觀察清單」「我的持股」
  title: string
  items: { code: string, name: string }[]
  disabled?: boolean
}>()

const send = () => shareText(friendListText(props.title, props.items, taipeiDate(new Date().toISOString()), window.location.origin))
</script>

<template>
  <el-button :icon="Share" :disabled="disabled || !items.length" @click="send">傳給朋友</el-button>
</template>
