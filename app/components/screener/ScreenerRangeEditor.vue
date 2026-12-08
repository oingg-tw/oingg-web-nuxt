<script setup lang="ts">
import { CircleClose, Search } from '@element-plus/icons-vue'
import type { Component } from 'vue'
import type { PeriodOption, RangePreset } from '~/composables/screener/useFilterSchema'

// 方案 A（2026-11-29，使用者：「設定範圍 這個彈窗 看起來髒髒的 請出設計」，選「設定範圍採用方案A」；設計圖
// https://claude.ai/artifact/TeSqpyrgKn1qbbMqVQjqwJ）：標題只剩指標名（彈窗的標題，ScreenerConditionPanel），重置搬到頁尾；
// 一欄標籤（期別、常用、條件）一欄控制項；期別是分段切換；常用範圍在條件上面，數字是它填的；條件寫成一句「大於［下限 17 %］」，
// 輸入框不要 −／＋，標籤與單位都在框裡；出處只寫一行小字
const props = defineProps<{
  // Every period variant of this same field (see periodSiblingsOf in useFilterSchema.ts) —
  // just one entry for a field with no real period choice, in which case the switcher below
  // doesn't render at all (nothing to switch to). The indicator dialog no longer asks for a
  // period up front when picking a condition's field (see ScreenerIndicatorPickerBody's
  // hidePeriod prop) — this is where that choice actually lives now.
  periods: PeriodOption[]
  currentFieldId: string | null
  // Whether the popover/dialog wrapping this is actually open right now — see the
  // watch(() => props.visible, ...) below for why this exists at all.
  visible: boolean
  // 類別型條件（2026-10-15 三組篩選共用）：勾選項目＋包含／排除，取代數字範圍。數字型照舊
  kind?: 'numeric' | 'categorical'
  options?: { value: string | number, label: string, count?: number }[]
  // 輸入框後面的單位（元、%、倍…）；舊的 ETF 編輯器有、共用之後要保留（2026-10-15）
  unit?: string
  // 常用範圍（2026-11-24，數據中台的 rangePresets，已照期別篩過）：點了填上下限，之後照樣能改
  presets?: RangePreset[]
}>()

const emit = defineEmits<{
  reset: []
  'update:fieldId': [fieldId: string]
}>()

const min = defineModel<number | null>('min', { default: null })
const max = defineModel<number | null>('max', { default: null })
const exclude = defineModel<boolean>('exclude', { default: false })
const values = defineModel<(string | number)[] | undefined>('values', { default: undefined })
const categorical = computed(() => props.kind === 'categorical')
// el-checkbox-group 要一個陣列：還沒選過（undefined）就當成空的
const checkedValues = computed<(string | number)[]>({
  get: () => values.value ?? [],
  set: next => { values.value = next }
})
// el-radio-group 的值型別是 string | number | boolean，這裡只會是兩個字串之一
const categoricalMode = computed<string>({
  get: () => (exclude.value ? 'exclude' : 'include'),
  set: next => { exclude.value = next === 'exclude' }
})

// 選項很多的（所屬集團 200 群，2026-12-07）勾選清單上面加搜尋框：全站同一個比對器，比名稱與代號（集團的代號是集團頭）。只列搜到的，
// 沒列出來的勾選照樣留著；Enter 勾第一個（全站搜尋框的規則），不送出表單。底下一行一直在（共幾個、找到幾個、已勾幾個），清單不會跳
const SEARCH_OPTION_THRESHOLD = 20
const searchable = computed(() => (props.options?.length ?? 0) > SEARCH_OPTION_THRESHOLD)
const optionQuery = ref('')
const matchedOptions = computed(() => searchStocks((props.options ?? []).map(option => ({ code: String(option.value), name: option.label, option })), optionQuery.value).map(entry => entry.option))
const shownOptions = computed(() => (searchable.value && optionQuery.value.trim() ? matchedOptions.value : props.options ?? []))
const optionStatus = computed(() => {
  const query = optionQuery.value.trim()
  const found = !query ? `共 ${props.options?.length ?? 0} 個` : matchedOptions.value.length ? `找到 ${matchedOptions.value.length} 個` : `找不到「${query}」`
  return checkedValues.value.length ? `${found}・已勾 ${checkedValues.value.length} 個` : found
})
function onOptionSearchEnter(event: Event | KeyboardEvent) {
  // 注音、倉頡選字的 Enter 不算（el-input 的 keydown 型別是 Event | KeyboardEvent）
  if (event instanceof KeyboardEvent && event.isComposing) return
  event.preventDefault()
  const first = matchedOptions.value[0]
  if (first && !checkedValues.value.includes(first.value)) checkedValues.value = [...checkedValues.value, first.value]
}

