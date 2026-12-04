<script setup lang="ts">
import { Calendar, Coin, DataLine, Document, Histogram, Lock, Money, User, Warning } from '@element-plus/icons-vue'
import type { Component } from 'vue'
import type { EventIcon, EventSection } from '~/utils/holdings-digest'

// 事件清單：一張卡片，一種事一段（2026-12-04，使用者看了設計第 20 版選方案二「依種類分段」，https://claude.ai/artifact/TJ3RcSQYGqyM6cf3GKbiPy）。
// 換掉今日摘要原本的事件表：表格適合一列一列比同一種東西，這裡是好幾種不同的事（處置期間、注意原因、入帳金額、公告主旨、營收數字），
// 塞進「事件｜內容」兩欄等於沒有欄位，每檔多一條分組色帶，只有一件事時結構比內容重（使用者：「選了一個特別不適合的呈現的元件，所以
// 怎麼改都怪怪的」）。每一段的小標寫一次種類與幾檔；每一列照那一種資料排：主旨自己一行（重大訊息）、兩個數字對齊（月營收）、要緊的數字
// 靠右粗體（入帳、預估、本益比）、其餘一行小字。整列是一個連結。卡片最高多少由頁面給 --event-list-max-height（今日摘要電腦版兩欄 24rem），
// 超過的在卡片裡捲，段落小標貼在卡片頂端、底部淡出；讀的時候畫上次那麼多行的骨架
defineProps<{
  sections: EventSection[]
  nameOf: (symbol: string) => string
  loading?: boolean
  skeletonLines?: number
}>()

const ICONS: Record<EventIcon, Component> = { lock: Lock, warning: Warning, coin: Coin, document: Document, chart: Histogram, calendar: Calendar, user: User, money: Money, river: DataLine }
</script>

<template>
  <div class="app-card event-list">
    <div v-if="loading" aria-hidden="true">
      <div v-for="index in skeletonLines ?? 3" :key="index" class="event-list__item">
        <span class="app-skeleton app-skeleton--flow">範例電子 0001</span>
        <span class="app-skeleton app-skeleton--flow">19:05</span>
      </div>
    </div>
    <template v-else>
      <section v-for="section in sections" :key="section.key" class="event-list__section">
        <h3 class="event-list__heading">
          <el-icon class="event-list__icon" aria-hidden="true"><component :is="ICONS[section.icon]" /></el-icon>{{ section.label }}<span class="event-list__count">{{ section.items.length }}<span class="visually-hidden">檔</span></span>
        </h3>
        <ul class="event-list__items">
          <li v-for="(item, index) in section.items" :key="index">
            <NuxtLink :to="item.to" class="event-list__item" :class="{ 'event-list__item--figures': item.figures }">
              <span class="event-list__name">{{ nameOf(item.symbol) }}<span v-if="nameOf(item.symbol) !== item.symbol" class="event-list__code">{{ item.symbol }}</span></span>
              <template v-if="item.figures">
                <span class="event-list__figure">{{ item.figures[0] }}</span>
                <span class="event-list__figure event-list__figure--end">{{ item.figures[1] }}</span>
              </template>
              <template v-else>
                <span class="event-list__meta" :class="{ 'is-strong': item.strong }">{{ item.meta }}</span>
                <span v-if="item.headline" class="event-list__headline"><span v-if="item.tag" class="event-list__tag">{{ item.tag }}</span>{{ item.headline }}</span>
                <span v-if="item.detail" class="event-list__detail">{{ item.detail }}</span>
              </template>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.event-list {
  max-height: var(--event-list-max-height, none);
  overflow-x: clip;
  overflow-y: auto;
}

.event-list__section + .event-list__section {
  border-top: 1px solid var(--app-divider);
}

/* 段落小標：圖示（主色）、種類、幾檔。卡片捲動時貼在卡片頂端，所以要有卡片的底色 */
.event-list__heading {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 12px 16px 2px;
  background: var(--app-card-bg);
  color: var(--el-text-color-regular);
  font-size: 0.9375rem;
  font-weight: 700;
}

.event-list__icon {
  color: var(--el-color-primary);
}

.event-list__count {
  font-weight: 400;
}

.event-list__items {
  margin: 0;
  padding: 0 0 6px;
  list-style: none;
}

/* 一列：第一行公司與右邊的時間／數字，下一行主旨或說明。整列是連結：滑過與鍵盤聚焦時公司名稱畫底線 */
.event-list__item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 2px 12px;
  padding: 8px 16px;
  color: var(--el-text-color-primary);
  text-decoration: none;
}

.event-list__item:hover .event-list__name,
.event-list__item:focus-visible .event-list__name {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.event-list__item:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
  border-radius: var(--el-border-radius-base);
}

/* 月營收：營收、年增率兩欄靠右對齊 */
.event-list__item--figures {
  grid-template-columns: minmax(0, 1fr) auto 7.5em;
}

.event-list__name {
  font-weight: 600;
}

.event-list__code {
  margin-left: 6px;
  font-weight: 400;
  font-size: 0.875rem;
  color: var(--el-text-color-regular);
  font-variant-numeric: tabular-nums;
}

.event-list__meta,
.event-list__figure {
  text-align: right;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.event-list__meta {
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);
}

.event-list__meta.is-strong {
  font-size: 1rem;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.event-list__headline,
.event-list__detail {
  grid-column: 1 / -1;
}

.event-list__detail {
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);
}

/* 重大訊息的負面事件類別：主旨前一個中性的小標籤，只描述是哪一類（不用紅色、不說好壞），同重大訊息頁（SharedAnnouncementList） */
.event-list__tag {
  display: inline-block;
  margin-right: 8px;
  padding: 0 6px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  font-size: 0.875rem;
  color: var(--el-text-color-regular);
}

/* 底部淡出：只在真的捲得動、還沒捲到底時看得到。捲不動時捲動時間軸不作用，停在 opacity 0；不支援 scroll-driven animation 的瀏覽器沒有淡出 */
.event-list::after {
  content: '';
  position: sticky;
  bottom: 0;
  display: block;
  height: 40px;
  margin-top: -40px;
  background: linear-gradient(transparent, var(--app-card-bg));
  pointer-events: none;
  opacity: 0;
}

@supports (animation-timeline: scroll()) {
  .event-list::after {
    animation: event-list-fade linear both;
    animation-timeline: scroll();
    animation-range: calc(100% - 40px) 100%;
  }
}

@keyframes event-list-fade {
  from {
    opacity: 1;
  }

  to {
    opacity: 0;
  }
}
</style>
