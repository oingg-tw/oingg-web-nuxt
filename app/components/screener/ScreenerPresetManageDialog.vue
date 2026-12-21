<script setup lang="ts">
import { Bottom, CopyDocument, Delete, Top } from '@element-plus/icons-vue'
import type { PresetChanges, PresetDraftRow } from '~/utils/preset-changes'
import type { PresetSelectItem } from './ScreenerPresetSelect.vue'

// 「我的篩選」的「管理」（2026-10-22，使用者在三個做法裡選 B 彈窗，方案頁 claude.ai/artifact/Jqhk3ntFqsVKt8fs8Wkdgw；同日：「如果用彈窗
// 改名 就 不用倒數了」）。彈窗裡改的是草稿：按「儲存」才一起套用，按「取消」、Esc 或關掉就全部作廢。
//   - 上移、下移、複製、刪除整個彈窗只有一排，接在選到那一組的正下方；打開時選在第一組，點別組或點進它的名稱框就搬過去（2026-12-22
//     設計待選頁 #preset-below 的甲，使用者：「希望預設focus第一組，同時控制項要顯示在被focus的選項正下方，照樣才直觀」）。原本每列四個
//     字按鈕，五組就是二十個；同一天先做成彈窗最上面一排，跟選到的那一組隔了幾列。握把點開選單那一版沒採用（「避免彈窗又下拉」）
//   - 刪除不用 10 秒倒數：那一列留在原位畫刪除線、標「儲存後刪除」，旁邊有「復原」。全站的復原提示在彈窗外面，焦點鎖住時鍵盤按不到（方案頁實測）
//   - 名稱直接在列上改，不另開改名對話框（不疊彈窗）
//   - 上移、下移是真按鈕（WCAG 2.5.7），按完焦點留在那顆鈕；移到頂或底那顆不能按了，焦點換到另一顆
//   - 內建、未儲存的那幾組固定在最前面、不能改、不能選；最後一組不能刪
//   - 名稱框按 Enter 就是「儲存」（2026-10-24，使用者：「管理我的篩選 連續按下enter 要視同儲存」）：清單是一個表單，「儲存」是它的送出鈕，
//     交給瀏覽器的隱式送出——注音、倉頡選字確認的那一下 Enter 瀏覽器不會拿來送出，選完再按一次才存
//   - 「複製」（2026-11-02，使用者：「管理我的篩選 彈跳視窗 要多一個 複製 按鈕」，同日顯示欄位的管理也加）：原本那一組下面多一列副本、
//     名稱框裡標「新」、名稱可以先改，同樣按「儲存」才建立；副本的「刪除」直接拿掉那一列（還沒建立，沒有東西要復原）
// 套用順序（改名 → 複製 → 刪除 → 排序）由 ScreenerPageShell 負責
// 手機從下延展、桌機置中（2026-11-02，.condition-panel）：手機置中的彈窗裡有名稱框，鍵盤一彈起就把彈窗往上擠
interface Row extends PresetDraftRow {
  unsaved: boolean
}

const props = defineProps<{ label: string, items: PresetSelectItem[] }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ save: [changes: PresetChanges] }>()

const uid = useId()
const rows = ref<Row[]>([])
const errors = ref<Record<string, string>>({})
const status = ref('')
const selectedId = ref<string | null>(null)
const listRef = ref<HTMLElement | null>(null)
// 第一次打開才建立對話框（同 SharedColumnSettings）：關著的 el-dialog 在伺服器也會畫出遮罩、配一個 z-index，跟同頁其他對話框的
// 順序在伺服器與瀏覽器對不上（hydration 不一致）
const everOpened = ref(open.value)

// 每次打開都從目前的清單重來（上次沒儲存的草稿不留）
watch(open, (value) => {
  if (!value) return
  everOpened.value = true
  rows.value = props.items.map(item => ({
    id: item.id,
    name: item.name,
    original: item.name,
    editable: item.editable !== false,
    removed: false,
    unsaved: !!item.unsaved
  }))
  errors.value = {}
  status.value = ''
  selectedId.value = rows.value.find(row => row.editable)?.id ?? null
})

const standing = computed(() => rows.value.filter(row => !row.removed).length)
const nameOf = (row: Row) => row.name.trim() || row.original

const rowEl = (id: string | null) => listRef.value?.querySelector<HTMLElement>(`[data-id="${id}"]`)

function select(row: Row) {
  if (!row.editable || row.removed || row.id === selectedId.value) return
  selectedId.value = row.id
  // 清單要捲的時候，最下面那一組的工具列會落在看不到的地方
  nextTick(() => rowEl(row.id)?.scrollIntoView({ block: 'nearest' }))
}

function canMove(index: number, offset: -1 | 1): boolean {
  const row = rows.value[index]
  const neighbor = rows.value[index + offset]
  return !!row && row.editable && !row.removed && !!neighbor && neighbor.editable
}

