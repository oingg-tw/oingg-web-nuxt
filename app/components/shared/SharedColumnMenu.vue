<script setup lang="ts">
// 表頭的欄位選單（2026-10-22，使用者：「點擊 表頭 欄位時 參考，要可以展開選單」附一張欄位選單的圖；選了篩選結果表與觀察清單都要）。
// 點表頭不再直接排序，打開這個選單：最上面是欄名與指標說明（名字很像的兩支看得出是哪一支，例如即時與季資料的本益成長比），
// 下面是排序、移動、移除。篩選結果表（SharedMetricTable，貼在表頭按鈕旁）與觀察清單（SharedSheetGrid，貼在表頭格旁）共用。
// 開關由呼叫端控制（open），選單貼在 anchor 旁邊。鍵盤照 APG 的選單：打開時焦點到目前的排序或第一項、↑↓ Home End 移動、
// Esc 或 Tab 關掉並回到表頭；點選單外面也會關。
// 2026-12-15 改過三排分段鈕（設計待選頁的甲），2026-12-21 換回這一條清單（使用者：「篩選表頭的彈窗uiux太爛了，還不如前面一版本來的
// 直覺」）。當初改版的原因（有期別的欄 10 項、高 470px，1366×768 的筆電往下超出畫面 260px）交給定位：底下放得下開在底下，不然上面
// 放得下開在上面（停在頁首底下），兩邊都放不下就開在大的那一邊、限高，在選單裡捲；離畫面四邊至少 8px。
export type ColumnMenuAction = 'ascending' | 'descending' | 'clear' | 'left' | 'right' | 'start' | 'end' | 'remove'
// 同一個指標的期別（2026-12-10，使用者：「篩選結果 表頭 現在有排序的功能，可以加上變更範圍的功能嗎? 比如 河流圖(5年) 改成 河流圖(1年)」）：
// 排序底下一組，選了就把這一欄換成那個期別；taken＝表格裡已經有那個期別的欄，不能再選（同一欄不出現兩次）
export interface ColumnMenuPeriod { fieldId: string, label: string, current: boolean, taken: boolean }

const props = defineProps<{
  anchor: HTMLElement | null
  label: string
  // 指標說明（型錄的 description）；沒有就不畫
  description?: string
  // 這一欄目前的排序；undefined＝不能排序
  sort?: 'ascending' | 'descending' | null
  // 持股一定照某一欄排（同卡片的排序列沒有「預設順序」）：沒有「取消排序」
  sortRequired?: boolean
  // 能不能往左、往右移；undefined＝不能移動（代號、名稱這種固定在左邊的欄）
  moves?: { left: boolean, right: boolean }
  removable?: boolean
  // 兩個以上才畫；undefined＝這一欄不能換（代號、名稱、只能看的表）
  periods?: ColumnMenuPeriod[]
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ action: [action: ColumnMenuAction], period: [fieldId: string] }>()

interface Item {
  key: string
  action?: ColumnMenuAction
  // 期別那一組：換成的欄位 id
  period?: string
  icon: string
  text: string
  // 字後面的小字（「已在表格裡」）
  note?: string
  // 這一組上面的小標（「期別」）
  heading?: string
  disabled?: boolean
  current?: boolean
  danger?: boolean
  divided?: boolean
}
const periodItems = computed<Item[]>(() => ((props.periods?.length ?? 0) > 1
  ? props.periods!.map((period, index) => ({
      key: `period-${period.fieldId}`,
      period: period.fieldId,
      icon: '',
      text: period.label,
      current: period.current,
      disabled: period.taken && !period.current,
      note: period.taken && !period.current ? '已在表格裡' : undefined,
      divided: index === 0 && props.sort !== undefined,
      heading: index === 0 ? '期別' : undefined
    }))
  : []))
const items = computed<Item[]>(() => [
  ...(props.sort === undefined
    ? []
    : [
        { key: 'ascending', action: 'ascending' as const, icon: '↑', text: '由小到大', current: props.sort === 'ascending' },
        { key: 'descending', action: 'descending' as const, icon: '↓', text: '由大到小', current: props.sort === 'descending' },
        ...(props.sort && !props.sortRequired ? [{ key: 'clear', action: 'clear' as const, icon: '', text: '取消排序' }] : [])
      ]),
  ...periodItems.value,
  ...(props.moves
    ? [
        { key: 'left', action: 'left' as const, icon: '←', text: '往左移', disabled: !props.moves.left, divided: props.sort !== undefined || periodItems.value.length > 0 },
        { key: 'right', action: 'right' as const, icon: '→', text: '往右移', disabled: !props.moves.right },
        { key: 'start', action: 'start' as const, icon: '⇤', text: '移到最前面', disabled: !props.moves.left },
        { key: 'end', action: 'end' as const, icon: '⇥', text: '移到最後面', disabled: !props.moves.right }
      ]
    : []),
  ...(props.removable ? [{ key: 'remove', action: 'remove' as const, icon: '✕', text: '移除這一欄', danger: true, divided: true }] : [])
])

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
const buttons = () => [...(menuRef.value?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? [])]

