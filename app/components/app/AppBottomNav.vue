<script setup lang="ts">
import { ArrowLeft, ArrowRight, Close } from '@element-plus/icons-vue'
import type { NavPage } from '~/utils/stock-page-nav'

// 手機的區內導覽：底部固定一條，點開往上展開這一區的清單（2026-10-07 全站統一，使用者在「底部固定條＋展開清單／頁首按鈕排／併進全站選單」
// 三個方案裡選了第一個）。個股頁（StockPageNav）、持股管理與總經（SharedSectionNav）、產業（IndustryNav）都用這一個外殼，各自只把清單
// 放進 slot；寬螢幕仍是 AppNavRail。
//
// 2026-12-14 改成乙（使用者：「手機版設計我認為乙方案的操作才是最方便的」，設計頁 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL
// 的「手機的區內選單」，另外兩個是頁首一條分頁列與頁名就是選單）：原本整條寫「其他頁面 目前：XX」，看不出裡面有什麼，讀起來像一行狀態。
// 現在左邊是「目錄」，中間是目前的頁名，右邊兩個鈕直接換到前一頁、後一頁，不用打開清單（順序由呼叫端給，個股照指標總覽）。打開的清單用
// 這一區的名字當標題（台積電的頁面），右上角是 ×；目前這頁排在最上面，個股頁沒釘的那一頁也在，旁邊寫它在哪裡（指標總覽・獲利），
// 清單裡那一列不再畫一次。
//
// 768 寬以上（直拿的平板、橫拿的手機）照同一頁的甲（2026-12-14 使用者「都按照建議實作」）：打開時底部條不變、目錄畫成按下，清單是從
// 目錄正上方長出來的卡片，自己有標題與 ×，前後頁鈕照樣能按。跟畫面一樣寬的清單在平板上，頁名和旁邊的小字隔了 700～900px，× 也離標題很遠。
//
// 為什麼是原生 <details>、不是 el-drawer：清單裡的連結是站內連結圖的一部分，必須在 SSR HTML 裡（收合的
// <details> 內容照樣在 markup 裡，drawer 沒打開就不在）。這段理由最早寫在 StockPageNav 2026-09-23 的註解。前後頁兩個鈕在
// <details> 外面：收合時 <details> 只畫 <summary>，鈕放在 summary 裡又會變成按鈕裡的連結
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
  // 打開時清單的標題：這一區的名字（台積電的頁面、總經特區）
  title: string
  // 目前所在的頁名：收合時寫在中間，打開時排在清單最上面；沒有就空著
  current?: string | null
  // 寫在清單最上面那一列旁邊的小字：目前這頁在哪裡（個股：指標總覽・獲利）
  note?: string | null
  // 前一頁、後一頁（pageNeighbours）。不給就沒有這兩個鈕（新手專區）；走到頭的那一個畫成停用，鈕不會忽有忽無
  steps?: { prev: NavPage | null, next: NavPage | null } | null
}>()

const navRef = ref<HTMLElement>()
const detailsRef = ref<HTMLDetailsElement>()
const summaryRef = ref<HTMLElement>()
const overlayRef = ref<HTMLElement>()
const panelRef = ref<HTMLElement>()
const open = ref(false)
const closing = ref(false)

// 開關有動畫（2026-12-22，使用者：「screener手機版的目錄開關請做動畫避免閃動」）。原本 <details> 一打開面板就畫出來，標題列、遮罩要等
// toggle 事件（下一個工作）才換，中間那一格是舊的底部條配上打開的清單；收起時反過來。現在點下去同一格一起換，收起先播完動畫才關上
// <details>（一關上面板就不見，動畫看不到）。偏好減少動態時 main.css 把動畫縮成 0.01ms，這裡照樣等得到
function toggle() {
  const details = detailsRef.value
  if (!details || closing.value) return
  if (details.open) return close(false)
  details.open = true
  open.value = true
}

