<script setup lang="ts">
// 個別頁的「基本資料」（2026-10-15，ETF 與特別股個別頁）：一串「名稱：值」用定義清單，不用表格——它們不是同一種東西的多筆紀錄，
// 沒有欄可以比；也不是一格一張的卡片（使用者：卡片一張一個指標＝畫面髒亂）。窄的時候一欄、寬的時候兩欄。
// 窄寬看的是外面那張卡片（SharedChartCard 是容器），不是視窗：速覽格子裡三分之一寬的卡片自然一欄，不用各頁覆寫
export interface FactItem {
  label: string
  value: string
  // 值後面的一句補充（例如「成立 23 年」「規模低於法定下市門檻」）
  note?: string
  // 需要留意的（規模低於法定下市門檻）：用文字說清楚，顏色只是加強
  warning?: boolean
  // 值是外部網址（公司網站）：另開新視窗，同站上其他外部連結把「（另開新視窗）」寫在連結字裡、同色（灰字 note 的 8px 間距在手機換行時變成縮排）
  href?: string
  // 站內那個數字的頁（速覽的現金股利卡片，2026-12-21）：同篩選結果的格子，字的顏色不變、滑過或聚焦才有底線，一整串數字不會滿是底線
  to?: string
  // 一整段的原文（收益分配、投資標的，2026-11-21）：占滿整列、名稱在上一行，不擠在名稱右邊那一條窄欄（手機上排成一長條）
  long?: boolean
}

defineProps<{
  items: FactItem[]
  label: string
}>()
</script>

<template>
  <dl class="fact-list" :aria-label="label">
    <div v-for="item in items" :key="item.label" class="fact-list__item" :class="{ 'fact-list__item--long': item.long }">
      <dt class="fact-list__label">{{ item.label }}</dt>
      <dd class="fact-list__value" :class="{ 'fact-list__value--warning': item.warning }">
        <a v-if="item.href" :href="item.href" target="_blank" rel="noopener noreferrer" class="hub-inline-link">{{ item.value }}（另開新視窗）</a>
        <NuxtLink v-else-if="item.to" :to="item.to" class="fact-list__link">{{ item.value }}</NuxtLink>
        <template v-else>{{ item.value }}</template>
        <span v-if="item.note" class="fact-list__note">{{ item.note }}</span>
      </dd>
    </div>
  </dl>
</template>

<style scoped>
.fact-list {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0 32px;
  margin: 0;
}

/* 卡片寬 ≥600 才兩欄：手機（600 寬的卡片 566）一欄、1024 橫放有側欄的內容區（約 730）兩欄 */
@container (min-width: 600px) {
  .fact-list {
    grid-template-columns: 1fr 1fr;
  }
}

.fact-list__item {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--app-divider);
}

/* 名稱裡寫了換行（\n）就在那裡折：「近 12 個月分配率」比 7em 寬，自己折會折成「近 12 個月分配／率」（REITs 速覽，2026-11-16） */
.fact-list__label {
  flex: 0 0 7em;
  white-space: pre-line;
  color: var(--el-text-color-secondary);
}

.fact-list__value {
  flex: 1;
  min-width: 0;
  margin: 0;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

/* 「（另開新視窗）」整句換到下一行，不拆成「（另」「開新視窗）」。值那一欄放不下整句（7em）時照一般中文斷行（keep-all 會把「）」單獨擠到
   下一行）：值欄＝卡片寬減內距 40、標籤 7em、間距 16，卡片寬 ≥290 時至少 122px（2026-11-14 量的，320 寬的手機卡片 286） */
@container (min-width: 290px) {
  .fact-list__value a {
    word-break: keep-all;
  }
}

.fact-list__item--long {
  grid-column: 1 / -1;
}

/* 原文裡的換行照換行（主要經營業務一項一行，2026-12-10：上游原本把各項用「、」串成一段，出現「製造業。、CB01990…」） */
.fact-list__item--long .fact-list__value {
  flex-basis: 100%;
  line-height: 1.8;
  white-space: pre-line;
}

.fact-list__link {
  color: inherit;
  text-decoration: none;
}

.fact-list__link:hover,
.fact-list__link:focus-visible {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.fact-list__value--warning {
  color: var(--el-color-danger);
  font-weight: 600;
}

.fact-list__note {
  margin-left: 8px;
  color: var(--el-text-color-secondary);
  font-weight: 400;
}
</style>
