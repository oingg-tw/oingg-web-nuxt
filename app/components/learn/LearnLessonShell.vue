<script setup lang="ts">
import { Close } from '@element-plus/icons-vue'
// 新手專區一堂課的外框（2026-12-04，設計畫布 v3）：上面是進度條與右上的 ✕（回新手專區），底下是這一個畫面（頁面自己排，上一步／下一步也是）。
// ✕ 在右上（2026-12-06，使用者：「為什麼關閉在左上？這樣用戶體驗會一致嗎？」）：照使用者 2026-09-23 的規則「左上用上一頁，右上才用關閉」，
// 全站對話框、底部面板、公告橫幅的 ✕ 也都在右上。原本照畫布 v3 放左上（學語言的 app 那樣），跟全站反過來
// 不用網站的頁首與側欄（頁面 layout: false）：一步一個畫面、手機不捲動（畫布的規則），讀者只看這一步。
// 電腦版照畫布 v2 的「電腦版的一步」：課名寫在左上，進度條自己一列，每一段底下寫那一步的名稱。
// current：第幾步，或開場、小結、小結之後「換成真的公司」那一頁（real，2026-12-05：進度條跟小結一樣是滿的）
const props = defineProps<{ lesson: LearnLesson, number: number, current: number | 'intro' | 'recap' | 'real' }>()
const after = computed(() => props.current === 'recap' || props.current === 'real')

const steps = computed(() => props.lesson.steps ?? [])
// 進度條分段：第 1 堂是整家店 5 步、每一股 2 步，兩段中間空一格
const segments = computed(() => {
  const groups: { label: string, index: number }[][] = []
  let index = 0
  for (const size of props.lesson.groups ?? [steps.value.length]) {
    groups.push(steps.value.slice(index, index + size).map((step, offset) => ({ label: step.label, index: index + offset })))
    index += size
  }
  return groups
})
const reached = (index: number) => after.value || (typeof props.current === 'number' && index < props.current)
const valueNow = computed(() => (after.value ? steps.value.length : typeof props.current === 'number' ? props.current : 0))
const valueText = computed(() => (props.current === 'real' ? '真的公司' : props.current === 'recap' ? '小結' : props.current === 'intro' ? `還沒開始，共 ${steps.value.length} 步` : `第 ${props.current} 步，共 ${steps.value.length} 步`))
const counter = computed(() => (props.current === 'intro' ? `第 ${props.number} 堂` : props.current === 'real' ? '真的公司' : props.current === 'recap' ? '小結' : `${props.current} / ${steps.value.length}`))
</script>

<template>
  <div class="learn-lesson">
    <header class="learn-lesson__bar">
      <p class="learn-lesson__name">第 {{ number }} 堂　{{ lesson.title }}</p>
      <div
        class="learn-lesson__progress"
        role="progressbar"
        aria-label="這堂課的進度"
        aria-valuemin="0"
        :aria-valuemax="steps.length"
        :aria-valuenow="valueNow"
        :aria-valuetext="valueText"
      >
        <span v-for="(group, groupIndex) in segments" :key="groupIndex" class="learn-lesson__group" :style="{ flex: group.length }">
          <span v-for="item in group" :key="item.index" class="learn-lesson__segment" :class="{ 'is-reached': reached(item.index), 'is-current': item.index + 1 === current }">
            <span class="learn-lesson__segment-label">{{ item.label }}</span>
          </span>
        </span>
      </div>
      <span class="learn-lesson__count" :aria-hidden="current === 'intro' ? undefined : 'true'">{{ counter }}</span>
      <NuxtLink to="/learn" class="learn-lesson__close" aria-label="回新手專區">
        <el-icon size="1.25rem"><Close /></el-icon>
      </NuxtLink>
    </header>
    <main id="learn-main" class="learn-lesson__main">
      <slot />
    </main>
  </div>
</template>