// 按完之後焦點放在那一列的鈕；那顆不能按了（移到頂、底）就換下一個候選。被 Vue 搬走、換掉或停用的按鈕會把焦點丟到 <body>，也就是彈窗後面
async function focusAction(id: string | null, ...actions: string[]) {
  await nextTick()
  for (const action of actions) {
    const target = rowEl(id)?.querySelector<HTMLElement>(`[data-action="${action}"]:not(:disabled)`)
    if (target) return target.focus()
  }
}

function move(index: number, offset: -1 | 1) {
  if (!canMove(index, offset)) return
  const list = [...rows.value]
  const [row] = list.splice(index, 1)
  list.splice(index + offset, 0, row!)
  rows.value = list
  status.value = `「${nameOf(row!)}」移到第 ${index + offset + 1} 個`
  focusAction(row!.id, offset < 0 ? 'up' : 'down', offset < 0 ? 'down' : 'up')
}

function remove(row: Row) {
  if (standing.value <= 1) return
  if (row.copyOf) return dropCopy(row)
  row.removed = true
  status.value = `「${row.original}」會在儲存後刪除`
  focusAction(row.id, 'restore')
}

function restore(row: Row) {
  row.removed = false
  selectedId.value = row.id
  status.value = `已復原「${row.original}」`
  focusAction(row.id, 'remove')
}

let copySeq = 0
function copy(source: Row) {
  const sourceName = nameOf(source)
  const name = `${sourceName} 的副本`.slice(0, 20)
  const row: Row = { id: `copy-${++copySeq}`, name, original: name, editable: true, removed: false, unsaved: false, copyOf: source.id }
  const list = [...rows.value]
  list.splice(list.indexOf(source) + 1, 0, row)
  rows.value = list
  selectedId.value = row.id
  status.value = `已複製「${sourceName}」，儲存後建立「${name}」`
  // 焦點進副本的名稱框：多半接著要改名
  nextTick(() => document.getElementById(`${uid}-${row.id}`)?.focus())
}

function dropCopy(row: Row) {
  rows.value = rows.value.filter(item => item !== row)
  selectedId.value = row.copyOf!
  status.value = `不建立「${nameOf(row)}」`
  focusAction(row.copyOf!, 'copy', 'remove')
}

function save() {
  errors.value = presetNameErrors(rows.value)
  const invalid = Object.keys(errors.value)[0]
  if (invalid) {
    selectedId.value = invalid
    document.getElementById(`${uid}-${invalid}`)?.focus()
    return
  }
  emit('save', presetChanges(props.items.map(item => item.id), rows.value))
  open.value = false
}
</script>

<template>
  <el-dialog
    v-if="everOpened"
    v-model="open"
    :title="`管理${label}`"
    class="preset-manage condition-panel condition-panel--narrow"
    modal-class="condition-panel-overlay"
    @opened="focusAction(selectedId, 'up', 'down', 'copy', 'remove')"
  >
    <form :id="`${uid}-form`" @submit.prevent="save">
      <ul ref="listRef" class="preset-manage__list">
        <li
          v-for="(row, index) in rows"
          :key="row.id"
          :data-id="row.id"
          class="preset-manage__row"
          :class="{ 'is-selected': row.id === selectedId }"
          @mousedown.self.prevent
          @focusin="select(row)"
          @click="select(row)"
        >
          <template v-if="row.removed">
            <span class="preset-manage__name preset-manage__name--removed"><s>{{ row.original }}</s><span class="preset-manage__tag">儲存後刪除</span></span>
            <el-button data-action="restore" :aria-label="`復原「${row.original}」`" @click="restore(row)">復原</el-button>
          </template>
          <template v-else-if="row.editable">
            <label :for="`${uid}-${row.id}`" class="visually-hidden">「{{ row.original }}」的名稱{{ row.copyOf ? '（儲存後建立）' : '' }}</label>
            <el-input
              :id="`${uid}-${row.id}`"
              v-model="row.name"
              class="preset-manage__input"
              :maxlength="20"
              :aria-invalid="errors[row.id] ? 'true' : undefined"
              :aria-describedby="errors[row.id] ? `${uid}-${row.id}-error` : undefined"
            >
              <template v-if="row.copyOf" #suffix><span class="preset-manage__tag" aria-hidden="true">新</span></template>
            </el-input>
            <p v-if="errors[row.id]" :id="`${uid}-${row.id}-error`" class="preset-manage__error">{{ errors[row.id] }}</p>
            <!-- 不用 role="toolbar"：那要方向鍵在鈕之間移動（APG），這裡照一般的 Tab。click.stop：複製之後選到的是副本，傳到列上又會選回這一組 -->
            <div v-if="row.id === selectedId" class="preset-manage__tools" role="group" :aria-label="`對「${nameOf(row)}」`" @click.stop>
              <el-button :icon="Top" data-action="up" :disabled="!canMove(index, -1)" :aria-label="`把「${nameOf(row)}」上移`" @click="move(index, -1)">上移</el-button>
              <el-button :icon="Bottom" data-action="down" :disabled="!canMove(index, 1)" :aria-label="`把「${nameOf(row)}」下移`" @click="move(index, 1)">下移</el-button>
              <el-button :icon="CopyDocument" data-action="copy" :disabled="!!row.copyOf" :aria-label="`複製「${nameOf(row)}」`" @click="copy(row)">複製</el-button>
              <el-button :icon="Delete" data-action="remove" :disabled="standing <= 1" :aria-label="`刪除「${nameOf(row)}」`" @click="remove(row)">刪除</el-button>
            </div>
          </template>
          <span v-else class="preset-manage__name preset-manage__name--fixed">
            {{ row.name }}<span class="preset-manage__note">{{ row.unsaved ? '（未儲存，存起來之後才能管理）' : '（內建，不能改）' }}</span>
          </span>
        </li>
      </ul>
    </form>
    <p class="visually-hidden" role="status">{{ status }}</p>
    <!-- 一組都不能改（訪客、只有內建那一組）就沒有東西可存 -->
    <template #footer>
      <template v-if="rows.some(row => row.editable)">
        <el-button @click="open = false">取消</el-button>
        <el-button type="primary" native-type="submit" :form="`${uid}-form`">儲存</el-button>
      </template>
      <el-button v-else @click="open = false">關閉</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
