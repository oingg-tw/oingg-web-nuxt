<script setup lang="ts">
import { Delete, Plus } from '@element-plus/icons-vue'
import type { Holding, Transaction } from '~/composables/holdings/holdings-model'

// 一檔持股展開後的內容：摘要列（這檔的總成本、已實現損益）＋動作＋精簡的交易紀錄。桌機的展開列與手機卡片
// 共用這一份，兩邊長得一樣。
//
// 使用者 2026-10-05：「對展開後的 UIUX 有意見，希望針對展開後的布局重新設計，也希望刪除按鈕用紅色」，在三個
// 方案裡選了「摘要＋精簡交易表」。刪除（這檔、單筆交易）都是紅色；兩者都是延後送出、可以復原，不跳確認。
//
// 2026-11-29 方案 A（使用者：「holdings 展開的部分UI 排列看起來髒髒的也請再設計」，選「持股明細我選方案A」；設計圖
// https://claude.ai/artifact/TeSqpyrgKn1qbbMqVQjqwJ）：摘要是等寬的四格（標籤在上、數字在下），原本四組擠成一行、跟哪一欄都沒對齊；
// 「記一筆」搬到交易紀錄的標題右邊；「刪除這檔」是最後的紅字，不再是展開區最搶眼的粉紅按鈕；交易表不畫表頭底色、列高 44px、
// 左緣跟標題對齊；展開區下面一條淡線，跟下一檔分開。手機卡片照同一個順序，展開的數字跟上面的列一樣粗，上面加一條分隔線
const props = defineProps<{
  holding: Holding
  // 已格式化的平均成本與收盤價（從持股表搬進來：表格減到 7 欄，放大 200% 才不會跑版）。null＝表格夠寬、那一欄已經寫了（2026-12-21），這裡不重複
  averageCost: string | null
  price: string | null
  // 預估年股利：只有窄的表格要在這裡列（2026-12-24，欄位讓給今日漲跌）；夠寬的表格與卡片自己有
  annualDividend: string | null
  // 例如「台積電 2330」
  label: string
  entries: Transaction[] | 'failed' | undefined
  reload: () => Promise<unknown>
  symbolLabel: (symbol: string) => string
  // card＝手機卡片裡（2026-10-20，使用者：「一展開看起來有夠髒」）：數字照卡片的排法一列一項，動作移到交易紀錄後面
  variant?: 'table' | 'card'
}>()

const emit = defineEmits<{
  record: []
  removeHolding: []
  edit: [transaction: Transaction]
  removeTransaction: [transaction: Transaction, label: string]
}>()

const count = computed(() => (Array.isArray(props.entries) ? props.entries.length : null))
</script>

<template>
  <div class="detail" :class="{ 'detail--card': variant === 'card' }">
    <dl class="detail__facts">
      <div v-if="averageCost !== null"><dt>平均成本</dt><dd>{{ averageCost }}</dd></div>
      <div v-if="price !== null"><dt>收盤價</dt><dd>{{ price }}</dd></div>
      <div v-if="annualDividend !== null"><dt>預估年股利</dt><dd>{{ annualDividend }}</dd></div>
      <div><dt>總成本</dt><dd>{{ holding.averageCost === null ? '成本不明' : `${holdingsMoney(holding.totalCost)} 元` }}</dd></div>
      <div>
        <dt>已實現損益</dt>
        <dd :class="priceDirectionClass(Math.round(holding.realizedProfitLoss))">{{ holdingsSignedMoney(holding.realizedProfitLoss) }}</dd>
      </div>
      <div v-if="holding.costUnknownQuantity > 0"><dt>成本不明</dt><dd>{{ groupThousands(holding.costUnknownQuantity) }} 股</dd></div>
    </dl>

    <!-- 記一筆是交易紀錄的動作，放在它的標題右邊（念出來帶股票名：每一檔展開都有一顆） -->
    <div class="detail__ledger-head">
      <h3 class="detail__title">交易紀錄<template v-if="count !== null">（{{ count }} 筆）</template></h3>
      <el-button text type="primary" :icon="Plus" class="detail__record" :aria-label="`記一筆：${label}`" @click="emit('record')">記一筆</el-button>
    </div>
    <HoldingsLedger
      :entries="entries"
      :symbol-label="symbolLabel"
      :reload="reload"
      @edit="transaction => emit('edit', transaction)"
      @remove="(transaction, text) => emit('removeTransaction', transaction, text)"
    />
    <!-- 刪除這檔在最後、紅字不用紅框，不搶數字的眼。DOM 順序就是閱讀與 Tab 的順序 -->
    <div class="detail__actions">
      <el-button type="danger" text :icon="Delete" class="detail__remove" :aria-label="`刪除這檔：${label}（含所有交易紀錄）`" @click="emit('removeHolding')">刪除這檔</el-button>
    </div>
  </div>
