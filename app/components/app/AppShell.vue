<script setup lang="ts">
// 網站外框，兩個版面（layouts/default.vue、landing.vue）共用：跳轉連結、頁首、會滑動的舞台、選單與搜尋兩個滑層。版面自己只寫 <main>
// 與頁尾。2026-12-15 以前兩個版面各寫一份，外框的修改有一半要兩邊都改。
//
// 手機與桌面的頁首都在同一棵 DOM 裡，由 CSS 決定顯示哪一個（2026-09-19，使用者：「合成單一 layout, mobile first, 用 css 切換根治」）：
// 伺服器不知道螢幕多寬，照寬度畫不同的標籤會在接手時整個換掉、焦點掉到 <body>、內容跳動。藏起來的那一個是 display: none，不在
// Tab 順序與無障礙樹裡；useHeaderHeightMeasure 略過它的 0px，--app-header-height 永遠來自看得到的那個。

// 手機版的兩個全螢幕滑層（2026-09-23，AppSlideLayer.vue、useSlideLayer.ts）。要跟舞台並列，不能放進頁首：手機頁首有 backdrop-filter，
// 會變成 position: fixed 後代的定位基準，滑層會被關在頁首那一條裡
const { openLayer, stageClass, clipShell, close, endSliding } = useSlideLayer()
// 總經的頁面是另一個網站：自己的頁首，沒有選單與搜尋兩個滑層（MacroSiteHeader）
const route = useRoute()
const macroSite = computed(() => isMacroPath(route.path))
// 滑動中舞台帶著 transform，固定的頁首、公告列、底部列改以舞台為準，排在整頁的頂端與底端——捲過的頁面就在畫面外，動畫結束才跳回來
// （2026-11-10，使用者：「手機版本 功能選單 回上一步以後 MENU有跳動的情形」）。開始滑的那一刻量好舞台離畫面上緣、下緣多遠，那幾條自己
// 用 translate 補回去（var(--app-stage-top／-bottom, 0px)）；圖層開著時頁面不能捲，所以量一次就對
const stageRef = ref<HTMLElement | null>(null)
const stageStyle = computed(() => {
  if (!stageClass.value || !stageRef.value) return undefined
  const rect = stageRef.value.getBoundingClientRect()
  return { '--app-stage-top': `${-rect.top}px`, '--app-stage-bottom': `${window.innerHeight - rect.bottom}px` }
})
</script>

<template>
  <div class="app-shell" :class="{ 'app-shell--layer-open': clipShell }">
    <!-- 快速鍵（說明在 /sitemap）：跳至主要內容 Alt+C、左側功能區塊 Alt+L、跳至頁尾 Alt+Z；Alt+S 由 AppHeaderMenu 的搜尋框接管。都用 main.css 的
         .skip-link（有焦點才出現），包在有名字的 <nav> 裡，才屬於一個地標 -->
    <nav aria-label="快速跳轉">
      <a href="#main-content" class="skip-link" accesskey="c" title="中央內容區塊">跳至主要內容</a>
      <!-- 只在頁面真的有側欄、而且是桌面版面時出現（CSS :has，見下方樣式）。2026-10-18 從 AppNavRail 裡面搬來：放在側欄裡時要 Tab 過整個頁首
           才到，到了也已經在側欄門口，而且從側欄頂端冒出來蓋住第一項 -->
      <a href="#app-nav-rail-scroll" class="skip-link app-shell__skip-rail" accesskey="l" title="左側功能區塊">跳至左側功能區塊</a>
      <NuxtLink to="/appearance" class="skip-link">外觀設定</NuxtLink>
      <a href="#app-footer" class="skip-link" accesskey="z" title="下方功能區塊">跳至頁尾</a>
    </nav>

    <!-- 滑層打開時整個畫面一起滑走：兩個頁首、頁面、頁尾。打開時 inert，Tab 才不會走進後面的頁面 -->
    <div ref="stageRef" class="app-shell__stage" :class="stageClass" :style="stageStyle" :inert="!!openLayer" @transitionend.self="endSliding">
      <!-- hydrate-on-visible（2026-10-16，DEV 的 Lighthouse 手機分數）：伺服器照樣輸出兩份 HTML，但只有看得到的那份接手——被 CSS 藏起來的那份
           不跑元件程式，手機上也就不會為桌機頁首的搜尋框抓股票目錄。換寬度讓它出現時才接手。
           UserMenuButton 等自己接手（mounted）才換成登入後的樣子，延後接手時第一次渲染仍跟伺服器一樣（2026-10-21） -->
      <MacroSiteHeader v-if="macroSite" />
      <template v-else>
        <LazyAppMobileHeader hydrate-on-visible class="app-shell__header-mobile" />
        <LazyAppHeaderMenu hydrate-on-visible class="app-shell__header-desktop" />
      </template>
      <!-- 版面的 <main> 與頁尾。頁尾跟著頁面一起接手，不用 hydrate-on-visible（2026-11-07）：它的連結會標目前頁面，捲到才接手的話，站內
           換過頁之後才接手的那一刻，伺服器畫的是第一頁的標記，水合對不上，正式版也不會改回來 -->
      <slot />
    </div>

    <!-- 選單的按鈕在左上，從左邊進來；搜尋同理從右邊。兩層一直在標籤裡，裡面的連結才會在伺服器 HTML 裡。
         不能用 hydrate-on-visible：用位移藏在畫面左右兩側，剛好貼著畫面邊緣，IntersectionObserver 把貼邊也算成看得到，一載入就接手了
         （2026-10-16 量到：搜尋層因此在手機上照樣抓股票目錄）。選單層用 hydrate-on-idle（閒下來就接手）而不是打開才接手：裡面的 UserMenuButton
         隨登入狀態變，沒接手前一直是伺服器輸出的「登入」——已登入的人打開選單會先看到「登入」、等接手後才換成頭像（2026-10-16 登入版的
         無障礙檢查在 375 抓到）。搜尋層跟登入狀態無關、一接手就抓股票目錄，維持打開才接手 -->
    <template v-if="!macroSite">
      <AppSlideLayer side="left" label="功能選單" :open="openLayer === 'menu'" @close="close">
        <LazyAppFeatureMenu hydrate-on-idle />
      </AppSlideLayer>
      <AppSlideLayer side="right" label="搜尋股票" :open="openLayer === 'search'" focus-input @close="close">
        <LazyLandingStockSearch :hydrate-when="openLayer === 'search'" in-layer />
      </AppSlideLayer>
    </template>
  </div>