async function close(returnFocus: boolean) {
  const details = detailsRef.value
  if (!details?.open || closing.value) return
  closing.value = true
  await nextTick()
  // 只等這三個元素自己的動畫：清單裡可能有骨架列，它們的動畫不會停
  const animations = [overlayRef.value, navRef.value, panelRef.value].flatMap(element => element?.getAnimations() ?? [])
  await Promise.race([Promise.allSettled(animations.map(animation => animation.finished)), new Promise(resolve => setTimeout(resolve, 400))])
  closing.value = false
  details.open = false
  open.value = false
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

// 鍵盤 Tab 出了這一條就收起來，焦點不會落到遮罩後面看不清楚的地方。點遮罩時焦點到 body（relatedTarget 是 null），那一下由遮罩自己收。
// 看整條而不是只看清單：平板打開時前後頁鈕還在，Tab 到它們不收。滑鼠按下去時焦點也先到鈕上，這時也不收：換頁時返回用的那一筆由
// plugins/back-entry 換掉，不必先退掉它再換頁（兩件事在瀏覽器裡誰先誰後說不準）
function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && !navRef.value?.contains(next)) close(false)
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
       還在，那一下不會穿到後面。在底部條前面、同一個 z-index：清單畫在遮罩上面 -->
  <div v-if="open" ref="overlayRef" class="app-bottom-nav__overlay" :class="{ 'app-bottom-nav__overlay--closing': closing }" aria-hidden="true" @click="close(false)" />
  <!-- focusout 與連結的捕獲掛在整條：平板打開時前後頁鈕也算在裡面（onFocusOut） -->
  <div ref="navRef" class="app-bottom-nav" :class="{ 'app-bottom-nav--open': open, 'app-bottom-nav--closing': closing }" @focusout="onFocusOut" @click.capture="releaseBackEntryOnLink">
    <details ref="detailsRef" class="app-bottom-nav__details" @toggle="onToggle">
      <summary ref="summaryRef" class="app-bottom-nav__bar" @click.prevent="toggle">
        <!-- 三條線：Element Plus 的 Menu 是四個方塊（頁首「選單」用的那一個），沒有三條線，所以內嵌 -->
        <span class="app-bottom-nav__menu">
          <el-icon aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg></el-icon>目錄
        </span>
        <span v-if="props.current" class="app-bottom-nav__current"><span class="visually-hidden">目前：</span>{{ props.current }}</span>
        <!-- 手機打開時這一列換成清單的標題列（目錄與頁名由 CSS 藏起來）；平板打開時這一列不變，標題在卡片裡 -->
        <template v-if="open">
          <span class="app-bottom-nav__title app-bottom-nav__bar-head">{{ props.title }}</span>
          <el-icon class="app-bottom-nav__close app-bottom-nav__bar-head" aria-hidden="true"><Close /></el-icon>
        </template>
      </summary>
      <div ref="panelRef" class="app-bottom-nav__panel">
        <!-- 平板卡片的標題列。不跟著 open 才畫：<details> 一打開卡片就畫出來，open 要等 toggle 事件，標題列晚一格才出現 -->
        <div class="app-bottom-nav__panel-head">
          <span class="app-bottom-nav__title">{{ props.title }}</span>
          <button type="button" class="app-bottom-nav__close" aria-label="關閉" @click="close(true)">
            <el-icon aria-hidden="true"><Close /></el-icon>
          </button>
        </div>
        <div class="app-bottom-nav__sheet" :class="{ 'app-bottom-nav__sheet--here': props.current }" tabindex="0">
          <!-- 目前這頁：不是連結（點了也是同一頁），清單裡那一列由下面的 CSS 藏起來 -->
          <p v-if="props.current" class="rail-item app-bottom-nav__here" aria-current="page">
            <span class="app-bottom-nav__here-name">{{ props.current }}</span><span v-if="props.note" class="app-bottom-nav__note">{{ props.note }}</span>
          </p>
          <slot />
        </div>
      </div>
    </details>
    <div v-if="props.steps" class="app-bottom-nav__steps">
      <NuxtLink v-if="props.steps.prev" :to="props.steps.prev.to" class="app-bottom-nav__step" :aria-label="`前一頁：${props.steps.prev.label}`">
        <el-icon aria-hidden="true"><ArrowLeft /></el-icon>
      </NuxtLink>
      <span v-else class="app-bottom-nav__step app-bottom-nav__step--end" aria-hidden="true"><el-icon><ArrowLeft /></el-icon></span>
      <NuxtLink v-if="props.steps.next" :to="props.steps.next.to" class="app-bottom-nav__step" :aria-label="`後一頁：${props.steps.next.label}`">
        <el-icon aria-hidden="true"><ArrowRight /></el-icon>
      </NuxtLink>
      <span v-else class="app-bottom-nav__step app-bottom-nav__step--end" aria-hidden="true"><el-icon><ArrowRight /></el-icon></span>
    </div>
  </div>
