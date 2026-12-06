<script setup lang="ts">
// The ONE app-shell layout (2026-09-19), replacing layouts/desktop.vue + layouts/mobile.vue —
// per direct decision（「合成單一 layout, mobile first, 用 css 切換根治」）. Those two layouts were
// picked in app.vue from a cookie-seeded `isWide`, and a visitor with no cookie (every crawler,
// every first visit, Googlebot desktop included) was server-rendered with the MOBILE shell and
// then, once hydration finished and matchMedia had a say, swapped to the desktop shell: the whole
// `div.app-shell` was replaced, the page component re-mounted, focus fell to <body> and the
// content moved (~130px on 公司健檢, a real CLS hit) — measured live on 2026-09-19 while
// verifying the stock-page redesign. Now both shells' chrome is in ONE DOM tree on every width
// and CSS media queries decide what shows: no viewport-dependent markup, so SSR can never
// disagree with the client and nothing ever re-mounts on hydration.
//
// Mobile-first: the base rules are the phone layout (mobile header, floating 功能選單 button);
// the desktop shell condition below (1280px, or 1024px in landscape) turns on the desktop header
// and gives the content its rail-width padding. The hidden
// header is `display: none`, so it is out of the accessibility tree and the tab order as well as
// out of sight; the two headers therefore never both expose a banner landmark.
// useHeaderHeightMeasure ignores a hidden header's 0px so --app-header-height always comes from
// the visible one.
//
// No rail element mounted here any more (was AppPinnedSidebar, deleted 2026-09-21 — see
// StockPageNav.vue's own top comment for the full story). This layout still reserves the rail's
// own WIDTH unconditionally, on every page, via --app-sidebar-width below — that reservation is
// independent of whether any element actually occupies it, so it stays exactly as it was even
// though nothing here renders into it any more. The one current consumer of that space,
// StockPageNav.vue, now renders its own position:fixed rail directly wherever it mounts (inside a
// stock page's own body, not this layout), so a stock page's content still lines up with every
// other page's the same padding-left already gives them.
//
// Landmark structure (axe `region` / `landmark-*` rules, 2026-09-19): skip links live in a
// labelled <nav>; each header is a <header>; the page is the single <main>; and SharedFooter
// (contentinfo) sits OUTSIDE <main> in its own wrapper that mirrors <main>'s horizontal padding so
// the two still line up edge to edge. A stock page's own rail is its own <aside> too — see
// StockPageNav.vue — just no longer one this layout mounts or knows about.
const contentWidthMode = useContentWidthMode()
const centered = computed(() => contentWidthMode.value === 'centered')
// 資料頁（2026-12-06，使用者選方案 B，設計 https://claude.ai/artifact/A25Vap8xKGfsRc79zivSyL）：手機上卡片貼齊螢幕兩側，規則在 main.css 的卡片那一段。
// 帳號、外觀設定、新手專區、網站導覽這類頁面不在清單裡，卡片照舊（像 iOS 設定的分組）。新的資料頁區段要加進這裡
const route = useRoute()
const DATA_SECTIONS = /^\/(business-groups|stock|etf|preferred|reit|industry|industries|rank|market|macro|calendar|screener|watchlist|holdings|today|share)(\/|$)/
const bleed = computed(() => DATA_SECTIONS.test(route.path))

