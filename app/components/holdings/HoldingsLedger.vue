<script setup lang="ts">
// 一檔持股的交易紀錄，展開在那一列下面（桌機在 el-table 的展開列裡、手機在卡片裡）。持股明細與已實現損益（唯讀）共用。
//
// 2026-12-24 重新設計（使用者：「持股明細展開以後 視覺上是髒髒亂亂的」，看過三輪設計圖選丙，
// https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL #holding-detail）：
//   - 展開只有交易，一整條、不分左右；欄寬跟著上面那張表（columns），數字排在同一欄底下
//   - 沒有備註欄：系統記的（配股、減資、分割）在旁邊放一個說明圖示，讀者自己打的備註點開那一筆就看得到
//   - 每一筆最後直接有編輯、刪除（灰色圖示，「不用再開合」），整列點下去也開編輯；手機放不下，只有箭頭，刪除在編輯視窗裡
//   - 刪除整檔與記一筆藏在展開裡：電腦在表頭那一行，手機在最下面
//   - 樣子就是全站的表格（.seo-table，main.css）：表頭是分組列的淡色帶、交易是一般的列，左右緣、字、滑過的底色都跟上面同一套
//     （同一天，使用者：「這個表格元件的風格請一致，他現在看起來是拼裝的」）；按鈕都是上面「明細」那種金色文字
//   - 總成本、已實現損益這些「這一檔」的數字在上面那張表、手機在卡片上面那一串（使用者：「手機版的現在持有 已經賣出 那邊總覺得可以
//     設計得更好」），這裡只有交易；平板的表格放不下的，最後多一列「現在持有」
import { ArrowRight, Delete, EditPen, InfoFilled, Plus } from '@element-plus/icons-vue'
import type { Holding, Transaction } from '~/composables/holdings/holdings-model'

const props = withDefaults(defineProps<{
  // undefined ＝ 載入中；'failed' ＝ 讀不到
  entries: Transaction[] | 'failed' | undefined
  // 重讀這一檔的紀錄。是函式不是事件：全站讀取失敗的重試要等它讀完才判斷成敗
  reload: () => Promise<unknown>
  // 「台積電 2330」
  label: string
  variant?: 'table' | 'card'
  // 上面那張表前四欄的寬度（px，HoldingsSymbolTable 量的）；還沒量到是空的，欄寬就平均分
  columns?: number[]
  // 已實現損益頁用：唯讀、只列到期間結束日，期間內的賣出加註「（期間內）」——用文字標，不只靠顏色
  readonly?: boolean
  range?: [string, string]
  // 持股明細的表格給：最後那一列「現在持有」用。facts 是上面那張表放不下的數字（平板的收盤價、預估年股利），寫在右邊
  holding?: Holding
  facts?: { label: string; value: string }[]
}>(), { variant: 'table', columns: () => [], facts: () => [] })

const emit = defineEmits<{
  record: []
  removeHolding: []
  edit: [transaction: Transaction]
  remove: [transaction: Transaction, label: string]
}>()

// 讀不到時交給全站的讀取失敗提示（AppLoadFailureDialog，2026-10-08），重讀交給父層
const ledgerKey = `holdings-ledger:${useId()}`
watchLoadFailure(ledgerKey, () => props.entries === 'failed', () => props.reload(), { scope: 'section' })

const isCard = computed(() => props.variant === 'card')
const sorted = computed(() => (Array.isArray(props.entries) ? [...props.entries] : [])
  .filter(entry => !props.range || entry.tradeDate <= props.range[1])
  .sort((a, b) => b.tradeDate.localeCompare(a.tradeDate)))

// 全部帳戶模式、而且不只一個帳戶時，每一筆標出是哪個帳戶的（2026-10-19）
const { portfolios, selected } = useHoldingsPortfolios()
function accountOf(transaction: Transaction): string | null {
  if (selected.value || portfolios.value.length < 2) return null
  return portfolios.value.find(portfolio => portfolio.id === transaction.portfolioId)?.name ?? null
}

function wordOf(transaction: Transaction): string {
  const inRange = props.range && transaction.action === 'SELL' && transaction.tradeDate >= props.range[0] && transaction.tradeDate <= props.range[1]
  return `${ledgerWord(transaction)}${inRange ? '（期間內）' : ''}`
}

const feeText = (transaction: Transaction): string | null => (isSystemEntry(transaction) || transaction.costUnknown ? null : groupThousands(transaction.fee + transaction.tax))
// 日期下面那一行小字：手機沒有費稅那一欄，寫在這裡
const subText = (transaction: Transaction): string => [isCard.value && feeText(transaction) !== null ? `費稅 ${feeText(transaction)}` : null, accountOf(transaction)].filter(Boolean).join('・')

