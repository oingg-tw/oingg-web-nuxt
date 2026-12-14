<script setup lang="ts">
// 表頭的欄位選單（2026-10-22，使用者：「點擊 表頭 欄位時 參考，要可以展開選單」附一張欄位選單的圖；選了篩選結果表與觀察清單都要）。
// 點表頭不直接排序，打開這個選單。2026-12-15 改成三排（設計待選頁的甲；使用者：「篩選 表頭的下拉選單UIUX可以調整嗎? 他現在高度高，
// 容易破表到顯示器下面去，導致看不到」，看過三版後「我也認為甲」）：原本一長條清單，有期別的欄 10 項、高 470px，1366×768 的筆電上
// 往下超出畫面 260px。現在標題右邊是「移除這一欄」，底下排序、期別、位置各一排分段鈕，按下的那一格就是現在的狀態。
// 篩選結果表與觀察清單、持股的指標檢視（SharedMetricTable）、持股的損益表（HoldingsSymbolTable，只有排序一排）、/holdings/columns
// （SharedSheetGrid）共用。開關由呼叫端控制（open），選單貼在 anchor 旁邊：底下放得下開在底下，不然上面放得下開在上面（停在頁首
// 底下），兩邊都放不下就開在大的那一邊、限高，在選單裡捲。不擋頁面，點外面就關。
// 鍵盤照 APG 的工具列：每一排是一組工具列，Tab 在「移除這一欄」與各排之間跳，一排裡 ←→ Home End 換格、Enter 或空白鍵按下（方向鍵
// 只移焦點，不會一按就排序）；Esc 關閉，從頭尾 Tab 出去也關，焦點回到表頭。
export type ColumnMenuAction = 'ascending' | 'descending' | 'clear' | 'left' | 'right' | 'start' | 'end' | 'remove'
// 同一個指標的期別（2026-12-10，使用者：「篩選結果 表頭 現在有排序的功能，可以加上變更範圍的功能嗎? 比如 河流圖(5年) 改成 河流圖(1年)」）：
// 選了就把這一欄換成那個期別；taken＝表格裡已經有那個期別的欄，不能再選（同一欄不出現兩次）
export interface ColumnMenuPeriod { fieldId: string, label: string, current: boolean, taken: boolean }

const props = defineProps<{
  anchor: HTMLElement | null
  label: string
  // 欄位說明；沒有就不畫（篩選結果表不放，2026-10-22 使用者：「篩選 的 表頭選單 移除說明」）
  description?: string
  // 這一欄目前的排序；undefined＝不能排序
  sort?: 'ascending' | 'descending' | null
  // 持股一定照某一欄排（同卡片的排序列沒有「預設順序」）：排序那一排沒有「不排序」
  sortRequired?: boolean
  // 能不能往左、往右移；undefined＝不能移動（代號、名稱這種固定在左邊的欄）
  moves?: { left: boolean, right: boolean }
  removable?: boolean
  // 兩個以上才畫；undefined＝這一欄不能換（代號、名稱、只能看的表）
  periods?: ColumnMenuPeriod[]
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ action: [action: ColumnMenuAction], period: [fieldId: string] }>()

interface Option {
  key: string
  // 畫面上的字；arrow 是字前後的箭頭（不念）
  text: string
  arrow?: { before?: string, after?: string }
  action?: ColumnMenuAction
  // 期別那一排：換成的欄位 id
  period?: string
  // 按下的那一格（排序、期別）；位置那一排都是一般按鈕
  pressed?: boolean
  disabled?: boolean
}
interface Row { key: string, label: string, options: Option[], note?: string }

