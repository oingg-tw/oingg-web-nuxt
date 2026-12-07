<script setup lang="ts">
// 新手專區一堂課的外框（2026-12-04，設計畫布 v3）：新手專區的側欄（LearnNav），底下是這一個畫面（頁面自己排，上一步／下一步也是）。
// 網站的版面（2026-12-06，使用者：「新手專區 回到網站的版面」）：原本照畫布 v3 學語言的 app 那樣自己一層，不用網站的頁首與側欄，
// 上面一條進度條、右上一個 ✕。理由是讀者只看這一步、手機少了頁首和底部列才塞得進一個畫面；電腦上兩個理由都不成立，一直在補洞
//（12-05「仍是呈現手機版本」、12-06 的不平衡、✕ 放哪、離開時跳一下）。現在跟網站其他頁一樣有頁首與側欄；側欄列七堂課，正在上的那一堂
// 展開它的每一步，取代原本的進度條（同一天，使用者：「不管切到哪一堂。左邊sidebar都要顯示第一到第七堂」）
// current：第幾步，或開場、小結、小結之後「換成真的公司」那一頁（real）。側欄自己看網址，這裡只給頁面用
defineProps<{ lesson: LearnLesson, number: number, current: number | 'intro' | 'recap' | 'real' }>()
</script>

<template>
  <div class="learn-lesson">
    <LearnNav />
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

/* 電腦：跟其他頁一樣用滿內容區，內容靠上（2026-12-07 拿掉 1040px 上限：靠左排的 1040px 在寬螢幕右邊空一大塊，使用者：「learn/lessons/earnings/2 整頁是不是都靠左了？右邊不知道為什麼有多出空白」） */
@media (min-width: 768px) {
  .learn-lesson {
    max-width: none;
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

/* 標題與麵包屑（電腦）。在哪一步：電腦看側欄與麵包屑，手機看底部列（「目前：毛利率・2/7」，外框的 detail），原本看頂上的進度條 */
.learn-screen__head {
  display: flex;
  flex-direction: column;
  gap: 4px;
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
}
</style>