// 最新財報季別的最新一季跟著日曆換，不等公司公布（數據中台 reported_quarter_options）：剛換季時只勾它只剩幾家
//（2026-11-04，使用者：「前一天還可以拉到好幾筆，該季第一筆財報出來以後，就只抓出一筆」）。規則不動，寫在勾選項底下
const LATEST_QUARTER_FIELD = 'latestReportedQuarter.EOD'

type RangeMode = 'above' | 'below' | 'between' | 'outside' | 'equal'

// Math symbols for the four modes that have an exact one (>, <, ↔, =) — "outside" doesn't
// really have a clean single-glyph equivalent (≠ reads as "not equal to one value", not
// "outside a range"), so that one uses an icon instead. Rendered in a fixed-width column
// (see .range-editor__mode-glyph) so the label text after it lines up row to row — a
// plain string like "↔ 之間" left that to each glyph's own natural character width,
// which is exactly why the text was coming out staggered. 只畫在下拉的選項裡：選好之後框裡只寫「大於」（方案 A）
const MODE_OPTIONS: { value: RangeMode; label: string; symbol?: string; icon?: Component }[] = [
  { value: 'above', label: '大於', symbol: '>' },
  { value: 'below', label: '小於', symbol: '<' },
  { value: 'between', label: '之間', symbol: '↔' },
  { value: 'outside', label: '之外', icon: CircleClose },
  { value: 'equal', label: '等於', symbol: '=' }
]

function modeOf(lower: number | null, upper: number | null, excluded: boolean): RangeMode {
  if (lower !== null && upper !== null) {
    if (lower === upper) return 'equal'
    return excluded ? 'outside' : 'between'
  }
  if (upper !== null) return 'below'
  return 'above'
}
const deriveMode = (): RangeMode => modeOf(min.value, max.value, exclude.value)

const mode = ref<RangeMode>(deriveMode())

// ScreenerConditionPill.vue's own popover/dialog isn't actually recreated on every open —
// reported live ("看到 1.5 打開卻是沒資料" — the pill's own text already reflects a real
// min/max, but the editor opened showing nothing). Its `<el-popover>` is `v-if`'d on
// having a field at all, not on being open, so this component mounts once per field and
// then just gets shown/hidden — meaning the one-time `deriveMode()` above only ever reflects
// whatever min/max were at the moment the field was first assigned (often null, if the
// value gets filled in afterward, e.g. from a loaded saved preset), never the real value by
// the time the user actually opens it. Re-deriving on every genuine open, not just once at
// creation, is what actually delivers the "reopening starts on the right mode" behavior the
// old comment here assumed component recreation would give it for free.
watch(
  () => props.visible,
  isVisible => {
    if (!isVisible) return
    mode.value = deriveMode()
    optionQuery.value = ''
  }
)

watch(mode, next => {
  if (next === 'above') {
    max.value = null
    exclude.value = false
  } else if (next === 'below') {
    min.value = null
    exclude.value = false
  } else if (next === 'between') {
    exclude.value = false
  } else if (next === 'outside') {
    exclude.value = true
  } else {
    // 'equal': both sides collapse to whichever value already exists (or null).
    exclude.value = false
    const value = min.value ?? max.value
    min.value = value
    max.value = value
  }
})

// 'equal' shows one input that writes the same value into both min and max at once.
const equalValue = computed<number | null>({
  get: () => min.value,
  set: value => {
    min.value = value
    max.value = value
  }
})

