<script setup lang="ts">
import type { MetricCategory } from '~/composables/screener/useFilterSchema'
import type { TabFilterSlot } from '~/composables/screener/screener-tab-model'

// 還沒填數字的條件，一次填完再查（2026-12-22，投顧法檢查；使用者經管理站台：「範本只帶指標不帶數字」）：官方範本只說看哪幾支指標，
// 範圍由讀者自己定，沒填完不查、不列名單。畫在結果區，會員、訪客、首頁連進來都是這一塊。
// 每一格底下寫全部上市櫃公司的分布（最低兩成、中位數、最高兩成的界線），只描述位置，不給建議值、也不放常用範圍
const props = defineProps<{
  slots: TabFilterSlot[]
  categories: MetricCategory[]
}>()
const emit = defineEmits<{ fill: [slots: TabFilterSlot[]] }>()

// 改的是副本，按「查符合的公司」才一起寫回：一格一格寫回會填到最後一格的一半就查
const drafts = ref<TabFilterSlot[]>([])
watch(() => props.slots.map(slot => `${slot.id}:${slot.fieldId}`).join(), () => {
  drafts.value = props.slots.map(slot => drafts.value.find(draft => draft.id === slot.id && draft.fieldId === slot.fieldId) ?? { ...slot })
}, { immediate: true })

const rows = computed(() => drafts.value.map((draft) => {
  const located = locateFieldInSchema(props.categories, draft.fieldId!)
  const unit = located?.field.unit ?? ''
  const scale = amountInputScale(draft.fieldId, unit)
  const period = located && located.metric.fields.length > 1 ? formatPeriodLabel(located.field.period) : null
  return { draft, unit: scale ? AMOUNT_INPUT_UNIT : unit, scale, name: `${draft.fieldLabel ?? ''}${period ? `（${period}）` : ''}`, spread: spreadText(draft.fieldId!, unit) }
}))

interface Distribution { quantiles: { p20: number | null, p50?: number | null, p80: number | null } }
// undefined＝還在讀（先畫一樣長的佔位），null＝讀不到，那一行就不寫：少了它照樣填得了
const spreads = ref<Record<string, Distribution['quantiles'] | null>>({})
watch(() => props.slots.map(slot => slot.fieldId!), (fields) => {
  for (const field of fields) {
    if (field in spreads.value) continue
    apiFetch<Distribution>('/screener/distribution', { baseURL: BUSINESS_CACHED_BASE, query: { field, market: 'sii,otc' } })
      .then(({ quantiles }) => { spreads.value[field] = quantiles }, () => { spreads.value[field] = null })
  }
}, { immediate: true })
function spreadText(field: string, unit: string): string | null | undefined {
  const spread = spreads.value[field]
  if (!spread) return spread
  // % 寫在數字後面（formatScreenerValue），其他單位接在後面；金額總數已經寫成萬／億
  const text = (value: number) => `${formatScreenerValue(Number(value.toFixed(2)), unit, field)}${unit === '%' ? '' : unit}`
  return conditionSpreadText(spread, text)
}

const missing = ref('')
const formRef = ref<HTMLFormElement>()
function submit() {
  const blank = rows.value.filter(row => row.draft.min === null && row.draft.max === null)
  missing.value = blank.length ? `還沒填：${blank.map(row => row.name).join('、')}。用不到的條件可以在上面移除。` : ''
  if (!blank.length) return emit('fill', drafts.value)
  formRef.value?.querySelector<HTMLInputElement>(`[data-slot-id="${blank[0]!.draft.id}"] input[role="spinbutton"]`)?.focus()
}
</script>

<template>
  <!-- novalidate：理由同 ScreenerConditionPanel（el-input-number 的 step 會擋小數） -->
  <form ref="formRef" class="fill-conditions" novalidate @submit.prevent="submit">
    <p class="fill-conditions__intro">範圍由你決定：每個條件填下限或上限，填一個也可以。填好才會列出符合的公司。</p>
    <fieldset v-for="row in rows" :key="row.draft.id" class="fill-conditions__row" :data-slot-id="row.draft.id">
      <legend class="fill-conditions__name">{{ row.name }}</legend>
      <ScreenerRangeEditor
        v-model:min="row.draft.min"
        v-model:max="row.draft.max"
        v-model:exclude="row.draft.exclude"
        :periods="[]"
        :current-field-id="row.draft.fieldId"
        :unit="row.unit"
        :scale="row.scale"
        visible
        pair
      />
      <p v-if="row.spread !== null" class="fill-conditions__spread"><template v-if="row.spread">{{ row.spread }}</template><span v-else class="app-skeleton app-skeleton--flow" aria-hidden="true">全部上市櫃公司：最低的兩成在 10.27倍以下，中位數 16.2倍，最高的兩成在 31.09倍以上。</span></p>
    </fieldset>
    <p role="alert" class="fill-conditions__missing">{{ missing }}</p>
    <el-button type="primary" native-type="submit" class="fill-conditions__submit">查符合的公司</el-button>
  </form>
</template>

<style scoped>
.fill-conditions {
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-width: 40rem;
  padding: 8px 0 16px;
}

.fill-conditions__intro {
  margin: 0;
  line-height: 1.7;
  color: var(--el-text-color-regular);
}

.fill-conditions__row {
  min-width: 0;
  margin: 0;
  padding: 16px 0 0;
  border: 0;
  border-top: 1px solid var(--app-divider);
}

/* legend 畫在 fieldset 的上框線上；float 讓它照一般段落排在框線下面 */
.fill-conditions__name {
  float: left;
  width: 100%;
  margin-bottom: 8px;
  padding: 0;
  font-weight: 600;
}

.fill-conditions__name + * {
  clear: both;
}

.fill-conditions__spread {
  margin: 8px 0 0;
  font-size: 0.875rem;
  line-height: 1.7;
  color: var(--el-text-color-secondary);
}

.fill-conditions__missing {
  margin: 0;
  color: var(--el-color-danger-dark-2, var(--el-color-danger));
}

.fill-conditions__missing:empty {
  display: none;
}

.fill-conditions__submit {
  align-self: flex-start;
}
</style>
