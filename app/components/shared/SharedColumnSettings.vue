<script setup lang="ts" generic="C extends { field: string, label: string }">
import type { MetricCategory } from '~/composables/screener/useFilterSchema'

// 欄位設定：表頭拖曳與表頭小 × 的替代（WCAG 2.1.1／2.5.7），篩選（SharedMetricTable）與觀察清單共用。2026-10-22 從「就地展開」改成
// 彈窗（使用者：「篩選 欄位設定沒有彈窗」，選了篩選與觀察清單一起改），規則同「我的篩選」的管理彈窗：
//   - 改的是草稿：按「儲存」才把整份欄位交給呼叫端（save）；呼叫端檢查完自己的部分再呼叫 close。取消、Esc、× 作廢
//   - 新增欄位在同一個彈窗換一頁挑指標，挑了回到清單，不疊彈窗
//   - 方案額度、重複都寫在彈窗裡，不用彈窗外面的提示（焦點鎖住時鍵盤按不到）；「重設預設欄位」也只改草稿
//   - 篩選頁欄位組合的名稱、移動、刪除不在這裡：2026-10-21 曾併進來（#head「這一組」），11/1 使用者「希望管理 欄位設定 分開」，搬回「顯示欄位」的「管理」
// sheet（篩選頁卡片版面的「欄位 N 個」）：貼底面板，同篩選條件的面板（ScreenerConditionPanel 的 .condition-panel 樣式，篩選頁一定有掛）。
// 2026-11-01 起曾是每一步馬上套用（使用者：「讓多條件或是多欄位的使用手感一樣」）；2026-11-09 使用者看過兩種做法的比較
// （https://claude.ai/artifact/EGAkq3BaUDEPJtmVTq5EyM）選了「都改成草稿+儲存」：一樣是草稿、底部取消／儲存，移除的那一列直接消失
export interface ColumnDraft {
  field: string
  label: string
}

const props = defineProps<{
  columns: C[]
  labelOf: (column: C) => string
  // 新增欄位那一頁可以挑的指標
  categories: MetricCategory[]
  // 最多幾欄（方案額度），到了就不能再加；what 是額度那句話的主詞（「觀察清單欄位」）
  limit?: { max: number, what: string } | null
  // 「重設預設欄位」重設成這一份；不給就沒有這顆
  defaults?: ColumnDraft[]
  // 貼底面板（見上）；不給就是置中的彈窗，手機滿版
  sheet?: boolean
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ save: [columns: ColumnDraft[], close: () => void] }>()

interface Row extends ColumnDraft {
  text: string
}

const uid = useId()
const step = ref<'list' | 'pick'>('list')
const rows = ref<Row[]>([])
// 看得到的說明（重複、額度）；status 是唸給螢幕閱讀器的
const notice = ref<{ text: string, plan: boolean } | null>(null)
const status = ref('')
const listRef = ref<HTMLElement | null>(null)
// 第一次打開才建立對話框（同 SharedMetricColumnPicker）：關著的 el-dialog 在伺服器也會畫出遮罩、配一個 z-index，跟同頁其他對話框的
// 順序在伺服器與瀏覽器對不上（hydration 不一致）
const everOpened = ref(open.value)

watch(open, (value) => {
  if (!value) return
  everOpened.value = true
  step.value = 'list'
  rows.value = props.columns.map(column => ({ field: column.field, label: column.label, text: props.labelOf(column) }))
  notice.value = null
  status.value = ''
})

const sameAsDefaults = computed(() => rows.value.map(row => row.field).join() === (props.defaults ?? []).map(row => row.field).join())

// 列重排、刪掉之後把焦點放回去（被 Vue 換掉的按鈕會把焦點丟到 <body>，也就是彈窗後面）；找不到就落在「新增欄位」
async function focusRow(field: string | null, ...actions: string[]) {
  await nextTick()
  for (const action of actions) {
    const target = listRef.value?.querySelector<HTMLElement>(`[data-field="${field}"] [data-action="${action}"]:not(:disabled)`)
    if (target) return target.focus()
  }
  document.getElementById(`${uid}-add`)?.focus()
}

function say(text: string, visible = false, plan = false) {
  status.value = text
  notice.value = visible ? { text, plan } : null
}

// to 是搬完之後的位置（同 reorder() 的 finishIndex）
function moveTo(from: number, to: number) {
  const next = [...rows.value]
  const [row] = next.splice(from, 1)
  next.splice(to, 0, row!)
  rows.value = next
  say(`「${row!.text}」移到第 ${to + 1} 欄`)
  return row!
}