</template>

<style scoped>
/* 跟對話框同一個遮罩色。touch-action: none：手指在遮罩上拖不會捲動後面的頁面 */
.app-bottom-nav__overlay {
  position: fixed;
  inset: 0;
  z-index: 10;
  background: var(--el-overlay-color-lighter);
  touch-action: none;
  animation: app-bottom-nav-fade-in 0.22s ease;
}

.app-bottom-nav__overlay--closing {
  animation: app-bottom-nav-fade-out 0.22s ease forwards;
}

/* 開關的動畫（toggle、close），節奏同滑動圖層（AppSlideLayer 0.22s ease）。手機：整條從底部升上來，開始時標題列正好在底部條的位置
  （位移＝打開後的高度減底部條的高度 --app-bottom-nav-height），收起時沉回去。平板：卡片淡入並往上 8px，底部條不動。
   位移用 transform，不碰 translate（圖層滑動時的補位） */
@keyframes app-bottom-nav-fade-in {
  from { opacity: 0; }
}

@keyframes app-bottom-nav-fade-out {
  to { opacity: 0; }
}

@keyframes app-bottom-nav-rise {
  from { transform: translateY(calc(100% - var(--app-bottom-nav-height, 0px))); }
}

@keyframes app-bottom-nav-sink {
  to { transform: translateY(calc(100% - var(--app-bottom-nav-height, 0px))); }
}

@keyframes app-bottom-nav-card-in {
  from { opacity: 0; transform: translateY(8px); }
}

@keyframes app-bottom-nav-card-out {
  to { opacity: 0; transform: translateY(8px); }
}

@media not all and (min-width: 768px) {
  .app-bottom-nav--open {
    animation: app-bottom-nav-rise 0.22s ease;
  }

  .app-bottom-nav--closing {
    animation: app-bottom-nav-sink 0.22s ease forwards;
  }
}

@media (min-width: 768px) {
  .app-bottom-nav--open .app-bottom-nav__panel {
    animation: app-bottom-nav-card-in 0.22s ease;
  }

  .app-bottom-nav--closing .app-bottom-nav__panel {
    animation: app-bottom-nav-card-out 0.22s ease forwards;
  }
}

/* 收合時一列：目錄與頁名（<details> 的 summary）、前後頁兩個鈕。手機打開時鈕藏起來，<details> 佔滿寬、往上長；768 寬以上這一列不變，
   清單是上方的卡片（最後那一段） */
.app-bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10;
  display: flex;
  align-items: flex-end;
  /* 圖層滑動時補回畫面下緣（AppShell.vue 的 stageStyle） */
  translate: 0 var(--app-stage-bottom, 0px);
  background: var(--el-bg-color-overlay);
  border-top: 1px solid var(--app-divider);
  box-shadow: 0 -2px 12px rgb(0 0 0 / 8%);
  /* 鍵盤打開時這一條留在鍵盤後面就好，所以讀手勢條，不讀 --app-bottom-inset */
  padding: 0 env(safe-area-inset-right, 0px) env(safe-area-inset-bottom) env(safe-area-inset-left, 0px);
}

