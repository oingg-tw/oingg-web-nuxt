<script setup lang="ts">
import type { DigestGroup } from '~/utils/holdings-digest'

// 今日摘要的事件表（2026-11-30）：事件｜內容兩欄，同一檔的列放在那一檔的分組列底下，不加標籤、不縮排（使用者 11-30：「為什麼這邊前面
// 已經有標籤了 還要內推?」，有欄位就分得出來）。持股今天、下一個交易日、觀察清單三塊共用；讀的時候畫上次那麼多列的骨架。
// 電腦版兩欄時每張卡片最高 24rem，多的在卡片裡捲（使用者：「如果電腦版本 真的每個區塊高度差異太多可以用限高scroll方式」）：表頭貼在
// 卡片頂端、底部淡出，捲到底淡出就消失。卡片裡的每一列都是連結，鍵盤 Tab 進去就會捲到，不另外給捲動區 tabindex
defineProps<{
  label: string
  groups: DigestGroup[]
  loading: boolean
  skeletonRows: number
  nameOf: (symbol: string) => string
}>()
</script>

<template>
  <SharedTable :label="label" :scrollable="false" :ssr="false" class="digest-table" table-class="digest-table__table">
    <thead>
      <tr>
        <th scope="col" class="digest-table__kind">事件</th>
        <th scope="col">內容</th>
      </tr>
    </thead>
    <tbody v-if="loading" aria-hidden="true">
      <tr v-for="index in skeletonRows" :key="index">
        <td><span class="app-skeleton app-skeleton--flow">重大訊息</span></td>
        <td class="digest-table__text"><span class="app-skeleton app-skeleton--flow">現金股利今天入帳</span></td>
      </tr>
    </tbody>
    <template v-else>
      <tbody v-for="group in groups" :key="group.symbol">
        <tr class="digest-table__group">
          <th colspan="2" scope="rowgroup">
            {{ nameOf(group.symbol) }}<span v-if="nameOf(group.symbol) !== group.symbol" class="digest-table__code">{{ group.symbol }}</span>
          </th>
        </tr>
        <tr v-for="(row, index) in group.rows" :key="index">
          <td>{{ row.label }}</td>
          <td class="digest-table__text"><span v-if="row.tag" class="digest-table__tag">{{ row.tag }}</span><NuxtLink :to="row.to">{{ row.text }}</NuxtLink></td>
        </tr>
      </tbody>
    </template>
  </SharedTable>
</template>

<style scoped>
/* 分組列同全站表格的分組色帶（--app-table-group-bg）；第一欄固定在左邊的那條規則會把它塗成卡片色，所以多一層 class */
.digest-table .digest-table__group > th {
  font-weight: 600;
  background: var(--app-table-group-bg);
}

/* 重大訊息的負面事件類別：主旨前一個中性的小標籤，只描述是哪一類（不用紅色、不說好壞），同重大訊息頁（SharedAnnouncementList） */
.digest-table__tag {
  display: inline-block;
  margin-right: 8px;
  padding: 0 6px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  font-size: 0.875rem;
  color: var(--el-text-color-regular);
}

.digest-table__code {
  margin-left: 6px;
  font-weight: 400;
  color: var(--el-text-color-regular);
  font-variant-numeric: tabular-nums;
}

/* 事件欄定寬（四個字：增資繳款、重大訊息）、內容欄拿剩下的：骨架換成資料時欄寬不跟著字變，內容不左右移（DEV 正式建置量到表頭左右移）。
   之後的標籤比四個字長就在欄裡折行，不會蓋到內容。內容會長（「每股 1.2 元，你有 3,000 股，預估 3,600 元，12/26 入帳」）就折行 */
.digest-table :deep(.digest-table__table) {
  table-layout: fixed;
  width: 100%;
}

/* 全站是 border-box：寬度連內距（左 16、右 12）一起算 */
.digest-table__kind {
  width: calc(4.25em + 28px);
}

.digest-table :deep(.digest-table__table) td:first-child {
  white-space: normal;
}

.digest-table__text {
  white-space: normal;
}

/* 電腦版兩欄（today.vue 的 holdings-today 容器，720 起）：最高 24rem，在卡片裡捲。24rem 讓 1366×768、1536×864 的筆電第一屏放得下一整排
   （30rem 會超出螢幕，框內捲動跟頁面捲動搶在一起）。overflow 要蓋過 SharedTable 根元素 .shared-table 的 clip，所以兩個 class 一起寫 */
@container holdings-today (min-width: 720px) {
  .shared-table.digest-table {
    max-height: 24rem;
    overflow-y: auto;
  }

  .digest-table :deep(thead th) {
    position: sticky;
    top: 0;
    z-index: 2;
  }

  /* 底部淡出：只在真的捲得動、還沒捲到底時看得到。卡片捲不動時捲動時間軸不作用，停在 opacity 0；不支援 scroll-driven animation 的瀏覽器
     就沒有淡出（照樣捲得動） */
  .digest-table::after {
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
    .digest-table::after {
      animation: digest-table-fade linear both;
      animation-timeline: scroll();
      animation-range: calc(100% - 40px) 100%;
    }
  }
}

@keyframes digest-table-fade {
  from {
    opacity: 1;
  }

  to {
    opacity: 0;
  }
}
</style>
