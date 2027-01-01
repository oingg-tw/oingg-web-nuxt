<script setup lang="ts">
import type { MetricCategory } from '~/composables/screener/useFilterSchema'
import type { TabFilterSlot } from '~/composables/screener/screener-tab-model'

// 新增／修改篩選條件的面板（2026-10-07 篩選器重新設計，mobile first、a11y）。取代原本的三層：選指標的
// popover（手機是全螢幕對話框）→ 100ms 後再開範圍編輯的 popover（手機是另一個對話框）。現在是同一個容器的兩步：
// 選指標 → 設定範圍，中間有「上一步」，不疊對話框、焦點不會在兩個容器之間掉。
//
// 同一個 el-dialog：手機是貼底的面板（全寬、最高 92dvh、可見的關閉鈕），桌機（≥768px）是置中對話框——
// 只靠 CSS，不在渲染時用 useIsDesktop 選標記（專案規則；原本兩個元件都違反）。焦點的進出交給 el-dialog
// 自己的 focus trap：打開時進到面板、關閉時回到觸發按鈕。篩選頁其他面板（管理、新增篩選、新增欄位組合、手機的「欄位 N 個」）
// 也掛 .condition-panel 借這組樣式（2026-11-02，CLAUDE.md「篩選頁的面板」）
//
// 手機多一頁「條件清單」（2026-10-31，使用者的操作區方案 B；同時做的「檢視」面板 11/1 還原，這一頁留著）：頁面上只剩「篩選條件 N 個」，按了先到清單（#list，
// 呼叫端放 ScreenerFilters），新增、修改從清單換到選指標、設定範圍，「完成」回到清單——同一個面板換頁，不疊彈窗
const props = defineProps<{
  listVisible?: boolean
  pickerVisible: boolean
  rangeVisible: boolean
  slot: TabFilterSlot | null
  categories: MetricCategory[]
  currentFieldId: string | null
}>()

const emit = defineEmits<{
  select: [fieldId: string, fieldLabel: string]
  back: []
  // 「完成」（設定範圍的輸入框按 Enter 也是）與「上一步：條件清單」：手機回到清單；電腦版沒有清單，就是關掉
  done: []
  // 手機的條件清單是草稿（2026-11-09，使用者：「手機版要有 儲存取消」）：儲存才套用；取消、×、Esc、點外面是 close，作廢（電腦版的設定範圍也是，2026-11-14）
  save: []
  close: []
  // 關閉動畫結束（Element Plus 已經把焦點還給打開它的按鈕之後）
  closed: []
  changePeriod: [fieldId: string]
}>()

const open = computed(() => props.listVisible || props.pickerVisible || (props.rangeVisible && !!props.slot))
// 挑指標面板要的長文字（英文名、別名、期別說明，不在精簡目錄裡，2026-11-13）：這個面板在篩選頁一直掛著，頁面閒下來時先抓，打開就不用等。
// Safari 沒有 requestIdleCallback，晚兩秒抓
const { load: loadMetricTexts } = useMetricTexts()
onMounted(() => {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(loadMetricTexts)
  else setTimeout(loadMetricTexts, 2000)
})
type Step = 'list' | 'pick' | 'range'
const liveStep = computed<Step | null>(() => (props.rangeVisible && props.slot ? 'range' : props.pickerVisible ? 'pick' : props.listVisible ? 'list' : null))
// 關掉的時候停在最後開著的那一頁：關閉動畫裡內容不換，關著的面板也不會多畫一份條件清單（電腦版從來不開清單）
const lastStep = ref<Step>('pick')
const step = computed<Step>(() => liveStep.value ?? lastStep.value)
// 從選指標、設定範圍回到清單：那一頁的控制項拆掉了，焦點移到清單的「新增條件」，不掉到 body。剛打開（before 是 null）不動：
// 那時搶先移焦點，Element 會把清單裡的按鈕記成「打開前的焦點」，關掉時還不回「篩選條件」那顆（2026-10-31 量到焦點掉到 body）
const listRef = ref<HTMLElement | null>(null)
watch(liveStep, async (now, before) => {
  if (now) lastStep.value = now
  if (now !== 'list' || !before) return
  await nextTick()
  listRef.value?.querySelector<HTMLElement>('.screener-filters__add-slot')?.focus()
})
// 類別型條件（2026-10-15）第二步是勾選項目，不是設數字範圍
const metric = computed(() => (props.slot?.fieldId ? locateFieldInSchema(props.categories, props.slot.fieldId)?.metric ?? null : null))
const categorical = computed(() => metric.value?.kind === 'categorical')
// 設定範圍那一步的標題就是指標名（2026-11-29 方案 A：原本「設定範圍」底下又一列指標名＋重置，中間一條深灰線）
const title = computed(() => {
  if (step.value === 'list') return '篩選條件'
  if (step.value === 'range') return props.slot?.fieldLabel || (categorical.value ? '選擇項目' : '設定範圍')
  return '選擇篩選指標'
})
const editor = ref<{ reset: () => void } | null>(null)
const periods = computed(() => periodSiblingsOf(props.categories, props.slot?.fieldId ?? null))
// 常用範圍只給這個期別適用的（RangePreset.timeframes）
const presets = computed(() => {
  const timeframe = props.slot?.fieldId?.split('.')[1]
  return timeframe ? (metric.value?.rangePresets ?? []).filter(preset => preset.timeframes.includes(timeframe)) : []
})
// 輸入框後面的單位（元、%、倍、人…），三組型錄的單位都是看得懂的字；沒有單位是 null
const unit = computed(() => (props.slot?.fieldId ? locateFieldInSchema(props.categories, props.slot.fieldId)?.field.unit : null) ?? '')
// 金額總數用億填、成交量用張填（amountInputScale）：框裡是原值 ÷ scale，單位寫「億」一個字（寫「億元」時，手機「之間」兩格切成「10」「50」）
const amountScale = computed(() => amountInputScale(props.slot?.fieldId, unit.value))
// 設定範圍是一個表單，「完成」是它的送出鈕：輸入框按 Enter 就是「完成」（2026-11-10，使用者：「設定範圍 輸入數值後按下enter 要 視同儲存」）。
// 同「管理我的篩選」交給瀏覽器的隱式送出；條件的下拉選單自己吃掉 Enter，期別、重置是 type="button"，都不會送出
const formId = useId()
</script>