// 點常用範圍：填上下限、條件跟著換（只有下限是大於、只有上限是小於、兩邊都有是之間）。目前的上下限剛好是某一個，那一顆就是按下的，
// 底下寫它的出處（數據中台的出處與補充；只寫按下的那一個，不然一排選項底下會是一整段出處）
// 條件照選項本身的上下限定：min、max 是 defineModel，寫進去之後要等父層下一輪才讀得回來，這時讀它們會拿到舊值（2026-11-25 DEV 量到：
// 按「8～9 分」條件停在「大於」，上限 9 存著卻沒有欄位顯示）
// 避開的那一排（2026-12-08，使用者選「另一排，按了篩掉那段」）：帶 keep 的選項另一排，按下去填 keep（留下的那一邊），條件照舊寫實際的範圍，
// 那一段的公司就篩掉了；按下的是哪一顆也照 keep 比。只有一邊的排除畫不出來（「之外」要兩邊），所以填相反的那一邊；整數分數的相反（0 分 → 1 分以上）
// 數據中台算好，網站不自己算
const boundsOf = (preset: RangePreset) => preset.keep ?? preset
const usualPresets = computed(() => props.presets?.filter(preset => !preset.keep) ?? [])
const avoidPresets = computed(() => props.presets?.filter(preset => preset.keep) ?? [])
function applyPreset(preset: RangePreset) {
  const { min: lower, max: upper } = boundsOf(preset)
  exclude.value = false
  min.value = lower
  max.value = upper
  mode.value = modeOf(lower, upper, false)
}
const activePreset = computed(() => (exclude.value ? null : props.presets?.find(preset => boundsOf(preset).min === min.value && boundsOf(preset).max === max.value) ?? null))
// 底下那一行：按下的寫出處，避開那一排也是（標籤寫避開、條件寫留下的那一邊，看得懂；多一句「篩掉…的公司」在手機折成兩行，條件會往下跳）；
// 沒按下、或那一顆沒有出處，寫按了會怎樣
const presetHint = computed(() => (activePreset.value?.source ? `出處：${activePreset.value.source}` : '按下就填進下面的條件'))

// 預設值（2026-11-25，使用者要篩選有三種選法：預設範圍＝上面的按鈕、預設值＝這段、自定義＝輸入框）：新增條件（上下限都空）一打開設定範圍，
// 就按下這個期別 isDefault 的那個（數據中台定，同一個期別最多一個）。還沒動過就換期別，換成那個期別的預設，沒有預設就清空；動過就不再碰。
// 既有的條件、存檔的篩選、官方範本打開時都有值，不會套到
let autoFilled: RangePreset | null = null
function applyDefaultPreset() {
  const preset = categorical.value ? null : props.presets?.find(candidate => candidate.isDefault) ?? null
  if (preset) applyPreset(preset)
  autoFilled = preset
}
onMounted(() => {
  if (min.value === null && max.value === null && !exclude.value) applyDefaultPreset()
})
watch(() => props.presets, () => {
  const filled = autoFilled
  if (!filled || exclude.value || min.value !== boundsOf(filled).min || max.value !== boundsOf(filled).max) {
    autoFilled = null
    return
  }
  min.value = null
  max.value = null
  mode.value = modeOf(null, null, false)
  applyDefaultPreset()
})

function reset() {
  min.value = null
  max.value = null
  values.value = undefined
  exclude.value = false
  mode.value = 'between'
  emit('reset')
}
// 「重置」在面板的頁尾（方案 A），由 ScreenerConditionPanel 呼叫
defineExpose({ reset })
</script>

