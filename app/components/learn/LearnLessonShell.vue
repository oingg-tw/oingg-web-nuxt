<script setup lang="ts">
import { Close } from '@element-plus/icons-vue'
// 新手專區一堂課的外框（2026-12-04，設計畫布 v3）：課程自己的一層，不用網站的頁首、側欄、底部列與頁尾（版面 bare）。上面一條課程列，
// 底下是這一個畫面（頁面自己排，上一步／下一步也是）。
// 2026-12-06 改用網站的版面（使用者：「新手專區 回到網站的版面」），2026-12-07 又回到自己這一層：使用者「我有點想反悔了，如果站在減少雜訊的
// 部分，當初的圖層設計沿用到電腦版，就也不會有什麼留白問題。頂多讓圖層變窄就好，仍是視覺置中的」，看過設計
// https://claude.ai/artifact/CLKfPAToBX9jCAJbdh4BeG 選方案 C（「按照建議改動」）：電腦上是置中的 1140px 容器（使用者給的電腦版設計指南
// 建議內容網站 1140～1320px），標題在上、圖左字右；手機同 12-06 以前的圖層。照手機那樣排成一欄（方案 B）在電腦字級下一步要 787～903px，
// 1280×720、1536×864 的筆電放不下，指南也說那是「內容分散」。
// 課程列一列（設計的方案 C）：電腦是課名、這堂課的每一步、✕；手機是每一步、計數、✕。✕ 在右上（2026-12-06，使用者：「為什麼關閉在左上？」，
// 照他 2026-09-23 的規則「左上用上一頁，右上才用關閉」），回新手專區。每一段都是連結，按了到那一步（滑鼠停著顯示名稱）：側欄拿掉以後，
// 換步改在這裡，換堂按 ✕ 回新手專區。課程列跟內容同一個容器（2026-12-06 方案 A：課名貼螢幕最左、✕ 貼最右，看起來不平衡）
// current：第幾步，或開場、小結、小結之後「換成真的公司」那一頁（real：線段跟小結一樣全滿）
const props = defineProps<{ lesson: LearnLesson, number: number, current: number | 'intro' | 'recap' | 'real' }>()
const after = computed(() => props.current === 'recap' || props.current === 'real')

// 每一步一段；第 1 堂是整家店 5 步、每一股 2 步，第二段的第一步前面多空一格
const items = computed(() => {
  const steps = props.lesson.steps ?? []
  const starts = new Set((props.lesson.groups ?? []).slice(0, -1).reduce<number[]>((list, size) => [...list, (list.at(-1) ?? 0) + size], []))
  return steps.map((step, index) => ({ index, label: step.label, groupStart: starts.has(index), path: learnLessonPath(props.lesson.slug, index + 1) }))
})
const reached = (index: number) => after.value || (typeof props.current === 'number' && index < props.current)
const counter = computed(() => (props.current === 'intro' ? `第 ${props.number} 堂` : props.current === 'real' ? '真的公司' : props.current === 'recap' ? '小結' : `${props.current} / ${items.value.length}`))
</script>

<template>
  <div class="learn-lesson">
    <header class="learn-lesson__bar">
      <div class="learn-lesson__bar-inner">
        <p class="learn-lesson__name">第 {{ number }} 堂　{{ current === 'real' ? '換成真的公司' : lesson.title }}</p>
        <nav class="learn-lesson__steps" aria-label="這堂課的每一步">
          <ol class="learn-lesson__progress">
            <li v-for="item in items" :key="item.index" class="learn-lesson__item" :class="{ 'is-group-start': item.groupStart }">
              <NuxtLink
                :to="item.path"
                :title="item.label"
                class="learn-lesson__segment"
                :class="{ 'is-reached': reached(item.index) }"
                :aria-current="item.index + 1 === current ? 'step' : undefined"
              >
                <span class="learn-lesson__segment-label">{{ item.label }}</span>
              </NuxtLink>
            </li>
          </ol>
        </nav>
        <div class="learn-lesson__end">
          <span class="learn-lesson__count" :class="{ 'learn-lesson__count--intro': current === 'intro' }">{{ counter }}</span>
          <NuxtLink to="/learn" class="learn-lesson__close" aria-label="回新手專區">
            <el-icon size="1.25rem"><Close /></el-icon>
          </NuxtLink>
        </div>
      </div>
    </header>
    <main id="learn-main" class="learn-lesson__main">
      <slot />
    </main>
  </div>
</template>

<style scoped>
/* 整個畫面一層。Cookie 說明在的時候，網站在頁面底部留同樣高的空間（AppConsentBanner 的 body padding-bottom）：一步一個畫面要扣掉它，
   不然多出那一截要捲 */
.learn-lesson {
  display: flex;
  flex-direction: column;
  min-height: calc(100dvh - var(--app-consent-height, 0px));
  background: var(--el-bg-color-page);
  color: var(--el-text-color-primary);
}

.learn-lesson__bar {
  border-bottom: 1px solid var(--app-divider);
  background: var(--el-bg-color);
}

.learn-lesson__bar-inner {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: env(safe-area-inset-top, 0px) max(4px, env(safe-area-inset-right, 0px)) 0 max(16px, env(safe-area-inset-left, 0px));
  box-sizing: border-box;
}

/* 課名只在電腦版：手機的一列放不下，開場頁的計數已經寫「第 1 堂」 */
.learn-lesson__name {
  display: none;
  margin: 0;
  font-weight: 700;
}

.learn-lesson__steps {
  flex: 1;
  min-width: 0;
}