// 手機版的兩個全螢幕滑層（2026-09-23）— see AppSlideLayer.vue and useSlideLayer.ts. Mounted here
// rather than inside either header because a layer must be a SIBLING of the sliding stage: the
// mobile header carries a backdrop-filter, and that creates a containing block for `position:
// fixed` descendants, which once trapped a dialog's overlay inside the header's own 65px box
// (AppMobileHeader.vue records that bug).
const { openLayer, stageClass, clipShell, close, endSliding } = useSlideLayer()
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
    <!-- Accesskey 快速鍵 (documented on /sitemap): 跳至主要內容 (Alt+C), 外觀設定, 跳至頁尾 (Alt+H).
         All three use main.css's own .skip-link technique (hidden until focused). Wrapped in a
         labelled <nav> so they belong to a landmark. -->
    <nav class="app-shell__skip-links" aria-label="快速跳轉">
      <a href="#main-content" class="skip-link" accesskey="c" title="中央內容區塊">跳至主要內容</a>
      <!-- 跳至左側功能區塊（Alt+L）：只在頁面真的有側欄、而且是桌面版面時出現（CSS :has，見下方樣式）。2026-10-18 從 AppNavRail
           裡面搬來：放在側欄裡時要 Tab 過整個頁首才到，到了也已經在側欄門口，而且從側欄頂端冒出來蓋住第一項 -->
      <a href="#app-nav-rail-scroll" class="skip-link app-shell__skip-rail" accesskey="l" title="左側功能區塊">跳至左側功能區塊</a>
      <NuxtLink to="/appearance" class="skip-link">外觀設定</NuxtLink>
      <a href="#app-footer" class="skip-link" accesskey="z" title="下方功能區塊">跳至頁尾</a>
    </nav>

    <!-- Everything that SLIDES when a layer opens — both headers, the page and the footer, so the
         whole screen travels as one the way a native app's does. `inert` while a layer is open is
         what keeps Tab from walking into the page behind it; it also keeps axe from seeing a
         focusable element inside hidden content. -->
    <div ref="stageRef" class="app-shell__stage" :class="stageClass" :style="stageStyle" :inert="!!openLayer" @transitionend.self="endSliding">
      <!-- Both headers always render; the layout's own CSS below shows exactly one per width.
           hydrate-on-visible（2026-10-16，DEV 的 Lighthouse 手機分數）：伺服器照樣輸出兩份 HTML，但只有看得到的那份接手——
           被 CSS 藏起來的那份不跑元件程式，手機上也就不會為桌機頁首的搜尋框抓股票目錄。換寬度讓它出現時才接手。
           這一檔下面的選單層、搜尋層同理：一開始不在畫面上，打開時才接手（內容一直在伺服器 HTML 裡，SEO 不變）。
           頁尾例外，跟著頁面一起接手（2026-11-07）：它的連結會標目前頁面，捲到才接手的話，站內換過頁之後才接手的那一刻，
           伺服器畫的是第一頁的標記，水合對不上，正式版也不會改回來。
           UserMenuButton 等自己接手（mounted）才換成登入後的樣子，延後接手時第一次渲染仍跟伺服器一樣（2026-10-21） -->
      <LazyAppMobileHeader hydrate-on-visible class="app-shell__header-mobile" />
      <LazyAppHeaderMenu hydrate-on-visible class="app-shell__header-desktop" />

      <AppSystemHealthBanner />

      <main id="main-content" class="app-shell__content" :class="{ 'app-shell__content--centered': centered, 'app-shell__content--bleed': bleed }" tabindex="-1">
        <div class="app-shell__inner" :class="{ 'app-shell__inner--centered': centered }">
          <!-- 全站橫幅（站內信，2026-11-16）：維護、緊急狀況，伺服器就畫好 -->
          <AppNoticeBanner />
          <UserEmailVerificationGate>
            <slot />
          </UserEmailVerificationGate>
        </div>
      </main>

      <div class="app-shell__footer" :class="{ 'app-shell__footer--centered': centered }">
        <div class="app-shell__inner" :class="{ 'app-shell__inner--centered': centered }">
          <SharedFooter match-container-width />
        </div>
      </div>
    </div>

    <!-- 選單 comes from the left because its button is top-left; 搜尋 from the right for the same
         reason. Both are always in the markup — that is what puts their links in the server HTML,
         which the el-dialog they replace never did. -->
    <AppSlideLayer side="left" label="功能選單" :open="openLayer === 'menu'" @close="close">
      <!-- 兩層都不能用 hydrate-on-visible：用位移藏在畫面左右兩側，剛好貼著畫面邊緣，IntersectionObserver 把貼邊也算成看得到，
           一載入就接手了（2026-10-16 量到：搜尋層因此在手機上照樣抓股票目錄）。
           選單層用 hydrate-on-idle（閒下來就接手）而不是打開才接手：裡面的 UserMenuButton 隨登入狀態變，沒接手前一直是伺服器輸出的
           「登入」——已登入的人打開選單會先看到「登入」、等接手後才換成頭像（手機網路慢時是幾百毫秒，2026-10-16 登入版的無障礙檢查
           在 375 抓到）。它沒有重的東西，閒下來接手不跟第一個畫面搶。搜尋層跟登入狀態無關、一接手就抓股票目錄，維持打開才接手 -->
      <LazyAppFeatureMenu hydrate-on-idle />
    </AppSlideLayer>
    <AppSlideLayer side="right" label="搜尋股票" :open="openLayer === 'search'" focus-input @close="close">
      <LazyLandingStockSearch :hydrate-when="openLayer === 'search'" in-layer />
    </AppSlideLayer>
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

/* Top padding adds a flat 16px on top of the header/banner height so every page's own first
   heading/card gets breathing room instead of sitting flush against the fixed header's bottom
   edge (unified here per direct request「請統一每個頁面的上緣間距」). No bottom padding — the
   footer wrapper below carries the page's tail. */