</template>

<style scoped>
/* 貼齊整列：不加圓角，底色從左到右鋪滿展開列；左右內距跟上方表格的儲存格（12px）對齊，看起來是同一張表
   往下展開，而不是表格裡浮著一個盒子（使用者 2026-10-05：「四周邊框有空隙」）。底色比頁面淡一階、下緣一條淡線跟下一檔分開（方案 A） */
.detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 12px 4px;
  background: var(--el-fill-color-lighter);
  border-bottom: 1px solid var(--app-divider);
}

/* 裡面的交易表透明，跟外層同一個底色，不會出現兩層底色的接縫 */
.detail :deep(.el-table) {
  --el-table-bg-color: transparent;
  --el-table-tr-bg-color: transparent;
  --el-table-header-bg-color: transparent;
  --el-table-expanded-cell-bg-color: transparent;
  background: transparent;
}

.detail :deep(.el-table__inner-wrapper::before) {
  display: none;
}

/* 交易表：表頭小一階的灰字、不畫底色；列高就是編輯、刪除那兩顆 44px 的按鈕；第一欄與最後一欄的字貼齊標題與摘要的左右緣 */
.detail :deep(.ledger__table .el-table__cell) {
  padding: 0;
}

.detail :deep(.ledger__table td.el-table__cell) {
  height: 44px;
}

.detail :deep(.ledger__table th.el-table__cell) {
  padding-bottom: 6px;
  font-size: 0.8125rem;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.detail :deep(.ledger__table .el-table__cell:first-child .cell) {
  padding-left: 0;
}

.detail :deep(.ledger__table .el-table__cell:last-child .cell) {
  padding-right: 0;
}

/* 摘要：等寬的格子，標籤在上、數字在下；成本不明的股數有的時候是第五格 */
.detail__facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  gap: 12px 16px;
  margin: 0;
}

.detail__facts div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.detail__facts dt {
  font-size: 0.8125rem;
  color: var(--el-text-color-secondary);
}

.detail__facts dd {
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.detail__ledger-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.detail__title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
}

/* 文字鈕留 44px 高與 8px 內距可以按，字用負的 margin 貼齊左右緣 */
.detail__record,
.detail__remove {
  min-height: var(--app-control-height);
  padding-inline: 8px;
}

.detail__record {
  margin-right: -8px;
}

.detail__actions {
  display: flex;
}

.detail__remove {
  margin-left: -8px;
}

/* 手機卡片：不鋪底色、不留左右內距，接在卡片的數字列下面，上面一條分隔線；數字一列一項（名稱靠左、數字靠右、粗體），跟上面的列
   同一種排法——原本展開的四列是細體，上面兩列是粗體，又沒有分隔線 */
.detail--card {
  gap: 8px;
  margin-top: 4px;
  padding: 8px 0 0;
  background: none;
  border-top: 1px solid var(--app-divider);
  border-bottom: 0;
}

.detail--card .detail__facts {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
}

.detail--card .detail__facts div {
  flex-direction: row;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
}

.detail--card .detail__facts dt {
  font-size: inherit;
  color: var(--el-text-color-regular);
}

.detail--card .detail__facts dd {
  font-size: inherit;
  text-align: right;
}

.detail--card .detail__ledger-head {
  margin-top: 4px;
  border-top: 1px solid var(--app-divider);
}

.detail--card .detail__actions {
  border-top: 1px solid var(--app-divider);
}
</style>
