<script setup lang="ts">
import { Search } from '@element-plus/icons-vue'
import type { StockSuggestion } from '~/composables/stock/useStockSearch'
// 新手專區的「換一家公司」（2026-12-05 從配息從哪來那一頁抽出來，「換成真的公司」那一頁也用）：站上同一支搜尋，選了就換到那家公司的同一頁。
// 只收一般股：ETF、特別股沒有這些財報數字。current 是還沒接手時佔位框裡寫的那家公司，to 把代號換成要去的網址
const props = defineProps<{ current: string, to: (code: string) => string }>()

const { keyword, fetchSuggestions } = useStockSearch()
const autocompleteRef = ref<{ $el?: Node } | null>(null)
useAutocompleteActiveDescendantFix(autocompleteRef)
function commonOnly(query: string, callback: (results: StockSuggestion[]) => void) {
  fetchSuggestions(query, results => callback(results.filter(item => !isCompanyEntry(item) || item.kind === 'common')))
}
function pick(item: Record<string, unknown>) {
  const suggestion = item as unknown as StockSuggestion
  if (!isCompanyEntry(suggestion)) return
  keyword.value = ''
  void navigateTo(props.to(suggestion.code))
}
</script>

<template>
  <div class="learn-company-picker">
    <span>換一家公司：</span>
    <ClientOnly>
      <el-autocomplete
        ref="autocompleteRef"
        v-model="keyword"
        class="learn-company-picker__input"
        :fetch-suggestions="commonOnly"
        placeholder="代號或名稱，例如 2317"
        aria-label="換一家公司：輸入股票代號或名稱"
        clearable
        @select="pick"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
        <template #default="{ item }">
          <span v-if="item.code === NO_MATCH_SENTINEL">{{ item.name }}</span>
          <span v-else>{{ item.name }} {{ item.code }}</span>
        </template>
      </el-autocomplete>
      <template #fallback>
        <!-- 跟輸入框同寬同高的框（select-placeholder），接手時不推動下面的內容 -->
        <span class="learn-company-picker__input learn-company-picker__fallback select-placeholder">目前是 {{ current }}</span>
      </template>
    </ClientOnly>
  </div>
</template>

<style scoped>
.learn-company-picker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* :deep：el-autocomplete 的根元素是 tooltip 的觸發器，沒帶這個元件的 scope 屬性；佔位框同寬（select-placeholder 跟 el-input 一樣高）。
   放得下就跟「換一家公司：」同一列（手機 358px 寬放得下），最寬 20rem */
.learn-company-picker :deep(.learn-company-picker__input),
.learn-company-picker__fallback {
  flex: 1 1 10rem;
  min-width: 0;
  max-width: 20rem;
}

.learn-company-picker__fallback {
  color: var(--el-text-color-secondary);
}
</style>