type NumberColumn = 'price' | 'quantity' | 'fee'
const NUMBER_LABELS: Record<NumberColumn, string> = { price: '成交價', quantity: '股數', fee: '費稅' }
const numberColumns = computed<NumberColumn[]>(() => (isCard.value ? ['quantity', 'price'] : ['price', 'quantity', 'fee']))
function numberText(column: NumberColumn, transaction: Transaction): string {
  if (column === 'fee') return feeText(transaction) ?? '－'
  if (column === 'price') return isSystemEntry(transaction) ? '－' : transaction.costUnknown ? '不明' : groupThousands(transaction.price)
  const change = transaction.capitalReduction ?? transaction.splitEvent
  return change ? `${groupThousands(change.heldBefore)} → ${groupThousands(change.heldAfter)}` : groupThousands(transaction.quantity)
}
// 整列的格數：日期、數字欄、最後的動作
const columnCount = computed(() => 1 + numberColumns.value.length + (props.readonly ? 0 : 1))

const editable = (transaction: Transaction) => !props.readonly && !isSystemEntry(transaction)
const entryLabel = (transaction: Transaction) => ledgerEntryLabel(transaction, props.label)
// 整列點下去開編輯；點到按鈕、說明圖示的交給它們自己。鍵盤與讀屏器用最後那顆編輯
function onRowClick(transaction: Transaction, event: MouseEvent) {
  if (editable(transaction) && !(event.target as HTMLElement).closest('button')) emit('edit', transaction)
}

// 成本不明的股數寬的表格也要說，不讓人以為均價涵蓋全部
const heldFacts = computed(() => [
  ...props.facts,
  ...(props.holding?.costUnknownQuantity ? [{ label: '成本不明', value: `${groupThousands(props.holding.costUnknownQuantity)} 股` }] : [])
])
const averageText = computed(() => (props.holding?.averageCost == null ? '不明' : groupThousands(props.holding.averageCost.toFixed(2))))
</script>

<template>
  <div class="ledger" :class="`ledger--${variant}`">
    <table class="seo-table ledger__table">
      <caption class="visually-hidden">{{ label }}的交易紀錄</caption>
      <colgroup v-if="!isCard && columns.length">
        <col v-for="(width, index) in columns" :key="index" :style="{ width: `${index ? width : width + 1}px` }">
        <col>
      </colgroup>
      <thead>
        <tr class="seo-table__group">
          <th scope="col">{{ Array.isArray(entries) ? `${sorted.length} 筆交易` : '交易' }}</th>
          <th v-for="column in numberColumns" :key="column" scope="col" class="seo-table__num">{{ NUMBER_LABELS[column] }}</th>
          <td v-if="!readonly && isCard" />
          <td v-else-if="!readonly" class="ledger__head-actions">
            <div class="ledger__actions">
              <el-button text type="primary" :icon="Delete" class="ledger__drop" :aria-label="`刪除這檔：${label}（含所有交易紀錄）`" @click="emit('removeHolding')">刪除這檔</el-button>
              <el-button text type="primary" :icon="Plus" :aria-label="`記一筆：${label}`" @click="emit('record')">記一筆</el-button>
            </div>
          </td>
        </tr>
      </thead>
      <tbody>
        <template v-if="entries === undefined">
          <tr v-for="index in 2" :key="index" aria-hidden="true"><td :colspan="columnCount"><span class="app-skeleton app-skeleton--flow">2026-01-01 買進</span></td></tr>
        </template>
        <!-- 讀不到：彈窗會說明並自動重讀；留空佔住這一支 -->
        <template v-else-if="entries === 'failed'" />
        <tr v-else-if="!sorted.length"><td :colspan="columnCount">{{ range ? '期間結束前沒有交易紀錄' : '這一檔沒有交易紀錄' }}</td></tr>
        <tr v-for="transaction in sorted" :key="transaction.id" :class="{ 'ledger__row--editable': editable(transaction) }" @click="onRowClick(transaction, $event)">
          <th scope="row">
            {{ transaction.tradeDate }} <span class="ledger__word">{{ wordOf(transaction) }}<el-popover v-if="isSystemEntry(transaction)" trigger="click" placement="bottom-start" :width="280" :popper-options="{ modifiers: [{ name: 'preventOverflow', options: { padding: 16 } }] }">
              <template #reference>
                <button type="button" class="ledger__tool ledger__info" :aria-label="`說明：${entryLabel(transaction)}`"><el-icon size="1rem" aria-hidden="true"><InfoFilled /></el-icon></button>
              </template>
              <p v-for="line in systemEntryNotes(transaction)" :key="line" class="ledger__note">{{ line }}</p>
            </el-popover></span>
            <span v-if="subText(transaction)" class="seo-table__sub">{{ subText(transaction) }}</span>
          </th>
          <td v-for="column in numberColumns" :key="column" class="seo-table__num">{{ numberText(column, transaction) }}</td>
          <td v-if="!readonly" class="ledger__tools">
            <template v-if="editable(transaction)">
              <button type="button" class="ledger__tool" :aria-label="`編輯：${entryLabel(transaction)}`" @click="emit('edit', transaction)"><el-icon size="1rem" aria-hidden="true"><ArrowRight v-if="isCard" /><EditPen v-else /></el-icon></button>
              <button v-if="!isCard" type="button" class="ledger__tool ledger__tool--delete" :aria-label="`刪除：${entryLabel(transaction)}`" @click="emit('remove', transaction, entryLabel(transaction))"><el-icon size="1rem" aria-hidden="true"><Delete /></el-icon></button>
            </template>
          </td>
        </tr>
      </tbody>
      <tfoot v-if="!isCard && holding && Array.isArray(entries) && heldFacts.length">
        <tr class="seo-table__group">
          <th scope="row">現在持有</th>
          <td v-for="column in numberColumns" :key="column" class="seo-table__num">{{ column === 'price' ? averageText : column === 'quantity' ? groupThousands(holding.quantity) : '' }}</td>
          <td><span class="ledger__facts"><span v-for="fact in heldFacts" :key="fact.label"><i>{{ fact.label }}</i> {{ fact.value }}</span></span></td>
        </tr>
      </tfoot>
    </table>
    <div v-if="!readonly && isCard" class="ledger__actions">
      <el-button text type="primary" :icon="Plus" :aria-label="`記一筆：${label}`" @click="emit('record')">記一筆</el-button>
      <el-button text type="primary" :icon="Delete" class="ledger__drop" :aria-label="`刪除這檔：${label}（含所有交易紀錄）`" @click="emit('removeHolding')">刪除這檔</el-button>
    </div>
  </div>