.app-bottom-nav__details {
  flex: 1;
  min-width: 0;
}

/* 這一列的高度（控制項＋上下 8px）就是頁面底部留白的依據（main.css 的 has-bottom-nav-bar 讀同一個算式） */
.app-bottom-nav__bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: calc(var(--app-control-height) + 16px);
  padding: 0 12px;
  font-size: 1rem;
  cursor: pointer;
  list-style: none;
}

.app-bottom-nav__bar::-webkit-details-marker {
  display: none;
}

/* 手機打開時這一列是清單的標題列：標題跟清單每一列的字對齊（.rail-item 左邊 20px），× 靠右；目錄、頁名與前後頁收起來。
   跟著 open（toggle 事件之後）而不是 [open]：標題與 × 也是那時才畫，兩邊同一格換 */
@media not all and (min-width: 768px) {
  .app-bottom-nav--open .app-bottom-nav__bar {
    padding: 0 4px 0 20px;
  }

  .app-bottom-nav--open .app-bottom-nav__menu,
  .app-bottom-nav--open .app-bottom-nav__current,
  .app-bottom-nav--open .app-bottom-nav__steps {
    display: none;
  }
}

.app-bottom-nav__bar:focus-visible,
.app-bottom-nav__sheet:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

/* 「目錄」與前後頁：跟站上其他按鈕同一個高度與淡底（--app-control-height、--app-tonal；框是透明的，Windows 高對比畫得出來） */
.app-bottom-nav__menu,
.app-bottom-nav__step {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  height: var(--app-control-height);
  border: 1px solid transparent;
  border-radius: var(--el-border-radius-base);
  background: var(--app-tonal);
  color: var(--el-text-color-primary);
}

.app-bottom-nav__menu {
  gap: 6px;
  padding: 0 12px;
  font-weight: 600;
}

.app-bottom-nav__menu .el-icon,
.app-bottom-nav__step .el-icon {
  font-size: 1.25rem;
}

/* 截斷不換行：這一列不能長高 */
.app-bottom-nav__current,
.app-bottom-nav__title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-bottom-nav__current {
  font-weight: 600;
  text-align: center;
}

.app-bottom-nav__title {
  font-size: 1.0625rem;
  font-weight: 700;
}

.app-bottom-nav__close {
  flex: none;
  width: var(--app-control-height);
  height: var(--app-control-height);
  font-size: 1.25rem;
}

/* 平板卡片的 ×：手機的 × 是 summary 裡的圖示，整列就是開關 */
button.app-bottom-nav__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: var(--el-border-radius-base);
  background: none;
  color: inherit;
  cursor: pointer;
}

button.app-bottom-nav__close:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

/* 平板卡片的標題列，跟手機打開時的 summary 同一個樣子；手機不畫 */
.app-bottom-nav__panel-head {
  display: none;
  flex: none;
  align-items: center;
  gap: 8px;
  min-height: calc(var(--app-control-height) + 16px);
  padding: 0 4px 0 20px;
}

.app-bottom-nav__steps {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  min-height: calc(var(--app-control-height) + 16px);
  padding-right: 12px;
}

.app-bottom-nav__step {
  width: var(--app-control-height);
  text-decoration: none;
}

.app-bottom-nav__step:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

/* 走到頭：留著位置、畫淡，不能按（停用的元件不受 3:1 的限制） */
.app-bottom-nav__step--end {
  background: var(--app-tonal-disabled);
  color: var(--el-text-color-disabled);
}

@media (hover: hover) {
  .app-bottom-nav__bar:hover .app-bottom-nav__menu,
  a.app-bottom-nav__step:hover {
    background: var(--app-tonal-hover);
  }

  button.app-bottom-nav__close:hover {
    background: var(--el-fill-color-light);
  }
}