<template>
  <!-- 一欄標籤、一欄控制項（標籤 aria-hidden：每個控制項自己有名稱）。手機也是這兩欄，標籤短（兩個字） -->
  <div class="range-editor">
    <template v-if="periods.length > 1">
      <span class="range-editor__label" aria-hidden="true">期別</span>
      <!-- 期別是「選一個」，用全站的分段切換（.app-radio-fill），不是一排晶片 -->
      <el-radio-group
        :model-value="currentFieldId ?? ''"
        class="range-editor__periods app-radio-fill"
        aria-label="期別"
        @update:model-value="value => emit('update:fieldId', String(value))"
      >
        <el-radio-button v-for="option in periods" :key="option.fieldId" :value="option.fieldId">{{ option.label }}</el-radio-button>
      </el-radio-group>
    </template>

    <template v-if="categorical">
      <!-- 類別型：先選包含或排除，再勾項目。fieldset／legend 讓朗讀器知道這組勾選框在問什麼 -->
      <span class="range-editor__label" aria-hidden="true">條件</span>
      <el-radio-group v-model="categoricalMode" class="range-editor__include" aria-label="包含或排除">
        <el-radio-button value="include">包含</el-radio-button>
        <el-radio-button value="exclude">排除</el-radio-button>
      </el-radio-group>
      <span class="range-editor__label" aria-hidden="true">項目</span>
      <fieldset class="range-editor__options">
        <legend class="visually-hidden">{{ exclude ? '排除這些項目' : '只要這些項目' }}</legend>
        <!-- aria-label 要自己給：Element Plus 預設念「checkbox-group」 -->
        <template v-if="searchable">
          <el-input v-model="optionQuery" :prefix-icon="Search" clearable placeholder="輸入名稱或代號" aria-label="找項目，輸入名稱或代號" class="range-editor__search" @keydown.enter="onOptionSearchEnter" />
          <p role="status" class="range-editor__hint range-editor__search-status">{{ optionStatus }}</p>
        </template>
        <el-checkbox-group v-model="checkedValues" class="range-editor__option-list" :aria-label="exclude ? '排除這些項目' : '只要這些項目'">
          <el-checkbox v-for="option in shownOptions" :key="option.value" :value="option.value" class="range-editor__option">{{ option.label }}<template v-if="option.count != null">（{{ option.count }}）</template></el-checkbox>
        </el-checkbox-group>
        <p v-if="currentFieldId === LATEST_QUARTER_FIELD" class="range-editor__hint">最新一季在季度結束時就換新，這時多數公司還沒公布財報，只勾這一季家數會很少。要看多數公司，請連前一季一起勾。</p>
      </fieldset>
    </template>

    <template v-else>
      <!-- 常用範圍在條件上面：新增條件時預設的那一顆已經按下，下面的數字是它填的。底下一行固定在：按下的寫出處（只寫出處；數據中台的補充太長），
           沒按下的寫它會做什麼——這一行不會一下有一下沒有，下面的條件不會跟著跳 -->
      <template v-if="usualPresets.length">
        <span class="range-editor__label" aria-hidden="true">常用</span>
        <div class="range-editor__presets" role="group" aria-label="常用範圍">
          <div class="range-editor__preset-list">
            <button v-for="preset in usualPresets" :key="preset.label" type="button" class="hub-chip" :aria-pressed="activePreset === preset" @click="applyPreset(preset)">{{ preset.label }}</button>
          </div>
          <p v-if="!avoidPresets.length" class="range-editor__hint">{{ presetHint }}</p>
        </div>
      </template>
      <!-- 避開的那一排（2026-12-08）：說明那一行放在最後一排底下，兩排共用 -->
      <template v-if="avoidPresets.length">
        <span class="range-editor__label" aria-hidden="true">避開</span>
        <div class="range-editor__presets" role="group" aria-label="避開的範圍，按下就篩掉這一段">
          <div class="range-editor__preset-list">
            <button v-for="preset in avoidPresets" :key="preset.label" type="button" class="hub-chip" :aria-pressed="activePreset === preset" @click="applyPreset(preset)">{{ preset.label }}</button>
          </div>
          <p class="range-editor__hint">{{ presetHint }}</p>
        </div>
      </template>

      <!-- 看得見的標籤（2026-10-07 a11y 盤點：原本只有 placeholder「起／迄／數值」，運算子選單沒有名稱）：條件在左欄，下限、上限、數值寫在框裡 -->
      <span class="range-editor__label" aria-hidden="true">條件</span>
      <div class="range-editor__condition">
        <el-select v-model="mode" class="range-editor__mode" popper-class="range-editor__mode-dropdown" aria-label="條件">
          <el-option v-for="option in MODE_OPTIONS" :key="option.value" :value="option.value" :label="option.label">
            <div class="range-editor__mode-option">
              <span class="range-editor__mode-glyph">
                <el-icon v-if="option.icon"><component :is="option.icon" /></el-icon>
                <span v-else>{{ option.symbol }}</span>
              </span>
              <span>{{ option.label }}</span>
            </div>
          </el-option>
        </el-select>
        <div class="range-editor__values" :class="{ 'range-editor__values--pair': mode === 'between' || mode === 'outside' }">
          <el-input-number v-if="mode === 'equal'" v-model="equalValue" class="range-editor__input" :controls="false" align="left" aria-label="數值">
            <template #prefix><span class="range-editor__label">數值</span></template>
            <template v-if="unit" #suffix><span class="range-editor__unit">{{ unit }}</span></template>
          </el-input-number>
          <template v-else>
            <el-input-number v-if="mode !== 'below'" v-model="min" class="range-editor__input" :controls="false" align="left" aria-label="下限">
              <template #prefix><span class="range-editor__label">下限</span></template>
              <template v-if="unit" #suffix><span class="range-editor__unit">{{ unit }}</span></template>
            </el-input-number>
            <span v-if="mode === 'between' || mode === 'outside'" class="range-editor__sep" aria-hidden="true">～</span>
            <el-input-number v-if="mode !== 'above'" v-model="max" class="range-editor__input" :controls="false" align="left" aria-label="上限">
              <template #prefix><span class="range-editor__label">上限</span></template>
              <template v-if="unit" #suffix><span class="range-editor__unit">{{ unit }}</span></template>
            </el-input-number>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 兩欄的格子：標籤欄照字寬（兩個字），控制項欄吃掉剩下的；列與列之間 20px，比一列裡面（晶片與出處 6px）寬，看得出哪個標籤管哪一列。
   字的底線：el-dialog 的內容區不保證 16px */