</template>

<style scoped>
/* 欄寬跟著上面那張表：第一欄多 1px，是 el-table 看不見的展開欄。el-table 的格子會在數字中間折行，這裡不要 */
.ledger__table {
  table-layout: fixed;
  line-height: 24px;
  word-break: normal;
}

/* 展開列自己有底線，最後一列不再畫 */
.ledger--table .ledger__table > :last-child > tr:last-child > * {
  border-bottom: 0;
}

.ledger__table thead tr > * {
  vertical-align: middle;
}

/* 日期跟「買進」中間隔 8px（空格再加寬，換行時不會縮排）；放不下一行時整個詞換到下一行。說明圖示伸進右邊的留白，不算在這一行的寬度裡 */
.ledger__table tbody th {
  padding-right: 0;
  font-weight: 400;
  white-space: normal;
  word-spacing: 4px;
}

.ledger__word {
  display: inline-block;
}

.ledger__table .seo-table__sub {
  word-spacing: normal;
}

/* 卡片裡表身的最後一列照全站不畫底線；下面還有「現在持有」時補回來 */
.ledger__table tfoot tr:first-child > * {
  border-top: 1px solid var(--app-divider);
}

.ledger__row--editable {
  cursor: pointer;
}

.ledger__tools {
  text-align: right;
}

/* 圖示鈕：滑鼠 24px；觸控 44px，用負的 margin 伸到列的留白裡，不把列撐高。圖示本身的右緣貼齊「明細」 */
.ledger__tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--el-border-radius-base);
  background: none;
  color: var(--el-text-color-secondary);
  vertical-align: top;
  cursor: pointer;
}

.ledger__tool:last-child:not(.ledger__info) {
  margin-right: -4px;
}

.ledger__tool + .ledger__tool {
  margin-left: 8px;
}

.ledger__tool:hover {
  color: var(--el-color-primary);
}

.ledger__tool--delete:hover,
.ledger__drop:hover {
  color: var(--el-color-danger);
}

.ledger__tool:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.ledger__info {
  margin: 0 -26px 0 2px;
}

@media (pointer: coarse) {
  .ledger__tool,
  .ledger__tool:last-child:not(.ledger__info) {
    width: 44px;
    height: 44px;
    margin: -10px -14px -10px 0;
  }

  .ledger__info {
    margin: -10px -36px -10px -8px;
  }
}

.ledger__note {
  margin: 0;
  font-size: 1rem;
  line-height: 1.5;
  text-align: left;
  color: var(--el-text-color-primary);
}

.ledger__note + .ledger__note {
  margin-top: 4px;
}

/* 表頭那一行的按鈕不把色帶撐高 */
.ledger__table .ledger__head-actions {
  padding-block: 0;
}

.ledger__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.ledger__actions .el-button {
  margin: 0;
  padding-inline: 8px;
}

.ledger__actions .el-button:last-child {
  margin-right: -8px;
}

.ledger__facts {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0 20px;
}

.ledger__facts > span {
  white-space: nowrap;
}

.ledger__facts i {
  margin-right: 4px;
  font-style: normal;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

/* 手機卡片：表格拉到卡片的左右緣，色帶才是一整條；欄寬照內容 */
.ledger--card .ledger__table {
  width: calc(100% + 32px);
  margin-inline: -16px;
  table-layout: auto;
  border-top: 1px solid var(--app-divider);
}

.ledger--card .ledger__tools {
  width: 44px;
}

/* 數字欄剛好放得下數字，其餘給日期：日期、買賣排得進一行 */
.ledger--card .ledger__table thead th:first-child {
  width: 100%;
}

.ledger--card .ledger__actions {
  justify-content: space-between;
  padding-top: 8px;
}

.ledger--card .ledger__actions .el-button:first-child {
  margin-left: -8px;
}
</style>
