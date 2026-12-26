<script setup lang="ts">
// 網站每一頁的版面，所有寬度同一份（2026-09-19）；首頁與部落格用 landing.vue，課程用 bare.vue。頁首與滑層在 AppShell，這裡是主內容與頁尾。
// 每一頁都替側欄留好寬度（--app-sidebar-width），不管那一頁有沒有側欄：側欄由頁面自己掛（AppNavRail，position: fixed），各頁內容的左緣
// 才對得齊。SharedFooter（contentinfo）放在 <main> 外面，自己一層跟 <main> 同樣的左右內距。
const contentWidthMode = useContentWidthMode()
const centered = computed(() => contentWidthMode.value === 'centered')
// 資料頁（2026-12-06，使用者選方案 B，設計 https://claude.ai/artifact/A25Vap8xKGfsRc79zivSyL）：手機上卡片貼齊螢幕兩側，規則在 main.css 的卡片那一段。
// 帳號、外觀設定、新手專區、網站導覽這類頁面不在清單裡，卡片照舊（像 iOS 設定的分組）。新的資料頁區段要加進這裡
const route = useRoute()
const DATA_SECTIONS = /^\/(business-groups|stock|etf|preferred|reit|industry|industries|rank|market|macro|loan|calendar|screener|watchlist|holdings|today|share)(\/|$)/
const bleed = computed(() => DATA_SECTIONS.test(route.path))
</script>

<template>
  <AppShell>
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
  </AppShell>
</template>

<style scoped>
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

/* THE DESKTOP SHELL CONDITION（2026-09-23,「平板 打直的時候 吃手機 打橫的時候 吃桌面」）.
   Width alone could not express it: an iPad is 810×1080 upright and 1080×810 on its side, so one
   number puts both orientations on the same shell. Adding the landscape clause at 1024px splits
   them — upright tablets keep the phone shell, turned ones get the desktop one — while a phone in
   landscape（844×390）stays below 1024 and is unaffected.
   Repeated verbatim wherever the shell switches（main.css, AppShell, AppBottomNav, AppLogo,
   AppNavRail; AppSlideLayer splits it in two）. CSS has no way to share a media query without a
   preprocessor, and this app has no SCSS pipeline, so the string is the contract: change it everywhere.
   scripts/check-breakpoints.mjs fails any other wide viewport query, so one left behind shows up there. */
@media (min-width: 1280px), (min-width: 1024px) and (orientation: landscape) {
  /* 頁首不跟著側欄寬度內縮（2026-09-21「Menu上面網站導覽與Logo距離不同」，使用者選的是 logo 與選單之間不留洞）：logo 在頁首最左、
     導覽緊接在後，內容區自己保留側欄的寬度。2026-10-21 頁首重新設計後 logo 回到正常排版流，原本靠 140px 左內距閃開絕對定位 logo 的
     做法一起拿掉，見 AppHeaderMenu.vue */

  /* 內容排在側欄右邊 */
  .app-shell__content {
    padding-left: calc(var(--app-sidebar-width) + 16px);
  }

  .app-shell__footer {
    padding: 0 16px 20px calc(var(--app-sidebar-width) + 16px);
  }

  /* 置中模式跟側欄的間距寬一點（24px）：AppNavRail 的置中算式讀同一個變數，兩邊一起動 */
  .app-shell__content--centered,
  .app-shell__footer--centered {
    padding-left: calc(var(--app-sidebar-width) + var(--app-sidebar-gap-centered));
  }
}

/* 列印時收回替側欄留的寬度（側欄自己由 AppNavRail 藏起來） */
@media print {
  .app-shell__content,
  .app-shell__content--centered,
  .app-shell__footer,
  .app-shell__footer--centered {
    padding-left: 16px;
  }
}
</style>
