<script setup lang="ts">
import type { CompanyIndexEntry } from '~/composables/stock/useCompanyIndex'
import type { StockSuggestion } from '~/composables/stock/useStockSearch'

// 股票搜尋的一列，站上每個搜尋框共用（2026-12-15，原本頁首、首頁、手機搜尋層的結果與最近搜尋、加入觀察清單、記一筆交易、課程的換公司各寫
// 一份；中間兩份找不到時把代號那一格的 __no_match__ 直接印出來）：名稱在左、代號在右。ETF、特別股標出來，選了會到別的頁
// （useStockSearch 的 routeFor），不只是裝飾。下拉裡另外兩種列：「找不到」是一句說明，「清除搜尋紀錄」是動作
const props = defineProps<{ item: CompanyIndexEntry | StockSuggestion }>()
// 已經離開市場的公司寫哪一年離開（「2018 年下市」），點進去之前就知道資料到哪一年
const tag = computed(() => ('kind' in props.item ? props.item.left ?? { common: null, etf: 'ETF', preferred: '特別股' }[props.item.kind] : null))
</script>

<template>
  <p v-if="item.code === CLEAR_HISTORY_SENTINEL" class="app-search-popper__clear">{{ item.name }}</p>
  <span v-else-if="item.code === NO_MATCH_SENTINEL" class="stock-search-option stock-search-option--none">{{ item.name }}</span>
  <span v-else class="stock-search-option">
    <span class="stock-search-option__name">{{ item.name }}<el-tag v-if="tag" size="small" effect="plain">{{ tag }}</el-tag></span>
    <span class="stock-search-option__code">{{ item.code }}</span>
  </span>
</template>

<style scoped>
.stock-search-option {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.stock-search-option__name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.stock-search-option__code,
.stock-search-option--none {
  color: var(--el-text-color-secondary);
}

.stock-search-option--none {
  justify-content: center;
  cursor: default;
}
</style>