function close(returnFocus: boolean) {
  open.value = false
  if (returnFocus) props.anchor?.focus()
}

function choose(item: Item) {
  if (item.disabled) return
  close(true)
  if (item.period) emit('period', item.period)
  else if (item.action) emit('action', item.action)
}

function onKeydown(event: KeyboardEvent) {
  const list = buttons()
  const index = list.indexOf(document.activeElement as HTMLElement)
  let next: HTMLElement | undefined
  if (event.key === 'ArrowDown') next = list[(index + 1) % list.length]
  else if (event.key === 'ArrowUp') next = list[(index - 1 + list.length) % list.length]
  else if (event.key === 'Home') next = list[0]
  else if (event.key === 'End') next = list.at(-1)
  else if (event.key === 'Escape' || event.key === 'Tab') {
    event.preventDefault()
    close(true)
    return
  } else return
  event.preventDefault()
  next?.focus()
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
  everOpened.value = true
  document.addEventListener('pointerdown', onPointerdown, true)
  await nextTick()
  // 定位跟淡入要一拍；焦點落在目前的排序（有的話），沒有就第一項
  requestAnimationFrame(() => {
    place()
    const list = buttons()
    ;(list.find(button => button.classList.contains('is-current')) ?? list[0])?.focus({ preventScroll: true })
  })
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerdown, true))

// Element 只管目前貼著的表頭：換到別欄時把上一個表頭的 aria-haspopup、aria-expanded 拿掉，那個表頭就念不出「會打開選單」。放回去
watch(() => props.anchor, (_, previous) => {
  previous?.setAttribute('aria-haspopup', 'menu')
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
    width="17.5rem"
    :show-arrow="false"
    :popper-style="maxHeight ? { maxHeight: `${maxHeight}px` } : undefined"
    popper-class="column-menu"
  >
    <div class="column-menu__head">
      <p :id="`${uid}-title`" class="column-menu__title">{{ label }}</p>
      <p v-if="description" class="column-menu__description">{{ description }}</p>
    </div>
    <div ref="menuRef" role="menu" :aria-labelledby="`${uid}-title`" class="column-menu__list" @keydown="onKeydown">
      <template v-for="item in items" :key="item.key">
        <div v-if="item.divided" role="separator" class="column-menu__divider" />
        <p v-if="item.heading" class="column-menu__heading" aria-hidden="true">{{ item.heading }}</p>
        <button
          type="button"
          role="menuitem"
          tabindex="-1"
          class="column-menu__item"
          :class="{ 'is-current': item.current, 'is-danger': item.danger }"
          :aria-disabled="item.disabled ? 'true' : undefined"
          @click="choose(item)"
        >
          <span class="column-menu__icon" aria-hidden="true">{{ item.icon }}</span><span v-if="item.period" class="visually-hidden">期別：</span>{{ item.text }}<span v-if="item.note" class="column-menu__note">{{ item.note }}</span><span v-if="item.current" class="visually-hidden">（目前）</span>
        </button>
      </template>
    </div>
  </el-popover>
</template>

<style>
/* 不加 scoped：el-popover teleport 到 body。高度不夠時（place() 寫的 max-height）在選單裡捲，捲到底不帶著頁面捲 */
.el-popover.column-menu {
  padding: 8px 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.column-menu__head {
  padding: 4px 16px 8px;
  border-bottom: 1px solid var(--app-divider);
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

.column-menu__list {
  display: flex;
  flex-direction: column;
  padding-top: 4px;
}

.column-menu__divider {
  margin: 4px 0;
  border-top: 1px solid var(--app-divider);
}

.column-menu__item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: var(--app-control-height);
  padding: 0 16px;
  font: inherit;
  text-align: left;
  color: var(--el-text-color-primary);
  background: none;
  border: 0;
  cursor: pointer;
}

.column-menu__item:hover:not([aria-disabled='true']),
.column-menu__item:focus-visible {
  background: var(--el-fill-color-light);
}

.column-menu__item:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.column-menu__item.is-current {
  font-weight: 600;
  color: var(--el-color-primary-dark-2);
}

.column-menu__item.is-danger {
  color: var(--el-color-danger);
}

.column-menu__item[aria-disabled='true'] {
  color: var(--el-text-color-placeholder);
  cursor: not-allowed;
}

.column-menu__icon {
  width: 1.25em;
  text-align: center;
}

/* 一組的小標（期別）：跟選項的字對齊，螢幕閱讀器從每一項的「期別：」聽到 */
.column-menu__heading {
  margin: 0;
  padding: 4px 16px 2px calc(16px + 1.25em + 8px);
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.column-menu__note {
  margin-left: auto;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

/* Windows 高對比：目前的那一項另外畫 Highlight（顏色會被系統換掉，只剩粗體），停用的照系統的灰 */
@media (forced-colors: active) {
  .column-menu__item.is-current {
    forced-color-adjust: none;
    color: HighlightText;
    background: Highlight;
  }

  .column-menu__item[aria-disabled='true'] {
    color: GrayText;
  }
}
</style>
