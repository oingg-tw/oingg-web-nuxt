<script setup lang="ts">
import type { FinancialStatementResponse, StatementType } from '#shared/types/financial-statement'
// 一張報表：科目｜這一期｜去年同期｜增減%。三張最新一期的頁（StockStatementPage）與可以換期別的三大財務報表頁畫的是同一支（2026-12-15；
// 後者原本自己用 el-table：伺服器端沒有列，手機上把金額從中間折斷）。
// 列由 buildStatementLines 依 mops 的欄位中繼資料組（預設精簡、各段加「其他」、可展開全部科目，規則寫在那支的註解）
const props = defineProps<{
  title: string
  statementType: StatementType
  // null 是還沒讀到或讀不到（由全站的讀取失敗提示說明），found: false 才是那一期沒有申報
  current: FinancialStatementResponse | null
  prior: FinancialStatementResponse | null
  currentLabel: string
  priorLabel: string
  // 從指標頁的「計算依據」跳過來的那一列
  highlightedKey?: string | null
}>()
const showAll = defineModel<boolean>('showAll', { default: false })

const built = computed(() => buildStatementLines(STATEMENT_COLUMNS, props.statementType, props.current?.found ? props.current.statement : null, props.prior?.found ? props.prior.statement : null, showAll.value))
const tableId = useId()
</script>

<template>
  <div class="statement-table">
    <SharedTable v-if="built.lines.length || $slots.header" :label="title" :table-id="tableId">
      <template v-if="$slots.header" #header><slot name="header" /></template>
      <!-- 單位只寫一次，在黏住的第一欄；不是千元的那幾列寫在自己的列名 -->
      <thead>
        <tr>
          <th scope="col">科目（千元）</th>
          <th scope="col" class="seo-table__num statement-table__period">{{ currentLabel }}</th>
          <th scope="col" class="seo-table__num statement-table__period">{{ priorLabel }}</th>
          <th scope="col" class="seo-table__num">增減（%）</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="line in built.lines" :key="line.key" class="statement-table__row" :class="{ 'is-latest': line.total, 'statement-table__row--highlighted': line.key === highlightedKey }">
          <th scope="row" class="seo-table__text" :class="{ 'statement-table__item': !line.total, 'statement-table__other': line.other }">
            {{ line.label }}<template v-if="line.unit !== '千元'">（{{ line.unit }}）</template>
          </th>
          <td class="seo-table__num">{{ formatStatementAmount(line.current) }}</td>
          <td class="seo-table__num">{{ formatStatementAmount(line.prior) }}</td>
          <td class="seo-table__num">{{ statementChangePercent(line.current, line.prior) }}</td>
        </tr>
      </tbody>
    </SharedTable>
    <p v-if="current && !current.found" class="stock-answer">{{ currentLabel }}查無申報資料。</p>
    <p v-else-if="prior && !prior.found" class="stock-answer">{{ priorLabel }}沒有可以比的申報資料，那一欄寫「－」。</p>
    <!-- 預設只列主要科目（金額門檻），其餘併進各段的「其他」；這顆展開這家公司每一個有數字的科目 -->
    <el-button
      v-if="built.hidden || showAll"
      link
      type="primary"
      class="statement-table__toggle"
      :aria-expanded="showAll"
      :aria-controls="tableId"
      @click="showAll = !showAll"
    >
      {{ showAll ? '只看主要科目' : `顯示全部科目（另有 ${built.hidden} 項）` }}
    </el-button>
  </div>
</template>

<style scoped>
.statement-table {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* 手機放不下時期間折成兩行（「2026年07/01–」「09/30」）：欄寬由金額決定，才看得到完整的一個金額 */
.statement-table__period {
  min-width: 8em;
  white-space: normal;
}

/* 明細比它的合計縮進去。多寫一層：全站表格第一欄的 16px 權重比單一個 class 高 */
.statement-table .statement-table__row .statement-table__item {
  padding-left: 28px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

/* 「其他」是算出來的（合計 − 已列的科目），用斜體跟申報的科目分開，不只靠顏色 */
.statement-table__other {
  font-style: italic;
}

.statement-table__row > * {
  transition: background-color 0.6s ease;
}

.statement-table .statement-table__row--highlighted > * {
  background: var(--el-color-primary-light-9);
}

.statement-table__toggle {
  align-self: flex-start;
  min-height: var(--app-control-height);
  margin: 0;
}
</style>
