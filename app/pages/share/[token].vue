<script setup lang="ts">
// 分享連結 2026-12-22 停用（投顧法檢查；使用者看過樣子後「按照建議」），改成「傳給朋友」（SharedFriendList）：連結會跟著分享者的帳本更新，陌生人拿到
// 就能跟單。以前發出去的連結都到這一頁，說清楚是停用，不是一般的錯誤；410 告訴瀏覽器與搜尋引擎它不會再回來
const event = useRequestEvent()
if (event) setResponseStatus(event, 410)
useSeoMeta({ title: '分享連結已經停用', robots: 'noindex, nofollow' })
</script>

<template>
  <div class="app-page">
    <h1 class="app-page__title">分享連結已經停用</h1>
    <p class="hub-answer">網站不再用連結分享清單與持股。想看朋友的清單，可以請對方在自己的觀察清單或持股頁按「傳給朋友」，把名單傳給你。</p>
    <p><NuxtLink to="/" class="hub-inline-link">回首頁</NuxtLink></p>
  </div>
</template>
