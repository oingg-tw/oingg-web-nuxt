<!-- 安盈選家、安盈收租、安盈轉租、公司官網輸出成靜態檔時的最外層（nuxt.config.ts 的 exporting）：不帶登入、Element Plus、外觀設定，手機少載三分之二的程式。
     本機開發時這三站用的還是 app.vue。要做登入，就把要的那幾樣加進來 -->
<script setup lang="ts">
const router = useRouter()
useHead({ titleTemplate: title => `${title}｜${siteOf(router.currentRoute.value.path).name}` })
</script>

<template>
  <div>
    <NuxtRouteAnnouncer />
    <slot><NuxtLayout><NuxtPage /></NuxtLayout></slot>
  </div>
</template>
