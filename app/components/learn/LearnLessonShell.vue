<script setup lang="ts">
// 新手專區一堂課的外框（2026-12-04，設計畫布 v3）：側欄是這一堂的路線，底下是這一個畫面（頁面自己排，上一步／下一步也是）。
// 網站的版面（2026-12-06，使用者：「新手專區 回到網站的版面」）：原本照畫布 v3 學語言的 app 那樣自己一層，不用網站的頁首與側欄，
// 上面一條進度條、右上一個 ✕。理由是讀者只看這一步、手機少了頁首和底部列才塞得進一個畫面；電腦上兩個理由都不成立，一直在補洞
//（12-05「仍是呈現手機版本」、12-06 的不平衡、✕ 放哪、離開時跳一下）。現在跟網站其他頁一樣有頁首與側欄：側欄列新手專區，再列
// 這一堂的開場、每一步、小結與真的公司，目前那一個標起來，取代原本的進度條；手機的「其他頁面」是同一份清單。
// current：第幾步，或開場、小結、小結之後「換成真的公司」那一頁（real）
const props = defineProps<{ lesson: LearnLesson, number: number, current: number | 'intro' | 'recap' | 'real' }>()
const items = computed(() => {
  const steps = props.lesson.steps ?? []
  // 第 1 堂分兩段（整家店 5 步、每一股 2 步）：後面那段的第一步上面畫一條分隔線，同原本進度條中間空的那一格
  const groupStarts = new Set((props.lesson.groups ?? []).slice(0, -1).reduce<number[]>((starts, size) => [...starts, (starts.at(-1) ?? 0) + size], []))
  const real = props.lesson.recap?.realRows ? learnRealPath(props.lesson.slug) : props.lesson.recap?.realCompany
  return [
    { label: '新手專區', to: '/learn' },
    { label: '開場', to: learnLessonPath(props.lesson.slug), heading: `第 ${props.number} 堂　${props.lesson.title}` },
    ...steps.map((step, index) => ({ label: step.label, to: learnLessonPath(props.lesson.slug, index + 1), divided: groupStarts.has(index) })),
    { label: '小結', to: learnLessonPath(props.lesson.slug, 'recap') },
    ...(real ? [{ label: '真的公司', to: real }] : [])
  ]
})
// 對照頁換了公司（/real/2412），網址就不是清單上那一個（/real/2330），照樣標成目前位置
const activeTo = computed(() => (props.current === 'real' ? learnRealPath(props.lesson.slug) : undefined))
// 手機的底部列「目前：毛利率・2/7」：手機的內容區不寫「第 2 步，共 7 步」那一行（加了網站頁首與底部列，最長的幾步要省回這一行才是一個畫面）
const detail = computed(() => (typeof props.current === 'number' ? `${props.current}/${props.lesson.steps?.length ?? 0}` : `第 ${props.number} 堂`))
</script>

<template>
  <div class="learn-lesson">
    <SharedSectionNav label="新手專區" :items="items" :active-to="activeTo" :current-detail="detail" />
    <slot />
  </div>
</template>

<style scoped>
/* 手機：頁首與底部列之間撐滿（版面上面留了頁首＋橫幅＋16px），上一步／下一步停在畫面底部，同原本的一步一個畫面。
   Cookie 說明在的時候也扣掉它 */
.learn-lesson {
  display: flex;
  flex-direction: column;
  max-width: 560px;
  min-height: calc(100dvh - var(--app-header-height) - var(--app-banner-height) - 16px - var(--app-bottom-nav-height, 0px) - var(--app-consent-height, 0px));
  margin: 0 auto;
}

/* 電腦：從側欄旁邊開始，一欄最寬 1040px；內容靠上 */
@media (min-width: 768px) {
  .learn-lesson {
    max-width: 1040px;
    min-height: 0;
    margin: 0;
    padding: 8px 0 48px;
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

/* 第幾步、第幾堂：電腦寫在標題上面一行；手機寫在底部列（「目前：毛利率・2/7」，外框的 detail），原本看頂上的進度條 */
.learn-screen__head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.learn-screen__count {
  display: none;
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

/* 上一步／下一步：手機貼在畫面底部（內容短時靠 margin-top: auto 推到底，長時 sticky 跟著畫面），停在網站的底部列上方；底下留給 home indicator 與鍵盤；
   Cookie 說明在的時候停在它上面（同全站貼底的元件，--app-consent-height），不然按鈕被蓋住 */
.learn-nav {
  position: sticky;
  bottom: calc(var(--app-bottom-nav-height, 0px) + var(--app-consent-height, 0px));
  display: flex;
  gap: 8px;
  margin: auto -16px 0;
  padding: 12px 16px;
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

  .learn-screen__count {
    display: block;
  }
}
</style>