.range-editor {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 20px 12px;
  align-items: start;
  width: 100%;
  font-size: 1rem;
  /* 輸入框（el-input 的高度跟著這個變數）44px，跟晶片、分段、按鈕一樣；rem 跟著外觀設定的字級（同 element-plus.css 的 2rem） */
  --el-component-size: 2.75rem;
}

/* 標籤跟右邊第一列的控制項（44px）對齊在同一條中線 */
.range-editor__label {
  line-height: 44px;
  color: var(--el-text-color-regular);
}

.range-editor__periods :deep(.el-radio-button__inner),
.range-editor__include :deep(.el-radio-button__inner) {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 1rem;
}

.range-editor__presets {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

/* 期別以外的晶片照全站（.hub-chip），一列 8px */
.range-editor__preset-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.range-editor__hint {
  margin: 0;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

/* 條件一句話：下拉（7rem）＋輸入框。放不下時輸入框換到下一行：一格的時候 8rem 就夠（手機也同一行），兩格（之間、之外）要 16rem */
.range-editor__condition {
  container-type: inline-size;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

/* 兩格在條件欄不到 15rem 時上下排（320 寬的手機條件欄 229px：並排每格 98px，扣掉框裡的「下限」與「%」，17 只剩「1」）。
   各格自己有「下限」「上限」，上下排就不用「～」 */
@container not (min-width: 15rem) {
  .range-editor__values--pair {
    flex-direction: column;
    align-items: stretch;
  }

  .range-editor__values--pair .range-editor__sep {
    display: none;
  }

  .range-editor__values--pair .range-editor__input {
    flex: none;
  }
}

.range-editor__mode {
  flex: none;
  width: 7rem;
}

.range-editor__values {
  display: flex;
  flex: 1 1 8rem;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.range-editor__values--pair {
  flex-basis: 16rem;
}

.range-editor__input {
  flex: 1 1 0;
  min-width: 0;
  width: auto;
}

.range-editor__input :deep(.el-input__inner) {
  font-size: 1rem;
}

/* 框裡的標籤（下限、上限、數值）與單位：次要文字色，標籤跟數字隔一點 */
.range-editor__input :deep(.el-input__prefix-inner) .range-editor__label {
  margin-right: 8px;
  line-height: normal;
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);
}

.range-editor__unit {
  color: var(--el-text-color-secondary);
}

.range-editor__sep {
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}

/* Fixed-width column so the label text starts at the same x position on every row,
   regardless of whether that row's glyph is a narrow symbol like "<" or a wider one
   like "↔", or an icon instead of text at all. */
.range-editor__mode-glyph {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 20px;
  font-weight: 700;
  color: var(--el-color-primary);
}

.range-editor__mode-option {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* 類別型的勾選清單。勾選項目每一列 ≥44px 高，觸控好按 */
.range-editor__options {
  container-type: inline-size;
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}

.range-editor__search-status {
  margin: 4px 0 4px;
}

/* 對齊的欄（2026-10-23，使用者先要 flex 自然換行，看過兩版對照後選 grid）：手機兩欄、內容區夠寬自動三欄以上，長名稱在自己的格子裡
   折行。原本的 grid 每欄至少 180px，手機只排得下一欄。欄寬用 rem：el-checkbox-group 的 font-size 是 0，em 會變成 0 */
.range-editor__option-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}

@container (min-width: 440px) {
  .range-editor__option-list {
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
  }
}

.range-editor__option {
  align-items: flex-start;
  height: auto;
  min-height: 44px;
  margin-right: 0;
  padding: 10px 0;
  white-space: normal;
}

/* 方框對齊第一行字（行高 1.4 × 16px 與 14px 方框的差一半） */
.range-editor__option :deep(.el-checkbox__input) {
  margin-top: 4px;
}

.range-editor__option :deep(.el-checkbox__label) {
  font-size: 1rem;
  line-height: 1.4;
  white-space: normal;
}
</style>

<style>
/* Unscoped on purpose — el-select teleports its dropdown to <body>, so a scoped (or
   :deep()) selector rooted in this component can never reach it. */
.range-editor__mode-dropdown .el-select-dropdown__item {
  font-size: 1rem;
}

/* 條件下拉 44px：全站把 .el-select__wrapper 定成 min-height: 2rem !important（element-plus.css，跟著字級），電腦上是 32px，原本這裡的
   44px 一直沒套上（旁邊的輸入框、晶片、按鈕都是 44px）。要蓋過它也得 !important，選擇器多一層 */
.range-editor .el-select__wrapper {
  min-height: 2.75rem !important;
}
</style>