const rows = computed<Row[]>(() => {
  const list: Row[] = []
  if (props.sort !== undefined) {
    list.push({ key: 'sort', label: '排序', options: [
      { key: 'ascending', action: 'ascending', text: '由小到大', pressed: props.sort === 'ascending' },
      { key: 'descending', action: 'descending', text: '由大到小', pressed: props.sort === 'descending' },
      ...(props.sortRequired ? [] : [{ key: 'clear', action: 'clear' as const, text: '不排序', pressed: !props.sort }])
    ] })
  }
  const periods = props.periods ?? []
  if (periods.length > 1) {
    const taken = periods.filter(period => period.taken && !period.current).map(period => period.label)
    list.push({
      key: 'period',
      label: '期別',
      options: periods.map(period => ({ key: period.fieldId, period: period.fieldId, text: period.label, pressed: period.current, disabled: period.taken && !period.current })),
      note: taken.length ? `${taken.join('、')}已在表格裡` : undefined
    })
  }
  if (props.moves) {
    list.push({ key: 'move', label: '位置', options: [
      { key: 'start', action: 'start', text: '最前', arrow: { before: '⇤' }, disabled: !props.moves.left },
      { key: 'left', action: 'left', text: '左移', arrow: { before: '←' }, disabled: !props.moves.left },
      { key: 'right', action: 'right', text: '右移', arrow: { after: '→' }, disabled: !props.moves.right },
      { key: 'end', action: 'end', text: '最後', arrow: { after: '⇥' }, disabled: !props.moves.right }
    ] })
  }
  return list
})

// 每一排只有一格在 Tab 的順序裡（roving tabindex）：方向鍵移到哪格就記哪格，沒移過是按下的那格，再來是第一個能按的
const roving = ref<Record<string, string>>({})
function stopOf(row: Row) {
  return roving.value[row.key] ?? (row.options.find(option => option.pressed && !option.disabled) ?? row.options.find(option => !option.disabled) ?? row.options[0])?.key
}

const uid = useId()
const menuRef = ref<HTMLElement | null>(null)
// 第一次打開才建立（同 SharedMetricColumnPicker）：關著的 el-popover 在伺服器也會配一個 z-index，觀察清單同頁還有備註對話框，
// 兩個的順序在伺服器與瀏覽器對調（2002／2003），hydration 不一致（2026-10-22 check-hydration 量到）
const everOpened = ref(open.value)
const placement = ref<'bottom-start' | 'top-start'>('bottom-start')
const maxHeight = ref<number | null>(null)
// 選單與表頭隔 4px，離畫面四邊至少 8px（左右交給 popper 的 preventOverflow：Element 給 0，選單會貼著畫面右緣）
const GAP = 4
const EDGE = 8
const popperOptions = { modifiers: [{ name: 'preventOverflow', options: { padding: EDGE } }] }

function close(returnFocus: boolean) {
  open.value = false
  if (returnFocus) props.anchor?.focus()
}

function choose(option: Pick<Option, 'action' | 'period' | 'pressed' | 'disabled'>) {
  if (option.disabled) return
  close(true)
  // 按下的那格就是現在的樣子，不用再做一次
  if (option.pressed) return
  if (option.period) emit('period', option.period)
  else if (option.action) emit('action', option.action)
}

// Tab 的順序：「移除這一欄」，再來每一排按下的那格
const tabStops = () => [...(menuRef.value?.querySelectorAll<HTMLElement>('button:not([tabindex="-1"])') ?? [])]

function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement
  if (event.key === 'Escape') {
    event.preventDefault()
    close(true)
    return
  }
  if (event.key === 'Tab') {
    const stops = tabStops()
    const index = stops.indexOf(target)
    if (event.shiftKey ? index <= 0 : index === stops.length - 1) {
      event.preventDefault()
      close(true)
    }
    return
  }
  const options = [...(target.closest('[role="toolbar"]')?.querySelectorAll<HTMLElement>('button') ?? [])]
  const index = options.indexOf(target)
  if (index < 0) return
  const next = event.key === 'ArrowRight'
    ? options[(index + 1) % options.length]
    : event.key === 'ArrowLeft'
      ? options[(index - 1 + options.length) % options.length]
      : event.key === 'Home' ? options[0] : event.key === 'End' ? options.at(-1) : undefined
  if (!next) return
  event.preventDefault()
  next.focus()
}

