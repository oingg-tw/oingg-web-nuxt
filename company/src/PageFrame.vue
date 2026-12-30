<!-- 每一頁共用的：上面一條、內文（插槽）、頁尾 -->
<script setup>
import StaticFooter from '../../scripts/static-site/StaticFooter.vue'

const LEGAL = [['terms', '使用條款'], ['privacy', '隱私權政策'], ['disclaimer', '免責聲明']].map(([path, name]) => [`https://stock.oingg.com/${path}`, name])
</script>

<template>
  <header class="top">
    <div class="wrap">
      <a class="brand" href="/"><img src="/logo-white.png" alt="" width="32" height="32">蔓馥金融科技</a>
      <nav aria-label="主選單"><a class="wide" href="/#series">安盈系列</a><a href="/#company">公司資料</a></nav>
    </div>
  </header>
  <main><slot /></main>
  <StaticFooter :links="LEGAL" />
</template>
