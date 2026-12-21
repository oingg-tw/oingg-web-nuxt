<script setup lang="ts">
// 無障礙聲明（2026-10-08）。只寫讀者用得到的（2026-12-15，使用者：「無障礙聲名保留給用戶看的內容就好，程式技術細節不需要揭露」）：依什麼標準、
// 還有哪些限制、快速鍵、怎麼告訴我們。檢測工具與版本、腳本、依賴的技術寫在 docs/a11y/statement-en.md（申請標章用的完整版），標準、限制與
// 日期兩邊要一致。中文在前、英文段落 lang="en"。檢測日期＝docs/a11y/evidence 最近一份證據的日期，更新日期＝這一頁的文字最近一次改的日子。
useSeoMeta({
  title: '無障礙聲明',
  description: '安盈選股依數位發展部「網站無障礙規範」與 WCAG 2.2 的 AA 等級設計與檢測。這一頁說明目前還有哪些限制、鍵盤快速鍵怎麼按，以及遇到問題時怎麼告訴我們。'
})

const REVIEWED = '2026-10-08'
const UPDATED = '2026-12-22'
const FEEDBACK_EMAIL = 'ian.chu@oingg.com'
</script>

<template>
  <div class="app-page accessibility-page">
    <h1 class="app-page__title app-page__title--app">無障礙聲明</h1>

    <section class="accessibility-page__section" aria-labelledby="a11y-standards">
      <h2 id="a11y-standards" class="app-page__h2">依據標準與適用範圍</h2>
      <p>安盈選股整個網站，包含登入後的頁面，都依下列兩項標準設計與檢測：</p>
      <ul>
        <li>數位發展部「網站無障礙規範」（民國 115 年 11 月 30 日生效）AA 等級。</li>
        <li>W3C「網頁內容無障礙指引（WCAG）2.2」AA 等級。</li>
      </ul>
      <p>我們用檢測工具加上人工操作來檢查，包括只用鍵盤、深色模式、放大文字與手機螢幕。最近一次檢測日期：{{ REVIEWED }}。</p>
    </section>

    <section class="accessibility-page__section" aria-labelledby="a11y-limits">
      <h2 id="a11y-limits" class="app-page__h2">已知限制</h2>
      <ul>
        <li>登入視窗由第三方提供，有些地方我們無法調整。登入時遇到困難，請來信告訴我們。</li>
        <li>手機上，部分文字連結和股東月曆的日期格比按鈕小，不好點的時候可以放大畫面。按鈕與輸入框在觸控裝置上都夠大。</li>
        <li>螢幕閱讀器會念出圖表的名稱，不會念出走勢。主要數字寫在同一頁的文字或表格裡，表格列的年數可能比圖表短。</li>
      </ul>
    </section>

    <section class="accessibility-page__section" aria-labelledby="a11y-keys">
      <h2 id="a11y-keys" class="app-page__h2">鍵盤快速鍵</h2>
      <p>
        依無障礙規範的慣例：Alt+U 上方功能區塊（回首頁）、Alt+C 中央內容區塊、Alt+S 搜尋、Alt+L 左側功能區塊（有側欄的頁面）、Alt+Z 下方功能區塊。Firefox 請按 Shift+Alt+字母，macOS 請按 Control+Option+字母。完整說明與網站架構在<NuxtLink to="/sitemap" class="hub-inline-link">網站導覽</NuxtLink>。
      </p>
    </section>

    <section class="accessibility-page__section" aria-labelledby="a11y-feedback">
      <h2 id="a11y-feedback" class="app-page__h2">回饋管道</h2>
      <p>
        若本站任何頁面不便使用，請來信 <a :href="`mailto:${FEEDBACK_EMAIL}`" class="hub-inline-link">{{ FEEDBACK_EMAIL }}</a>，並告訴我們是哪一頁、使用的輔助科技或瀏覽器，我們會盡快回覆並修正。
      </p>
      <p>本聲明更新日期：{{ UPDATED }}。</p>
    </section>

    <section class="accessibility-page__section accessibility-page__section--en" lang="en" aria-labelledby="a11y-en">
      <h2 id="a11y-en" class="app-page__h2">Accessibility Statement</h2>

      <h3 class="accessibility-page__h3">Standards and scope</h3>
      <p>
        The whole of 安盈選股, including the pages behind sign-in, is designed and tested to the W3C Web Content Accessibility Guidelines (WCAG) 2.2, Level AA, and to Taiwan's Web Accessibility Guidelines (in force since 30 November 2026), Level AA.
        We check it with testing tools and by hand, including keyboard-only use, dark mode, enlarged text and phone screens.
      </p>
      <p>Last review: {{ REVIEWED }}. Statement updated: {{ UPDATED }}.</p>

      <h3 class="accessibility-page__h3">Known limitations</h3>
      <ul>
        <li>The sign-in window is provided by a third party, so there are parts of it we cannot change. If you have trouble signing in, please write to us.</li>
        <li>On phones, some text links and the day cells of the shareholder calendar are smaller than our buttons; zooming in makes them easier to tap. Buttons and input fields are large enough on touch devices.</li>
        <li>A screen reader reads out a chart's name, not its trend. The main figures are on the same page as text or in a table, which may cover fewer years than the chart.</li>
      </ul>

      <h3 class="accessibility-page__h3">Feedback</h3>
      <p>If any part of 安盈選股 is hard to use, write to <a :href="`mailto:${FEEDBACK_EMAIL}`" class="hub-inline-link">{{ FEEDBACK_EMAIL }}</a> and say which page and which assistive technology or browser you were using. We will reply as soon as we can.</p>
    </section>
  </div>
</template>

<style scoped>
.accessibility-page__section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.accessibility-page__section p,
.accessibility-page__section ul {
  margin: 0;
  font-size: 1rem;
  line-height: 1.7;
  color: var(--el-text-color-regular);
}

.accessibility-page__section ul {
  padding-left: 1.5em;
}

.accessibility-page__section li + li {
  margin-top: 4px;
}

.accessibility-page__section--en {
  padding-top: 16px;
  border-top: 1px solid var(--app-divider);
}

.accessibility-page__h3 {
  margin: 8px 0 0;
  font-size: 1rem;
  font-weight: 600;
}
</style>