.learn-lesson__progress {
  display: flex;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.learn-lesson__item {
  flex: 1;
  min-width: 0;
}

.learn-lesson__item.is-group-start {
  margin-left: 8px;
}

/* 一段是一個連結：看得到的線 6px，按得到的高度 24px（WCAG 2.5.8） */
.learn-lesson__segment {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 24px;
  border-radius: 3px;
  color: var(--el-text-color-secondary);
  text-decoration: none;
}

.learn-lesson__segment::before {
  content: '';
  height: 6px;
  border-radius: 3px;
  background: var(--app-track-bg);
}

.learn-lesson__segment.is-reached::before {
  background: var(--el-color-primary);
}

/* Windows 高對比：線是底色畫的，系統換掉以後整排步驟都不見（2026-12-15）。沒走到的畫 GrayText、走到的畫 Highlight */
@media (forced-colors: active) {
  .learn-lesson__segment::before {
    forced-color-adjust: none;
    background: GrayText;
  }

  .learn-lesson__segment.is-reached::before {
    background: Highlight;
  }
}

.learn-lesson__segment:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

/* 名稱只給讀屏器（連結的名字）；看得到的人滑鼠停著看 title */
.learn-lesson__segment-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* 計數與 ✕ */
.learn-lesson__end {
  display: flex;
  flex: none;
  align-items: center;
  gap: 10px;
}

.learn-lesson__count {
  flex: none;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.learn-lesson__close {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: var(--el-border-radius-base);
  color: var(--el-text-color-primary);
}

.learn-lesson__close:hover {
  color: var(--el-color-primary);
}

.learn-lesson__close:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.learn-lesson__main {
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  padding: 8px max(16px, env(safe-area-inset-right, 0px)) 0 max(16px, env(safe-area-inset-left, 0px));
  box-sizing: border-box;
}

/* 電腦：課程列與內容是同一個置中的容器，1140px 加兩邊 32px（✕ 那一邊 20px：44px 的按鈕圖示在中間，圖示右緣才對齊內容）。
   課程列一列三格：課名靠左、每一步置中、計數與 ✕ 靠右 */
@media (min-width: 768px) {
  .learn-lesson__bar-inner {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    max-width: calc(1140px + 64px);
    margin: 0 auto;
    padding: env(safe-area-inset-top, 0px) 20px 0 32px;
    column-gap: 24px;
  }

  .learn-lesson__name {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .learn-lesson__item {
    flex: none;
    width: 40px;
  }

  .learn-lesson__end {
    justify-self: end;
  }

  /* 開場的「第 1 堂」：電腦的課名已經寫了 */
  .learn-lesson__count--intro {
    display: none;
  }

  .learn-lesson__main {
    max-width: calc(1140px + 64px);
    padding: 24px 32px 40px;
  }
}
</style>

<!-- 外框裡每一個畫面共用的字與按鈕（不加 scoped：畫面是放進 slot 的內容，帶的是頁面自己的 scope）。課程的每一步、小結，
     以及小結之後「換成真的公司」那一頁都用這幾個 class -->
<style>
/* 標題只在標點後換行（「一股 40 元，跟每股／盈餘」拆開了一個詞），一行塞不下的長詞才從字中間斷 */
.learn-screen__title {
  margin: 0;
  font-size: 1.375rem;
  line-height: 1.4;
  font-weight: 700;
  text-wrap: balance;
  word-break: keep-all;
  overflow-wrap: anywhere;
}

/* 最後一行不只剩一兩個字（「多了三分之／一。」） */
/* 句子裡的換行照樣換（第 1 堂第 6 步的①②各一行） */
.learn-screen__sentence {
  margin: 0;
  font-size: 1rem;
  line-height: 1.7;
  white-space: pre-line;
  text-wrap: pretty;
}

/* 標題。在哪一步看課程列（2026-12-06～07 用網站版面時是側欄、麵包屑與底部列） */
.learn-screen__head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

/* 上一步／下一步：手機貼在畫面底部（內容短時靠 margin-top: auto 推到底，長時 sticky 跟著畫面），底下留給 home indicator 與鍵盤；
   Cookie 說明在的時候停在它上面（同全站貼底的元件，--app-consent-height），不然按鈕被蓋住 */
.learn-nav {
  position: sticky;
  bottom: var(--app-consent-height, 0px);
  display: flex;
  gap: 8px;
  margin: auto -16px 0;
  padding: 12px 16px calc(16px + var(--app-bottom-inset));
  background: var(--el-bg-color-page);
}

.learn-nav .el-button {
  height: auto;
  min-height: var(--app-control-height);
  margin: 0;
  font-size: 1rem;
}

.learn-nav__prev {
  flex: none;
  width: 6.5rem;
}

/* 「下一堂：會不會用錢賺錢？」在 360 寬放不下一行：只在冒號後面折（頁面在那裡放 <wbr>），不從詞中間斷開 */
.learn-nav__next {
  flex: 1;
  min-width: 0;
  line-height: 1.3;
  white-space: normal;
  word-break: keep-all;
}

/* 小結：上一步、下一堂一列，「用一家真的公司看這些數字」自己一行在底下（2026-12-07 補上一步，使用者：「到了看小結以後 似乎沒有按鈕回去？」） */
.learn-nav--wrap {
  flex-wrap: wrap;
}

.learn-nav--wrap .learn-nav__link {
  flex-basis: 100%;
}

.learn-nav__link {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  color: var(--el-color-primary-dark-2);
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (min-width: 768px) {
  .learn-screen__title {
    font-size: 2rem;
  }

  .learn-screen__sentence {
    font-size: 1.0625rem;
  }

  .learn-nav {
    position: static;
    margin: 12px 0 0;
    padding: 0;
    background: none;
  }
}
</style>