/* 四顆一樣寬排一排。圖示加兩個字一顆要 3em＋14px（圖示 1em、間距 6px、左右內距 8px），四顆加三個間距是 12em＋80px：字級 100% 要 17rem，
   110%、120% 要 16.5、16.2rem。320 的手機剛好 17rem，再窄就只寫字，手機優先：不支援容器查詢的瀏覽器也是只寫字 */
.preset-manage__tools {
  container-type: inline-size;
  display: flex;
  flex-basis: 100%;
  gap: 8px;
  padding-bottom: 4px;
  /* 剛搬過來的 0.3 秒不收點擊：選下面那一組時它往上移一排，這排剛好落在指標底下，點兩下選字的第二下會按到「上移」或「刪除」。
     那一下落在列上，列的 mousedown.self.prevent 讓焦點留在名稱框。時間寫在 delay：全站的減少動態只縮短 duration */
  animation: preset-tools-arrive 1ms 0.3s backwards;
}

@keyframes preset-tools-arrive {
  from {
    pointer-events: none;
  }
}

.preset-manage__tools .el-button {
  flex: 1 1 0;
  min-width: 0;
  margin: 0;
  padding-inline: 4px;
}

.preset-manage__tools .el-button :deep(.el-icon) {
  display: none;
}

.preset-manage__tools .el-button :deep(.el-icon + span) {
  margin-left: 0;
}

@container (min-width: 17rem) {
  .preset-manage__tools .el-button :deep(.el-icon) {
    display: inline-flex;
  }

  .preset-manage__tools .el-button :deep(.el-icon + span) {
    margin-left: 6px;
  }
}

.preset-manage__list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* 選到的那一列：淡色底加左邊一條主色線（線用 inset 陰影，不佔寬度，選到前後名稱框不會動） */
.preset-manage__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  padding: 4px 8px;
  border-radius: var(--el-border-radius-base);
  box-shadow: inset 3px 0 0 transparent;
}

.preset-manage__row.is-selected {
  background: var(--el-color-primary-light-9);
  box-shadow: inset 3px 0 0 var(--el-color-primary);
}

.preset-manage__input,
.preset-manage__name {
  flex: 1 1 0;
  min-width: 0;
}

/* 跟名稱框裡的字對齊（框的左內距 11px＋1px 框） */
.preset-manage__name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-height: var(--app-control-height);
  padding-inline: 12px;
  overflow-wrap: anywhere;
}

.preset-manage__name--removed s,
.preset-manage__name--fixed,
.preset-manage__note {
  color: var(--el-text-color-secondary);
}

.preset-manage__row .el-button {
  margin: 0;
}

.preset-manage__tag {
  flex: none;
  padding: 0 6px;
  border-radius: 4px;
  background: var(--app-tonal);
  color: var(--el-text-color-secondary);
  font-size: 0.8125rem;
  line-height: 1.5rem;
}

.preset-manage__error {
  flex-basis: 100%;
  margin: 0;
  color: var(--el-color-danger);
}

/* Windows 高對比：底色會被系統換掉，選到的那一列另外畫一道框 */
@media (forced-colors: active) {
  .preset-manage__row.is-selected {
    outline: 2px solid Highlight;
    outline-offset: -2px;
  }
}
</style>
