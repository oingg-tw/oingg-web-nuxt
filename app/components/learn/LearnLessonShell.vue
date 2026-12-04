<script setup lang="ts">
import { Close } from '@element-plus/icons-vue'
// 新手專區一堂課的外框（2026-12-04，設計畫布 v3）：上面 ✕ 回新手專區與進度條，底下是這一個畫面（頁面自己排，上一步／下一步也是）。
// 不用網站的頁首與側欄（頁面 layout: false）：一步一個畫面、手機不捲動（畫布的規則），讀者只看這一步。
// 電腦版照畫布 v2 的「電腦版的一步」：課名寫在左上，進度條自己一列，每一段底下寫那一步的名稱。
const props = defineProps<{ lesson: LearnLesson, number: number, current: number | 'intro' | 'recap' }>()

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
const reached = (index: number) => props.current === 'recap' || (typeof props.current === 'number' && index < props.current)
const valueNow = computed(() => (props.current === 'recap' ? steps.value.length : typeof props.current === 'number' ? props.current : 0))
const valueText = computed(() => (props.current === 'recap' ? '小結' : props.current === 'intro' ? `還沒開始，共 ${steps.value.length} 步` : `第 ${props.current} 步，共 ${steps.value.length} 步`))
const counter = computed(() => (props.current === 'intro' ? `第 ${props.number} 堂` : props.current === 'recap' ? '小結' : `${props.current} / ${steps.value.length}`))
</script>

<template>
  <div class="learn-lesson">
    <header class="learn-lesson__bar">
      <NuxtLink to="/learn" class="learn-lesson__close" aria-label="回新手專區">
        <el-icon size="1.25rem"><Close /></el-icon>
      </NuxtLink>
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
  padding: env(safe-area-inset-top, 0px) 16px 0 4px;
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
  .learn-lesson__bar {
    flex-wrap: wrap;
    padding: 12px 24px 0 12px;
    column-gap: 16px;
  }

  .learn-lesson__name {
    display: block;
  }

  /* 進度條自己一列，置中，跟內容同寬 */
  .learn-lesson__progress {
    order: 3;
    flex-basis: 100%;
    max-width: 960px;
    margin: 12px auto 0;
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

  .learn-lesson__main {
    max-width: 1040px;
    justify-content: center;
    padding: 24px 32px 48px;
  }
}
</style>