<style scoped>
/* Cookie 說明在的時候，網站在頁面底部留同樣高的空間（AppConsentBanner 的 body padding-bottom）：一步一個畫面要扣掉它，不然多出那一截要捲 */
.learn-lesson {
  display: flex;
  flex-direction: column;
  min-height: calc(100dvh - var(--app-consent-height, 0px));
  background: var(--el-bg-color-page);
  color: var(--el-text-color-primary);
}

.learn-lesson__bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: env(safe-area-inset-top, 0px) 4px 0 16px;
  min-height: 56px;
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

/* 課名只在電腦版：手機的一列放不下，開場頁的計數已經寫「第 1 堂」 */
.learn-lesson__name {
  display: none;
  margin: 0;
  font-weight: 700;
}

.learn-lesson__progress {
  display: flex;
  flex: 1;
  gap: 12px;
  min-width: 0;
}

.learn-lesson__group {
  display: flex;
  gap: 4px;
}

.learn-lesson__segment {
  flex: 1;
  height: 6px;
  border-radius: 3px;
  background: var(--app-track-bg);
}

.learn-lesson__segment.is-reached {
  background: var(--el-color-primary);
}

/* 名稱只在電腦版畫在線段底下；手機只有線段 */
.learn-lesson__segment-label {
  display: none;
}

.learn-lesson__count {
  flex: none;
  margin-left: auto;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.learn-lesson__main {
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  padding: 8px 16px 0;
  box-sizing: border-box;
}

@media (min-width: 768px) {
  /* 頂列跟內容同一欄寬（2026-12-06 方案 A，使用者：「我電腦版新手專區的閱讀體感是視覺上的不平衡」，設計
     https://claude.ai/artifact/EEqt7u5RThixG1tTHbsYHW）：原本課名貼螢幕最左、✕ 貼最右，內容卻是置中的一欄。
     第一列課名與 ✕，進度條自己一列 */
  .learn-lesson__bar {
    flex-wrap: wrap;
    width: 100%;
    max-width: 1040px;
    margin: 0 auto;
    padding: 16px 32px 0;
    box-sizing: border-box;
    column-gap: 16px;
  }

  /* ✕ 在第一列的最右邊；按鈕 44px、圖示在中間，往外推 12px，圖示的右緣才對齊內容欄 */
  .learn-lesson__close {
    margin-left: auto;
    margin-right: -12px;
  }

  .learn-lesson__name {
    display: block;
  }

  /* 進度條自己一列、跟內容同寬：不設最大寬度，不然 1440 寬時它塞得進第一列、跟課名排在一起 */
  .learn-lesson__progress {
    order: 3;
    flex-basis: 100%;
    margin: 4px 0 0;
    gap: 16px;
  }

  .learn-lesson__group {
    gap: 8px;
  }

  .learn-lesson__segment {
    position: relative;
    margin-bottom: 28px;
  }

  .learn-lesson__segment-label {
    display: block;
    position: absolute;
    top: 14px;
    left: 0;
    right: 0;
    overflow: hidden;
    color: var(--el-text-color-secondary);
    font-size: 0.8125rem;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .learn-lesson__segment.is-current .learn-lesson__segment-label {
    color: var(--el-color-primary-dark-2);
    font-weight: 700;
  }

  .learn-lesson__count {
    display: none;
  }

  /* 內容靠上（方案 A）：原本垂直置中，1440×900 上下各空約 200px，一欄浮在畫面中間 */
  .learn-lesson__main {
    max-width: 1040px;
    justify-content: flex-start;
    padding: 40px 32px 48px;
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
.learn-screen__sentence {
  margin: 0;
  font-size: 1rem;
  line-height: 1.7;
  text-wrap: pretty;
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
  min-height: 48px;
  margin: 0;
  font-size: 1rem;
}

.learn-nav__prev {
  flex: none;
  width: 6.5rem;
}

.learn-nav__next {
  flex: 1;
}

.learn-nav--stack {
  flex-direction: column;
  align-items: stretch;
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
