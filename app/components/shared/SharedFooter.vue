<script setup lang="ts">
// 每一頁的頁尾：安盈選股、安盈總經、安盈選貸。用公司每個網站共用的那一支元件（shared/utils/site-footer.ts，2026-12-30），
// 這裡只給這幾個網站自己的連結、聲明、字級與顏色，不寫標籤。
import { NuxtLink } from '#components'

// matchContainerWidth：layouts/default.vue 的外框已經決定了寬度，頁尾貼齊它；landing.vue 沒有，頁尾跟那一頁的閱讀欄一樣寬（1080px）
const props = defineProps<{ matchContainerWidth?: boolean }>()
// 標章只在 NUXT_PUBLIC_A11Y_MARK_URL／IMG 有值時渲染（無障礙網路空間服務網核發後貼官方值），沒核發前不放假圖。
const a11yMark = useRuntimeConfig().public.a11yMark
// 子網站（shared/utils/sub-sites.ts）不用登入、也不在網站導覽裡，那兩個不列；首頁是它自己的
const site = useCurrentSite()
const links = computed(() => (!site.value.prefix
  ? ABOUT_SITE_LINKS
  : ABOUT_SITE_LINKS.filter(link => !['/sitemap', '/account'].includes(link.to)).map(link => (link.to === '/' ? { ...link, to: site.value.home } : link))))
// 一段說一件事：不是投資建議、資料從哪裡來
const DISCLAIMER = [
  '本站僅提供一般性證券投資資訊與客觀數據篩選結果，非證券投資顧問事業，不構成任何個別有價證券之買賣建議、目標價或進出場時點，不保證投資獲利。',
  '歷史行情與財務數據來源包含台灣證券交易所（TWSE）、證券櫃檯買賣中心（TPEx）及公開資訊觀測站等公開資料，實際投資決策請自行判斷並審慎評估風險。'
]
const notes = computed(() => (site.value.disclaimer ? [site.value.disclaimer] : DISCLAIMER))
// 「Cookie 設定」（2026-10-18）：把 Google Analytics 的選擇清掉，橫幅再出現、焦點移到它的第一顆按鈕。只在真的會問的建置出現
const { asks: consentAsks, setConsent } = useAnalyticsConsent()
async function reopenConsent() {
  setConsent(null)
  await nextTick()
  document.querySelector<HTMLElement>('.consent-banner button')?.focus()
}
// 連結只放本站相關（2026-10-22，使用者：「footer 只放 本站相關」「學習 塞進去 網站導覽」）：app-features.ts 的 ABOUT_SITE_LINKS，也是網站導覽頁的
//「本站」那一組；全站的其他區塊從這裡的「網站導覽」進去。外觀設定一定要在頁尾（2026-09-17：低視力使用者放大後頁首可能被擠掉，很多人習慣在頁尾找無障礙設定）
// id 與 tabindex="-1"：「跳至頁尾」（Alt+Z，AppShell.vue 的快速跳轉）跳到這裡，焦點才落得上來
const Footer = () => siteFooter({
  id: 'app-footer',
  tabindex: '-1',
  class: props.matchContainerWidth ? 'site-foot--fill' : undefined,
  // 跟內文一樣大（使用者 2026-12-30：「安盈選股的要求就是A11y與別的站不同」）
  size: '1rem',
  links: [
    ...links.value.map(link => h(NuxtLink, { to: link.to }, () => link.label)),
    ...(consentAsks ? [h('button', { type: 'button', onClick: reopenConsent }, 'Cookie 設定')] : []),
    h('a', { href: 'https://github.com/oingg-tw', target: '_blank', rel: 'noopener noreferrer' }, ['GitHub', h('span', { class: 'visually-hidden' }, '（另開新視窗）')]),
    ...(a11yMark.url ? [h('a', { href: a11yMark.url, target: '_blank', rel: 'noopener' }, [h('img', { src: a11yMark.img, alt: '通過 AA 無障礙網頁檢測（另開新視窗）', width: 88, height: 31 })])] : [])
  ],
  notes: notes.value
}, (tag, attrs, kids) => h(tag, attrs, kids))
</script>

<template>
  <Footer />
</template>

<style src="~/assets/css/site-footer.css"></style>
<style scoped>
.site-foot {
  --foot-text: var(--el-text-color-secondary);
  --foot-name: var(--el-text-color-primary);
  --foot-line: var(--app-divider);
  --foot-width: 1080px;
}

/* 手機兩側的安全距離 body 已經讓開（main.css），元件的那一份不用再加 */
.site-foot :deep(.site-foot__in) {
  padding-inline: 16px;
}

.site-foot--fill {
  --foot-width: none;

  /* 跟主內容隔開；landing 的頁面自己留了間距 */
  margin-top: 32px;
}

.site-foot--fill :deep(.site-foot__in) {
  padding-inline: 0;
}
</style>