// 點選單外面就關（不搶焦點：人已經點到別的地方了）；點的是表頭本身交給表頭自己（它會再開或換一欄）
function onPointerdown(event: PointerEvent) {
  const target = event.target as Node
  if (menuRef.value?.closest('.column-menu')?.contains(target) || props.anchor?.contains(target)) return
  close(false)
}

// 開在哪一邊、要不要限高：選單整個的高度跟表頭上下剩的空間比。上面算到頁首（加系統狀態橫幅）底下，往上翻不蓋到頁首
function place() {
  const popper = menuRef.value?.closest<HTMLElement>('.column-menu')
  if (!props.anchor || !popper) return
  const box = props.anchor.getBoundingClientRect()
  const root = getComputedStyle(document.documentElement)
  const header = (Number.parseFloat(root.getPropertyValue('--app-header-height')) || 0) + (Number.parseFloat(root.getPropertyValue('--app-banner-height')) || 0)
  const height = popper.scrollHeight + popper.offsetHeight - popper.clientHeight
  const below = innerHeight - box.bottom - GAP - EDGE
  const above = box.top - header - GAP - EDGE
  const side = height <= below || (height > above && below >= above) ? 'bottom-start' : 'top-start'
  placement.value = side
  const room = side === 'bottom-start' ? below : above
  maxHeight.value = height > room ? Math.max(room, 120) : null
}

watch(open, async (value) => {
  if (!value) {
    document.removeEventListener('pointerdown', onPointerdown, true)
    return
  }
  roving.value = {}
  everOpened.value = true
  document.addEventListener('pointerdown', onPointerdown, true)
  await nextTick()
  // 定位跟淡入要一拍；焦點落在第一排按下的那格，沒有排就「移除這一欄」。
  // 對話框的名字是標題：el-popover 只把 title 屬性當名字（還會多畫一行標題），aria-labelledby 傳不到它畫的那一層，打開時自己補上
  requestAnimationFrame(() => {
    menuRef.value?.closest('.column-menu')?.setAttribute('aria-labelledby', `${uid}-title`)
    place()
    ;(menuRef.value?.querySelector<HTMLElement>('[role="toolbar"] [tabindex="0"]') ?? tabStops()[0])?.focus({ preventScroll: true })
  })
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerdown, true))

// Element 只管目前貼著的表頭：換到別欄時把上一個表頭的 aria-haspopup、aria-expanded 拿掉，那個表頭就念不出「會打開對話框」。放回去
watch(() => props.anchor, (_, previous) => {
  previous?.setAttribute('aria-haspopup', 'dialog')
  previous?.setAttribute('aria-expanded', 'false')
}, { flush: 'post' })
</script>

<template>
  <el-popover
    v-if="everOpened"
    :visible="open"
    :virtual-ref="anchor ?? undefined"
    virtual-triggering
    :placement="placement"
    :fallback-placements="[]"
    :offset="GAP"
    :popper-options="popperOptions"
    width="22.5rem"
    :show-arrow="false"
    :popper-style="maxHeight ? { maxHeight: `${maxHeight}px` } : undefined"
    popper-class="column-menu"
    role="dialog"
  >
    <div ref="menuRef" @keydown="onKeydown">
      <div class="column-menu__head">
        <div class="column-menu__heading">
          <p :id="`${uid}-title`" class="column-menu__title">{{ label }}</p>
          <p v-if="description" class="column-menu__description">{{ description }}</p>
        </div>
        <el-button v-if="removable" type="danger" text class="column-menu__remove" @click="choose({ action: 'remove' })">移除這一欄</el-button>
      </div>
      <div v-if="rows.length" class="column-menu__rows">
        <div v-for="row in rows" :key="row.key" class="column-menu__row">
          <span :id="`${uid}-${row.key}`" class="column-menu__label">{{ row.label }}</span>
          <div role="toolbar" :aria-labelledby="`${uid}-${row.key}`" class="column-menu__options">
            <button
              v-for="option in row.options"
              :key="option.key"
              type="button"
              class="column-menu__option"
              :tabindex="option.key === stopOf(row) ? 0 : -1"
              :aria-pressed="option.pressed"
              :aria-disabled="option.disabled ? 'true' : undefined"
              @focus="roving[row.key] = option.key"
              @click="choose(option)"
            >
              <span v-if="option.arrow?.before" aria-hidden="true">{{ option.arrow.before }}</span>{{ option.text }}<span v-if="option.arrow?.after" aria-hidden="true">{{ option.arrow.after }}</span>
            </button>
          </div>
          <p v-if="row.note" class="column-menu__note">{{ row.note }}</p>
        </div>
      </div>
    </div>
  </el-popover>