function move(index: number, offset: -1 | 1) {
  const target = index + offset
  if (!rows.value[target]) return
  const row = moveTo(index, target)
  focusRow(row.field, offset < 0 ? 'up' : 'down', offset < 0 ? 'down' : 'up')
}

// 拖曳換順序（2026-11-04，使用者：「彈窗裡面 底下的欄位 順序 加上拖曳調整位置的功能」）：同側欄（StockPageNavList）的直向拖曳，
// 拖曳中那一列不動、縫發亮、放手才搬。上移／下移照留給鍵盤與觸控；粗指標（手機）不拖，同側欄
const dragKeys = computed(() => rows.value.map(row => ({ field: row.field })))
const { headerClassFor: dragClassFor } = useColumnDrag({
  headerCells: () => Array.from(listRef.value?.children ?? []) as HTMLElement[],
  columns: dragKeys,
  readonly: () => rows.value.length < 2,
  headerClass: 'column-settings__row--draggable',
  canDrag: () => !matchMedia('(pointer: coarse)').matches,
  axis: 'y',
  onReorder: (_updated, from, to) => moveTo(from, to)
})

function remove(index: number) {
  const [row] = rows.value.splice(index, 1)
  const neighbour = rows.value[index] ?? rows.value[index - 1]
  say(`已移除「${row!.text}」`)
  focusRow(neighbour?.field ?? null, 'remove')
}

function startAdd() {
  if (props.limit && rows.value.length >= props.limit.max) {
    say(quotaReachedText(props.limit.what), true, true)
    return
  }
  say('')
  step.value = 'pick'
}

function pick(field: string, label: string) {
  step.value = 'list'
  const existing = rows.value.find(row => row.field === field)
  if (existing) {
    say(`「${existing.text}」已經在表格裡`, true)
    focusRow(field, 'remove')
    return
  }
  rows.value = [...rows.value, { field, label, text: label }]
  say(`已新增「${label}」，在最後一欄`)
  focusRow(field, 'remove')
}

function backToList() {
  step.value = 'list'
  focusRow(null)
}

function resetDefaults() {
  rows.value = (props.defaults ?? []).map(row => ({ ...row, text: row.label }))
  say('已重設為預設欄位，按「儲存」才會生效', true)
}

function save() {
  emit('save', rows.value.map(({ field, label }) => ({ field, label })), () => { open.value = false })
}
</script>

<template>
  <!-- 寬度與手機滿版寫在 CSS（同 SharedMetricColumnPicker）：挑指標那一頁要寬，清單那一頁窄一點 -->
  <el-dialog
    v-if="everOpened"
    v-model="open"
    :title="step === 'pick' ? '新增欄位' : sheet ? '欄位' : '欄位設定'"
    class="column-settings"
    :class="sheet ? ['column-settings--sheet', 'condition-panel', { 'condition-panel--narrow': step === 'list' }] : { 'column-settings--pick': step === 'pick' }"
    :modal-class="sheet ? 'condition-panel-overlay' : undefined"
    :align-center="!sheet"
    destroy-on-close
    lock-scroll
  >
    <div v-show="step === 'list'">
      <ol ref="listRef" class="column-settings__list" aria-label="表格的欄位，由左到右">
        <li v-for="(row, index) in rows" :key="row.field" :data-field="row.field" class="column-settings__row" :class="dragClassFor({ field: row.field }, index)">
          <span class="column-settings__label">
            <!-- 整列都能拖，握把只是提示（同側欄的六點握把）；aria-hidden，鍵盤用上移／下移 -->
            <el-icon v-if="rows.length > 1" class="column-settings__drag" aria-hidden="true" title="拖曳調整順序">
              <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></svg>
            </el-icon>{{ row.text }}
          </span>
          <span class="column-settings__actions">
            <el-button link data-action="up" :disabled="index === 0" :aria-label="`把「${row.text}」上移`" @click="move(index, -1)">上移</el-button>
            <el-button link data-action="down" :disabled="index === rows.length - 1" :aria-label="`把「${row.text}」下移`" @click="move(index, 1)">下移</el-button>
            <el-button link type="danger" data-action="remove" :aria-label="`移除「${row.text}」`" @click="remove(index)">移除</el-button>
          </span>
        </li>
      </ol>
      <div v-if="defaults" class="column-settings__footer">
        <el-button :disabled="sameAsDefaults" @click="resetDefaults">重設預設欄位</el-button>
      </div>
      <p v-if="notice" class="column-settings__notice">
        {{ notice.text }}<NuxtLink v-if="notice.plan" to="/account/plan" class="column-settings__plan">看方案<span aria-hidden="true"> →</span></NuxtLink>
      </p>
    </div>
    <ScreenerIndicatorPickerBody v-if="step === 'pick'" :categories="categories" :active="open && step === 'pick'" :hide-period="false" @select="pick" />
    <p class="visually-hidden" role="status">{{ status }}</p>
    <template #footer>
      <!-- 貼底面板的按鈕同篩選條件面板（large）。新增欄位在左下角（2026-12-06，使用者：「欄位設定 新增欄位按鈕是不是可以放在彈窗的footer
           也就是左下角」），取消、儲存在右邊，同設定範圍的「重置」在左、「上一步／完成」在右 -->
      <div v-if="step === 'list'" class="column-settings__dialog-footer">
        <el-button :id="`${uid}-add`" class="column-settings__add" :size="sheet ? 'large' : undefined" @click="startAdd">＋ 新增欄位</el-button>
        <el-button :size="sheet ? 'large' : undefined" @click="open = false">取消</el-button>
        <el-button type="primary" :size="sheet ? 'large' : undefined" @click="save">儲存</el-button>
      </div>
      <!-- 貼底面板的上一步同篩選條件面板的「上一步：條件清單」 -->
      <el-button v-else :size="sheet ? 'large' : undefined" @click="backToList">{{ sheet ? '上一步：欄位清單' : '上一步' }}</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.column-settings__list {
  margin: 0 0 12px;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--app-divider);
}

