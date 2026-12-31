<script setup lang="ts">
// 官網自己的 /terms、/privacy、/disclaimer（使用者 2026-12-31：「使用條款 免責聲明等等的網址在正式站 也要修正」）：原本連到安盈選股的網址，那邊還沒公開就打不開。
// 內容就是安盈選股那三頁，同一份檔案，改一次兩邊都換
import Disclaimer from '~/pages/disclaimer.vue'
import Privacy from '~/pages/privacy.vue'
import Terms from '~/pages/terms.vue'

definePageMeta({ layout: 'company', validate: ({ params }) => ['terms', 'privacy', 'disclaimer'].includes(params.doc as string) })
const Doc = { terms: Terms, privacy: Privacy, disclaimer: Disclaimer }[useRoute().params.doc as 'terms' | 'privacy' | 'disclaimer']
</script>

<template>
  <CompanyPageFrame>
    <div class="wrap"><Doc /></div>
  </CompanyPageFrame>
</template>