</template>

<style>
/* 不加 scoped：el-popover teleport 到 body。高度不夠時（place() 寫的 max-height）在選單裡捲，捲到底不帶著頁面捲 */
.el-popover.column-menu {
  padding: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.column-menu__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 8px 8px 16px;
  border-bottom: 1px solid var(--app-divider);
}

.column-menu__heading {
  min-width: 0;
}

.column-menu__title {
  margin: 0;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

/* 長的說明（市值有八行）會把選項推到很下面：畫面上最多三行，螢幕閱讀器照樣念全文 */
.column-menu__description {
  display: -webkit-box;
  margin: 4px 0 0;
  overflow: hidden;
  color: var(--el-text-color-regular);
  line-height: 1.5;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
}

.column-menu__remove {
  flex: none;
}

.column-menu__rows {
  display: grid;
  gap: 8px;
  padding: 12px 16px;
}

/* 一排：左邊小字的排名（排序、期別、位置），右邊一組分段鈕；期別換行的說明在分段鈕底下 */
.column-menu__row {
  display: grid;
  grid-template-columns: 2.5em minmax(0, 1fr);
  align-items: center;
  column-gap: 8px;
}

.column-menu__label {
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

/* 分段鈕：跟全站的分段鈕同一個樣子（element-plus.css 的「分段鈕」那段，2026-12-15 設計待選頁的丙）：一條淡底的軌道、內縮 3px，
   選項透明、圓角 6px，滑過鋪一層淡底，按下的實心主色；整組是控制項高度。選項等寬，期別多到一排放不下時折行，每一行照樣填滿 */
.column-menu__options {
  display: flex;
  flex-wrap: wrap;
  padding: 3px;
  border-radius: var(--el-border-radius-base);
  background: var(--app-tonal);
}

.column-menu__option {
  display: inline-flex;
  flex: 1 1 0;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: calc(var(--app-control-height) - 6px);
  padding: 0 8px;
  font: inherit;
  font-weight: 500;
  white-space: nowrap;
  color: var(--el-text-color-regular);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
}

.column-menu__option:hover:not([aria-disabled='true'], [aria-pressed='true']) {
  color: var(--el-text-color-primary);
  background: var(--app-tonal);
}

.column-menu__option[aria-pressed='true'] {
  color: var(--app-on-primary);
  background: var(--el-color-primary);
}

.column-menu__option[aria-disabled='true'] {
  color: var(--el-text-color-placeholder);
  cursor: not-allowed;
}

.column-menu__option:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}

.column-menu__note {
  grid-column: 2;
  margin: 4px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

/* Windows 高對比：底色換成系統色，按下的那格要自己畫 Highlight 才看得出來（同全站分段鈕，CLAUDE.md 的 forced colors 那列） */
@media (forced-colors: active) {
  .column-menu__option[aria-pressed='true'] {
    forced-color-adjust: none;
    color: HighlightText;
    background: Highlight;
  }

  .column-menu__option[aria-disabled='true'] {
    color: GrayText;
  }
}
</style>