<template>
  <el-dialog
    :model-value="open"
    :title="title"
    width="min(960px, 100vw)"
    class="condition-panel"
    :class="{ 'condition-panel--narrow': step === 'range' }"
    modal-class="condition-panel-overlay"
    :align-center="false"
    lock-scroll
    @update:model-value="value => { if (!value) emit('close') }"
    @closed="emit('closed')"
  >
    <div v-if="step === 'list'" ref="listRef">
      <slot name="list" />
    </div>
    <ScreenerIndicatorPickerBody
      v-else-if="step === 'pick'"
      :categories="categories"
      :current-field-id="currentFieldId"
      :active="open"
      hide-period
      @select="(fieldId: string, fieldLabel: string) => emit('select', fieldId, fieldLabel)"
    />
    <!-- novalidate（2026-12-11，使用者：「Beneish M-Score 不給我輸入小數負數」）：el-input-number 的原生框帶著它預設的 step="1"，
         瀏覽器自己的驗證把每個不是整數的值（−2.22、1.5，連常用範圍填的 −1.78）都當無效、擋下「完成」與 Enter。這裡沒有要瀏覽器驗的欄位 -->
    <form v-else-if="slot" :id="formId" novalidate @submit.prevent="emit('done')">
      <ScreenerRangeEditor
        ref="editor"
        v-model:min="slot.min"
        v-model:max="slot.max"
        v-model:exclude="slot.exclude"
        v-model:values="slot.values"
        :kind="categorical ? 'categorical' : 'numeric'"
        :options="metric?.options ?? []"
        :unit="amountScale ? amountInputUnit(amountScale) : unit"
        :scale="amountScale"
        :presets="presets"
        :periods="periods"
        :current-field-id="slot.fieldId"
        :visible="open"
        @reset="listVisible || emit('done')"
        @update:field-id="(fieldId: string) => emit('changePeriod', fieldId)"
      />
    </form>

    <!-- 儲存、取消只在手機的條件清單（從清單進去的設定範圍「完成」回到清單）。設定範圍兩邊都是按「完成」才寫回（2026-11-14，使用者：
         「選擇項目 如果是彈窗呈現 就必須要等到按下完成時 才更新」）：電腦版寫回頁籤、關掉面板，×、Esc、點外面丟掉。
         「重置」在手機只清這一個條件的值，面板不關（關掉就是取消）；電腦版清完就是「完成」 -->
    <template v-if="step === 'list'" #footer>
      <div class="condition-panel__footer">
        <el-button size="large" @click="emit('close')">取消</el-button>
        <el-button type="primary" size="large" @click="emit('save')">儲存</el-button>
      </div>
    </template>
    <template v-else-if="step === 'range'" #footer>
      <div class="condition-panel__footer">
        <!-- 重置在頁尾最左邊、文字鈕（方案 A）：很少用，又跟「完成」分開 -->
        <el-button text type="primary" size="large" class="condition-panel__reset" @click="editor?.reset()">重置</el-button>
        <!-- 上一步與完成是一組：320 寬放不下三顆時整組換到下一行，不會只把「完成」擠下去 -->
        <div class="condition-panel__actions">
          <el-button size="large" @click="emit('back')">上一步：換指標</el-button>
          <el-button type="primary" size="large" native-type="submit" :form="formId">完成</el-button>
        </div>
      </div>
    </template>
    <template v-else-if="step === 'pick' && listVisible" #footer>
      <div class="condition-panel__footer">
        <el-button size="large" @click="emit('done')">上一步：條件清單</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style>
/* Unscoped: el-dialog teleports to <body>. 面板本身（貼底／置中）的樣式在 main.css 的 .condition-panel（2026-11-24 搬過去） */

/* 重置在最左邊，字跟內容的左緣對齊（文字鈕的 8px 內距用負的 margin 退回去，按得到的範圍不變）。main.css 的
   html .condition-panel__footer .el-button 把 margin 歸零，這裡要比它多一層 */
html .condition-panel__footer .condition-panel__reset {
  margin-left: -8px;
  margin-right: auto;
  padding-inline: 8px;
}

.condition-panel__actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

/* 選擇項目有搜尋框時只有勾選清單捲（main.css 的 app-dialog-list），中間這一層要撐滿 */
.condition-panel form:has(.app-dialog-list) {
  flex: 1 1 0px;
  display: flex;
  flex-direction: column;
}

@media (min-width: 768px) {
  /* 選指標本體在大面板裡拿掉 720px 上限、每欄拉高（同 SharedColumnSettings 挑指標那一頁的桌機大小） */
  .el-dialog.condition-panel .indicator-dialog {
    max-width: none;
    --indicator-rows: 9.5;
  }
}
</style>