.column-settings__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 12px;
  min-height: 56px;
  padding: 4px 0;
  border-bottom: 1px solid var(--app-divider);
}

.column-settings__drag {
  margin-right: 8px;
  font-size: 1.125rem;
  vertical-align: -0.2em;
  color: var(--el-text-color-secondary);
  cursor: grab;
}

.column-settings__row:hover .column-settings__drag {
  color: var(--el-text-color-primary);
}

@media (pointer: coarse) {
  .column-settings__drag {
    display: none;
  }
}

/* 拖曳中（同側欄）：來源列變淡，要插進去的縫發亮 */
.column-settings__row.is-dragging {
  opacity: 0.4;
}

.column-settings__row.is-insert-before {
  box-shadow: inset 0 3px 0 0 var(--el-color-primary);
}

.column-settings__row.is-insert-after {
  box-shadow: inset 0 -3px 0 0 var(--el-color-primary);
}

.column-settings__actions,
.column-settings__footer {
  display: flex;
  flex-wrap: wrap;
  gap: 0 16px;
}

.column-settings__footer {
  gap: 8px;
}

/* 觸控高度 44px（全站規則），el-button 相鄰時的 margin-left 由 gap 取代 */
.column-settings__actions .el-button,
.column-settings__footer .el-button {
  min-height: 44px;
  margin: 0;
}

/* 彈窗的按鈕列：新增欄位靠左，取消、儲存靠右；放不下就整列換行（手機貼底面板的 large 按鈕） */
.column-settings__dialog-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.column-settings__dialog-footer .el-button {
  min-height: 44px;
  margin: 0;
}

.column-settings__add {
  margin-right: auto !important;
}

.column-settings__notice {
  margin: 12px 0 0;
  color: var(--el-text-color-regular);
}

.column-settings__plan {
  margin-left: 4px;
  font-weight: 600;
  color: var(--el-color-primary-dark-2);
}
</style>

<style>
/* 不加 scoped：el-dialog teleport 到 body。清單那一頁 640px；挑指標那一頁同 SharedMetricColumnPicker 的 960px、每一欄 9.5 列 */
.el-dialog.column-settings {
  --el-dialog-width: min(640px, 92vw);
}

.el-dialog.column-settings--pick {
  --el-dialog-width: min(960px, 92vw);
}

@media (min-width: 768px) {
  .el-dialog.column-settings--pick .indicator-dialog {
    max-width: none;
    --indicator-rows: 9.5;
  }
}

/* 手機滿版（同 SharedMetricColumnPicker）：外框固定是整個畫面，清單或挑指標的內容在裡面捲。sheet 是貼底面板（.condition-panel），不滿版 */
@media not all and (min-width: 768px) {
  .el-dialog.column-settings:not(.column-settings--sheet) {
    --el-dialog-width: 100%;
    height: 100%;
    max-height: none;
    margin: 0;
    border-radius: 0;
  }
}
</style>