</template>

<style scoped>
/* NO SIDEWAYS SCROLL WHILE THE STAGE IS PUSHED（2026-09-23, reported:「反覆點選功能選單與上一頁
   按鈕，畫面就會卡住。並跑出橫向的scrollbar」）.
   Both symptoms are one cause. A transformed element still contributes to scrollable overflow, so
   translating the stage a full viewport sideways doubles the document's width — measured at 390px
   wide, scrollWidth became 750. That is the scrollbar. The freeze is the same thing one step later:
   the reader scrolls right（measured: scrollX reaching 312）, sees the blank area the stage used to
   occupy, and the scroll position survives the layer closing — so the page looks stuck with its
   content shifted away.
   `clip` rather than `hidden`: it suppresses the overflow without making this element a scroll
   container, which would change how `position: sticky` and fragment links behave inside it.
   Only while a layer is open — plus the moment the page takes to slide back (useSlideLayer's clipShell;
   dropping it on close let the 選單 layer's right-pushed stage flash a horizontal scrollbar, 2026-10-20) —
   so nothing on a normal page can be clipped by it. */
.app-shell--layer-open {
  overflow-x: clip;
}

/* THE SLIDING STAGE（2026-09-23）. It carries no transform at rest, and that is the whole trick
   rather than an omission: a transform here re-anchors every `position: fixed` descendant — both
   headers and the stock pages' bottom sheet — to this box instead of the viewport. While the
   screen is travelling that is exactly what we want, since the chrome should move with the page.
   At rest it would be a bug: the stage is taller than the viewport, so a "fixed" header would
   scroll away with the document.

   Keeping the transform on a class that only exists while the screen slides means the resting
   computed value is `transform: none`, which creates no containing block. While it slides, the
   fixed chrome reads --app-stage-top／--app-stage-bottom (stageStyle above) to stay on the
   screen's edges. Closing slides back to `is-settling`, translateX(0), and only at the stage's
   transitionend does the class go, together with those two variables — so the chrome changes
   anchor in the same frame and doesn't move (2026-11-10:「功能選單 回上一步以後 MENU有跳動」).

   `will-change: transform` must never be added here. It would pin the containing block
   permanently and bring back precisely the bug this arrangement avoids. */
/* 過渡只掛在滑動的 class 上：拿掉 is-settling 時 translateX(0) → none 不能再跑 0.22 秒，否則那段時間舞台還帶著 transform、頁首卻已經沒有補位 */
.app-shell__stage:is(.is-pushed-left, .is-pushed-right, .is-settling) {
  transition: transform 0.22s ease;
}

.app-shell__stage.is-pushed-left {
  transform: translateX(-100%);
}

.app-shell__stage.is-pushed-right {
  transform: translateX(100%);
}

.app-shell__stage.is-settling {
  transform: translateX(0);
}

/* 手機與平板：桌面頁首不顯示。`.app-shell .x`（0,3,0）才蓋得過頁首元件自己根元素的 display（0,2,0），不靠樣式表的先後 */
.app-shell .app-shell__header-desktop {
  display: none;
}

/* 側欄只有桌面版面才顯示（AppNavRail），沒有側欄的頁面與手機都不該有這個跳轉連結：display:none 也把它移出 Tab 順序 */
.app-shell .app-shell__skip-rail {
  display: none;
}

/* 桌面版面的條件，說明見 layouts/default.vue 的同一條查詢 */
@media (min-width: 1280px), (min-width: 1024px) and (orientation: landscape) {
  .app-shell .app-shell__header-desktop {
    display: flex;
  }

  .app-shell .app-shell__header-mobile {
    display: none;
  }

  .app-shell:has(#app-nav-rail-scroll) .app-shell__skip-rail {
    display: block;
  }
}
</style>
