<script setup lang="ts">
import type { NuxtError } from '#app'
import App from './app.vue'
import OwnError from './own/error.vue'

// 錯誤頁（2026-09-19）：不認得的網址、代號、過期的分享連結，或上游讀不到。狀態碼照錯誤本身（404、503），頁面給幾個入口，不是死路。版面是首頁那一個
//（頁首與頁尾、沒有側欄）。包在 app.vue 裡（2026-12-15）：Nuxt 顯示錯誤頁時不掛它，以前這一頁沒有深色與文字大小、標題沒有站名、按「登入」沒有反應
const props = defineProps<{
  error: NuxtError
}>()

const isNotFound = computed(() => props.error.statusCode === 404)
const title = computed(() => (isNotFound.value ? '找不到這個頁面' : '這個頁面暫時無法顯示'))
// 哪裡不對的那一句：只顯示中文的。英文的是給程式看的（unknown stock sub-page、Page not found: /…）
const detail = computed(() => (/\p{Script=Han}/u.test(props.error.statusMessage ?? '') ? props.error.statusMessage : ''))

useSeoMeta({ title, robots: 'noindex, nofollow' })

// 子網站（shared/utils/sub-sites.ts）的錯誤頁回它自己的首頁
const site = useCurrentSite()
const links = computed(() => [
  { label: '首頁', to: site.value.home },
  ...(!site.value.prefix
    ? [
        // 產業索引 2026-12-06 整個先隱藏（使用者：「整個產業索引功能請先註解掉。」）
        // { label: '產業索引', to: '/industries' },
        { label: '股票篩選', to: '/screener/common' },
        { label: '排行', to: '/rank' }
      ]
    : [{ label: '安盈選股', to: '/' }])
])

function goHome() {
  clearError({ redirect: site.value.home })
}
</script>

<template>
  <OwnError v-if="site.own" />
  <App v-else>
    <NuxtLayout name="landing">
      <div class="error-page">
        <h1 class="error-page__title">{{ title }}</h1>
        <p class="error-page__message">
          <template v-if="isNotFound">這個網址沒有對應的頁面：可能是輸入有誤、頁面已移除，或代碼不在本站收錄範圍內。</template>
          <template v-else>很抱歉，我們的系統暫時有狀況，請稍後再試，或從下面的入口重新開始。</template>
        </p>
        <p v-if="detail" class="error-page__detail">{{ detail }}</p>
        <nav aria-label="常用入口">
          <ul class="hub-chip-list">
            <li v-for="link in links" :key="link.to">
              <NuxtLink :to="link.to" class="hub-chip">{{ link.label }}</NuxtLink>
            </li>
          </ul>
        </nav>
        <el-button type="primary" class="error-page__button" @click="goHome">回首頁</el-button>
      </div>
    </NuxtLayout>
  </App>
</template>

<style scoped>
.error-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 48px 0;
}

.error-page__title {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 700;
}

.error-page__message,
.error-page__detail {
  margin: 0;
  font-size: 1rem;
  line-height: 1.7;
  color: var(--el-text-color-regular);
}

.error-page__detail {
  color: var(--el-text-color-secondary);
}

.error-page__button {
  align-self: flex-start;
  min-height: var(--app-control-height);
  font-size: 1rem;
}
</style>