/* 至少一個畫面高（border-box，頁首的內距算在裡面）：內容在瀏覽器才畫出來的頁面（個人資料、觀察清單、行事曆、持股…），伺服器輸出很矮，
   頁尾先出現在第一個畫面中間，內容到了再被推下去——2026-10-18 全站量測（scripts/check-layout-shift.mjs）手機個人資料 0.739、觀察清單
   0.663、行事曆 0.598，位移全記在頁尾。頁尾一開始就在畫面外，推它就不算位移，畫面也不跳。2026-10-16 篩選頁先在自己的外殼這樣修過，
   搬到這裡一次涵蓋所有頁 */
.app-shell__content {
  min-height: 100dvh;
  padding: calc(var(--app-header-height) + var(--app-banner-height) + 16px) 16px 0;
}

/* Flat 16px — was calc(88px + …) to clear AppFeatureMenu's floating Home button, removed
   2026-09-19 (interface-complexity review; see that component's own comment). */
.app-shell__footer {
  padding: 0 16px calc(16px + env(safe-area-inset-bottom));
}

/* Only meaningful once the viewport is wider than this cap to begin with — on anything
   narrower, max-width simply never binds and the toggle is a no-op, which is deliberate
   (per the feature request: "是用戶視窗大小決定"). --app-content-max-width (1440px) is a
   common "large desktop" reference width, comfortably wider than Bootstrap's own largest
   container (1320px) to leave this data-dense app's wide result tables more room. */
.app-shell__inner--centered {
  max-width: var(--app-content-max-width);
  margin: 0 auto;
}

/* Phone/tablet: desktop header out of the tree. `.app-shell .x` (0,3,0) is what lets this
   override the component's own `display` on its root (0,2,0) regardless of stylesheet order —
   kept at this specificity even though `.app-shell__rail` (the only other rule that used to need
   outranking here) is gone, since AppHeaderMenu.vue's own scoped root rule is the same kind of
   (0,2,0) default this technique exists to beat. */
.app-shell .app-shell__header-desktop {
  display: none;
}

/* 側欄只有桌面版面才顯示（AppNavRail），沒有側欄的頁面與手機都不該有這個跳轉連結：display:none 也把它移出 Tab 順序 */
.app-shell .app-shell__skip-rail {
  display: none;
}

/* THE DESKTOP SHELL CONDITION（2026-09-23,「平板 打直的時候 吃手機 打橫的時候 吃桌面」）.
   Width alone could not express it: an iPad is 810×1080 upright and 1080×810 on its side, so one
   number puts both orientations on the same shell. Adding the landscape clause at 1024px splits
   them — upright tablets keep the phone shell, turned ones get the desktop one — while a phone in
   landscape（844×390）stays below 1024 and is unaffected.
   Repeated verbatim wherever the shell switches（main.css, layouts/landing.vue, AppBottomNav, AppLogo,
   AppNavRail; AppSlideLayer splits it in two）. CSS has no way to share a media query without a
   preprocessor, and this app has no SCSS pipeline, so the string is the contract: change it everywhere.
   scripts/check-breakpoints.mjs fails any other wide viewport query, so one left behind shows up there. */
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

  /* 頁首不跟著側欄寬度內縮（2026-09-21「Menu上面網站導覽與Logo距離不同」，使用者選的是 logo 與選單之間不留洞）：logo 在頁首最左、
     導覽緊接在後，內容區自己保留側欄的寬度。2026-10-21 頁首重新設計後 logo 回到正常排版流，原本靠 140px 左內距閃開絕對定位 logo 的
     做法一起拿掉，見 AppHeaderMenu.vue */

  /* Content sits to the right of the rail; 20px bottom margin instead of the floating
     button's clearance (that button is hidden here). */
  .app-shell__content {
    padding-left: calc(var(--app-sidebar-width) + 16px);
  }

  .app-shell__footer {
    padding: 0 16px 20px calc(var(--app-sidebar-width) + 16px);
  }

  /* Centered mode gets its own, wider rail-to-content gap (--app-sidebar-gap-centered, 24px)
     instead of the 16px above — StockPageNav.vue's own --centered variant reads the same var so
     the two stay in sync; see its own comment for the gap math. */
  .app-shell__content--centered,
  .app-shell__footer--centered {
    padding-left: calc(var(--app-sidebar-width) + var(--app-sidebar-gap-centered));
  }
}

/* 列印時收回側欄寬度的內容邊距 — the rail element itself no longer exists here to hide (it is
   StockPageNav.vue's own concern now, and its own @media print rule needs no specificity fight to
   win any more — see that file's own comment for why the OLD version, back when this WAS the
   deciding rule, needed one). This block still matters on its own: every page's content
   padding-left unconditionally reserves rail width at ≥1280px (see this file's own top comment),
   print or not, so it still has to be collapsed back to a flat 16px specifically for the printed
   page. */
@media print {
  .app-shell__content,
  .app-shell__content--centered,
  .app-shell__footer,
  .app-shell__footer--centered {
    padding-left: 16px;
  }
}
</style>
