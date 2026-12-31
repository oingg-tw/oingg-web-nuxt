<!-- 每一頁共用的：上面一條、內文（插槽）、頁尾 -->
<script setup lang="ts">
const LEGAL = [
  ['terms', '使用條款'],
  ['privacy', '隱私權政策'],
  ['disclaimer', '免責聲明']
].map(([path, name]): [string, string] => [`/company/${path}`, name!])
</script>

<template>
  <header class="top">
    <div class="wrap">
      <NuxtLink class="brand" to="/company"><img src="/images/logo-white.png" alt="" width="32" height="32" />蔓馥金融科技</NuxtLink>
      <nav aria-label="主選單">
        <NuxtLink class="wide" to="/company#series">安盈系列</NuxtLink><NuxtLink to="/company#company">公司資料</NuxtLink>
      </nav>
    </div>
  </header>
  <main><slot /></main>
  <SharedSiteFooter :links="LEGAL" />
</template>
