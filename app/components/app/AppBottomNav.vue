<script setup lang="ts">
// 手機的區內導覽：底部固定一條「其他頁面 目前：XX」，點開往上展開這一區的清單（2026-10-07 全站統一，使用者在
// 「底部固定條＋展開清單／頁首按鈕排／併進全站選單」三個方案裡選了第一個）。個股頁（StockPageNav）、持股管理與
// 總經（SharedSectionNav）、產業（IndustryNav）都用這一個外殼，各自只把清單放進 slot；寬螢幕仍是 AppNavRail。
//
// 為什麼是原生 <details>、不是 el-drawer：清單裡的連結是站內連結圖的一部分，必須在 SSR HTML 裡（收合的
// <details> 內容照樣在 markup 裡，drawer 沒打開就不在）。這段理由最早寫在 StockPageNav 2026-09-23 的註解。
//
// 這次補上的行為（原本只有個股頁有這條，而且以下都沒有）：
//   - 點外面（遮罩）、按 Esc 會收起來，Esc 收起時焦點回到這條（<details> 本身只能點 summary 開關）
//   - 換頁時收起來（同一個元件在不同路由間被重用時，<details> 會保持打開）
//   - 展開的清單可以用鍵盤捲動（tabindex=0；AppNavRail 早就有同樣的處理）。不取名、不是 region：名稱只在裡面的 <nav>，
//     原本 region「X清單」包著 <nav>「X」，讀屏器念兩次（2026-12-06，使用者選「讀屏器不念兩次」）
//   - <body> 的底部留白與 scroll-padding 由這裡統一加（main.css 的 has-bottom-nav-bar），聚焦到底部的
//     控制項時瀏覽器會把它捲到這條上方，不會被蓋住
//   - 手機的返回鍵、返回手勢收起清單，不離開這一頁（2026-12-06，對照使用者給的側欄設計文件，使用者選「返回鍵關掉面板」）：
//     同功能選單，打開時推一筆同網址的 history entry（app/utils/back-entry.ts）
const props = defineProps<{
  // 目前所在的頁名；沒有就只顯示「其他頁面」
  current?: string | null
}>()

const detailsRef = ref<HTMLDetailsElement>()
const summaryRef = ref<HTMLElement>()
const open = ref(false)

function close(returnFocus: boolean) {
  if (!detailsRef.value?.open) return
  detailsRef.value.open = false
  if (returnFocus) summaryRef.value?.focus()
}

// 展開時收起手指點開的圖表提示框：它浮在遮罩與清單上面（2026-10-22 使用者）
function onToggle() {
  open.value = !!detailsRef.value?.open
  if (open.value) {
    hideChartTips()
    pushBackEntry(() => close(false))
  }
  // 自己收起（遮罩、Esc、summary、Tab 出去）退掉那一筆；返回鍵收起或換頁時那一筆已經不在，這裡什麼都不做
  else consumeBackEntry()
}

// 鍵盤 Tab 出了清單就收起來，焦點不會落到遮罩後面看不清楚的地方。點遮罩時焦點到 body（relatedTarget 是 null），那一下由遮罩自己收
function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && !detailsRef.value?.contains(next)) close(false)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    close(true)
  }
}

onMounted(() => document.addEventListener('keydown', onKeydown))
onUnmounted(() => document.removeEventListener('keydown', onKeydown))

const route = useRoute()
watch(() => route.fullPath, () => close(false))

useHead({ bodyAttrs: { class: 'has-bottom-nav-bar' } })
</script>

<template>
  <!-- 遮罩（2026-10-22，使用者：「手機版本 sidebar 展開時希望後面有overlay阻擋操作」）：原本點外面是 pointerdown 就收，那一下同時落在後面的
       連結或圖表上（換頁、點開提示框）。現在後面整片（連頁首）由遮罩接住，點遮罩只收清單；收在 click 而不是 pointerdown，手指放開時遮罩
       還在，那一下不會穿到後面。在 <details> 前面、同一個 z-index：清單畫在遮罩上面 -->
  <div v-if="open" class="app-bottom-nav__overlay" aria-hidden="true" @click="close(false)" />
  <details ref="detailsRef" class="app-bottom-nav" @toggle="onToggle" @focusout="onFocusOut" @click.capture="releaseBackEntryOnLink">
    <summary ref="summaryRef" class="app-bottom-nav__bar">
      <span class="app-bottom-nav__label">其他頁面</span>
      <span v-if="props.current" class="app-bottom-nav__current">目前：{{ props.current }}</span>
      <span class="app-bottom-nav__chevron" aria-hidden="true" />
    </summary>
    <div class="app-bottom-nav__sheet" tabindex="0">
      <slot />
    </div>
  </details>
</template>

<style scoped>
/* 跟對話框同一個遮罩色。touch-action: none：手指在遮罩上拖不會捲動後面的頁面 */
.app-bottom-nav__overlay {
  position: fixed;
  inset: 0;
  z-index: 10;
  background: var(--el-overlay-color-lighter);
  touch-action: none;
}

.app-bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10;
  /* 圖層滑動時補回畫面下緣（layouts/default.vue 的 stageStyle） */
  translate: 0 var(--app-stage-bottom, 0px);
  background: var(--el-bg-color-overlay);
  border-top: 1px solid var(--app-divider);
  box-shadow: 0 -2px 12px rgb(0 0 0 / 8%);
  /* 鍵盤打開時這一條留在鍵盤後面就好，所以讀手勢條，不讀 --app-bottom-inset */
  padding: 0 env(safe-area-inset-right, 0px) env(safe-area-inset-bottom) env(safe-area-inset-left, 0px);
}

/* 整條都是按鈕，所以由它撐 48px 觸控目標 */
.app-bottom-nav__bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 0 16px;
  font-size: 1rem;
  cursor: pointer;
  list-style: none;
}

.app-bottom-nav__bar::-webkit-details-marker {
  display: none;
}

.app-bottom-nav__bar:focus-visible,
.app-bottom-nav__sheet:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.app-bottom-nav__label {
  font-weight: 600;
}

/* 截斷不換行：這條的高度就是頁面底部留白的依據 */
.app-bottom-nav__current {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
}

.app-bottom-nav__chevron {
  flex: none;
  width: 10px;
  height: 10px;
  margin-left: auto;
  border-right: 2px solid var(--el-text-color-secondary);
  border-bottom: 2px solid var(--el-text-color-secondary);
  transform: rotate(-135deg) translate(-2px, -2px);
  transition: transform 0.15s ease;
}

.app-bottom-nav[open] .app-bottom-nav__chevron {
  transform: rotate(45deg) translate(-2px, -2px);
}

/* dvh：iOS Safari 的網址列會改變可視高度，vh 卡在最大值會讓清單跑到瀏覽器工具列下面 */
.app-bottom-nav__sheet {
  max-height: 60dvh;
  overflow-y: auto;
  /* 捲到清單盡頭時不接著捲後面的頁面 */
  overscroll-behavior: contain;
  border-top: 1px solid var(--app-divider);
}

/* 寬螢幕交給 AppNavRail。斷點與站上其他七處一致（見 layouts/default.vue）。 */
@media (min-width: 1280px), (min-width: 1024px) and (orientation: landscape) {
  .app-bottom-nav,
  .app-bottom-nav__overlay {
    display: none;
  }
}

@media print {
  .app-bottom-nav,
  .app-bottom-nav__overlay {
    display: none;
  }
}
</style>