/* dvh：iOS Safari 的網址列會改變可視高度，vh 卡在最大值會讓清單跑到瀏覽器工具列下面 */
.app-bottom-nav__sheet {
  max-height: 60dvh;
  overflow-y: auto;
  /* 捲到清單盡頭時不接著捲後面的頁面 */
  overscroll-behavior: contain;
  border-top: 1px solid var(--app-divider);
}

/* 目前這頁那一列：側欄目前頁的樣子（.rail-item[aria-current]），但不是連結。底線只畫在頁名：畫在整列的話，旁邊的小字是 flex 子項，
   底線會傳下去，子項自己拿不掉 */
.app-bottom-nav__sheet .app-bottom-nav__here {
  flex-wrap: wrap;
  margin: 8px 0 0;
  cursor: default;
  text-decoration: none;
}

.app-bottom-nav__here-name {
  text-decoration: underline;
  text-underline-offset: 4px;
  text-decoration-thickness: 2px;
}

/* 小字放不下時整句換到下一行，不在詞中間斷（320 寬的「長期負債對淨流動資產比」曾把「資產與負債」拆成兩行） */
.app-bottom-nav__note {
  margin-left: auto;
  white-space: nowrap;
  font-size: 0.875rem;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

/* 目前這頁已經排在最上面，清單裡那一列不再畫一次。整個 <li> 一起藏（:has），它有分隔線時才不會留一條空線；不支援 :has 的瀏覽器
   至少藏掉連結。只藏 aria-current="page"：掛在某一項底下的頁（"true"，選股策略標在普通股篩選底下）那一項要留著才回得去 */
.app-bottom-nav__sheet--here :deep(a.rail-item[aria-current='page']) {
  display: none;
}

.app-bottom-nav__sheet--here :deep(li:has(> a.rail-item[aria-current='page'])) {
  display: none;
}

/* 768 寬以上打開時（設計頁的甲）：底部條不變、目錄畫成按下（寫在滑鼠移上去的規則後面，同一個權重時這條贏），清單是從目錄正上方長出來的
   卡片，跟浮動的側欄同一個樣子（AppNavRail 的 --centered）。卡片底邊離底部條 8px、左邊對齊目錄，最高到頁首下方 8px；標題列不動，
   清單在卡片裡捲。寬 20rem：放得下頁名和旁邊的小字，字放大時跟著變寬 */
@media (min-width: 768px) {
  /* 按下的樣子同按下的晶片、選中的分段：實心主色（2026-12-15 的丙） */
  .app-bottom-nav--open .app-bottom-nav__bar .app-bottom-nav__menu {
    border-color: var(--el-color-primary);
    background: var(--el-color-primary);
    color: var(--app-on-primary);
  }

  .app-bottom-nav__bar-head {
    display: none;
  }

  .app-bottom-nav__panel {
    position: absolute;
    bottom: calc(100% + 8px);
    left: calc(env(safe-area-inset-left, 0px) + 12px);
    display: flex;
    flex-direction: column;
    width: 20rem;
    max-height: min(40rem, calc(100dvh - var(--app-header-height) - var(--app-banner-height) - var(--app-bottom-nav-height) - 16px));
    overflow: hidden;
    border: 1px solid var(--el-card-border-color);
    border-radius: var(--el-card-border-radius);
    background: var(--el-card-bg-color);
    box-shadow: 0 8px 24px rgb(0 0 0 / 24%);
  }

  .app-bottom-nav__panel-head {
    display: flex;
  }

  .app-bottom-nav__sheet {
    flex: 1;
    min-height: 0;
    max-height: none;
  }
}

/* Windows 高對比：按下的實心主色被系統換掉，改畫系統的 Highlight（同 element-plus.css 的分段鈕、main.css 的晶片） */
@media (min-width: 768px) and (forced-colors: active) {
  .app-bottom-nav--open .app-bottom-nav__bar .app-bottom-nav__menu {
    forced-color-adjust: none;
    border-color: Highlight;
    background: Highlight;
    color: HighlightText;
  }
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
