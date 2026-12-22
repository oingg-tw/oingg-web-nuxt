<script setup lang="ts">
import { ArrowLeft, CopyDocument, Edit } from '@element-plus/icons-vue'
import type { ScreenerTemplateOption } from '~/composables/screener/screener-tab-model'
// 三組篩選共用（2026-10-15）：從範本開始、複製目前這組、空白開始。範本依各組不同（普通股是官方範本，特別股與 ETF 是本地的起點）
const props = defineProps<{
  templates: ScreenerTemplateOption[]
  templatesLoading: boolean
  // 普通股才有：格子下面一行連到選股策略頁（2026-11-26，使用者要的兩個入口之一，另一個是網站導覽）
  strategiesLink?: boolean
}>()
const visible = defineModel<boolean>({ required: true })

const emit = defineEmits<{
  custom: []
  copy: []
  template: [id: string]
}>()

// Rebuilt 2026-09-02 per explicit user request — was a two-step "choose custom vs. 官方精選
//策略" flow (two big cards → a step labeled "官方精選策略" listing every category's templates
// stacked together). 官方精選策略 as its own labeled step is gone; the grid below (same
// icon-over-label tile style as AppFeatureMenu.vue's mobile nav grid) now sits where that
// choice used to be, with 自訂篩選邏輯 as just one more tile alongside each template category —
// picking a category tile drills into that one category's template list instead of a single
// long list grouped under every category at once. Every open starts back at the grid（@open）.
const step = ref<'grid' | 'category'>('grid')
const selectedCategory = ref<string | null>(null)

function close() {
  visible.value = false
}

function chooseCustom() {
  emit('custom')
  close()
}

function chooseCopy() {
  emit('copy')
  close()
}

function chooseTemplate(template: ScreenerTemplateOption) {
  if (template.status !== 'AVAILABLE') return
  emit('template', template.id)
  close()
}

function openCategory(category: string) {
  selectedCategory.value = category
  step.value = 'category'
}

function backToGrid() {
  step.value = 'grid'
  selectedCategory.value = null
}

// Grouped by the backend's own `category` field (大師策略／量化因子／台股籌碼面／存股主題
// as of writing) rather than a frontend-maintained list — a new category added server-side
// just shows up as its own tile here with no code change needed (falling back to the generic
// Collection icon below for any name not in CATEGORY_ICONS).
const groupedTemplates = computed(() => {
  const groups = new Map<string, ScreenerTemplateOption[]>()
  for (const template of props.templates) {
    const list = groups.get(template.category) ?? []
    list.push(template)
    groups.set(template.category, list)
  }
  return [...groups.entries()]
})

const activeTemplates = computed(() => {
  if (!selectedCategory.value) return []
  return props.templates.filter(t => t.category === selectedCategory.value)
})
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="step === 'grid' ? '新增篩選' : selectedCategory!"
    class="condition-panel condition-panel--narrow"
    modal-class="condition-panel-overlay"
    append-to-body
    @open="backToGrid"
  >
    <!-- 格子是全站的 .app-tile-grid（main.css），新增欄位組合同一套 -->
    <div v-if="step === 'grid'" class="app-tile-grid">
      <button
        v-for="[category, items] in groupedTemplates"
        :key="category"
        type="button"
        class="app-card app-tile"
        @click="items.length > 1 ? openCategory(category) : chooseTemplate(items[0]!)"
      >
        <!-- 一類只有一組的（普通股的五組，2026-12-22）格子就是那一組，不用再點一層 -->
        <el-icon class="app-tile__icon"><component :is="filterTemplateCategoryIcon(category)" /></el-icon>
        <span class="app-tile__label">{{ items.length > 1 ? category : items[0]!.name }}</span>
        <span v-if="items.length > 1" class="app-tile__count">{{ items.length }}<span class="visually-hidden"> 組</span></span>
      </button>

      <!-- Last tile, not first — the template categories above are the "browse options
           we curated" path and read as the primary offering; 自訂篩選邏輯 is the fallback
           for "none of those fit," which belongs at the end, not competing for the first
           (most-noticed) grid slot. -->
      <button type="button" class="app-card app-tile" @click="chooseCopy">
        <el-icon class="app-tile__icon"><CopyDocument /></el-icon>
        <span class="app-tile__label">複製目前這組</span>
      </button>
      <button type="button" class="app-card app-tile" @click="chooseCustom">
        <el-icon class="app-tile__icon"><Edit /></el-icon>
        <span class="app-tile__label">空白開始</span>
      </button>

      <div v-if="templatesLoading" class="app-tile-grid__status">載入中…</div>
    </div>

    <div v-else class="new-preset-dialog__browse">
      <button type="button" class="new-preset-dialog__back" @click="backToGrid">
        <el-icon><ArrowLeft /></el-icon>返回
      </button>

      <div v-if="!activeTemplates.length" class="new-preset-dialog__status">目前沒有可用的策略</div>
      <div v-else class="new-preset-dialog__templates">
        <button
          v-for="template in activeTemplates"
          :key="template.id"
          type="button"
          class="app-card new-preset-dialog__template"
          :class="{ 'is-pending': template.status !== 'AVAILABLE' }"
          :aria-disabled="template.status !== 'AVAILABLE'"
          @click="chooseTemplate(template)"
        >
          <div class="new-preset-dialog__template-head">
            <span class="new-preset-dialog__template-name">{{ template.name }}</span>
            <!-- 付費／免費標籤 2026-10-06 拿掉：範本＝篩選結果，依法規底線不分付費（業務中台 同日移除 tier 欄位）。
                 還沒開放的用 aria-disabled 而不是 disabled：仍可聚焦、仍會朗讀名稱與「即將推出」，chooseTemplate 自己擋 -->
            <el-tag v-if="template.status !== 'AVAILABLE'" type="info" effect="plain">即將推出</el-tag>
          </div>
          <p class="new-preset-dialog__template-desc">{{ template.description }}</p>
          <p v-if="template.pendingReason" class="new-preset-dialog__template-pending">{{ template.pendingReason }}</p>
        </button>
      </div>
    </div>

    <p v-if="step === 'grid' && strategiesLink" class="new-preset-dialog__strategies">
      <NuxtLink :to="STRATEGIES_PATH" class="hub-inline-link">看每組選股策略的介紹 ›</NuxtLink>
    </p>
  </el-dialog>
</template>

<style scoped>
/* 連結本身至少 44px 高（觸控目標），所以段落不另外留上下距離以外的空間 */
.new-preset-dialog__strategies {
  margin: 8px 0 0;
}

.new-preset-dialog__strategies a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}

.new-preset-dialog__status {
  padding: 24px 0;
  text-align: center;
  color: var(--el-text-color-secondary);
  font-size: 1rem;
}

.new-preset-dialog__back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 12px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 1rem;
  cursor: pointer;
}

.new-preset-dialog__back:hover {
  color: var(--el-color-primary);
}

.new-preset-dialog__templates {
  max-height: 60vh;
  overflow-y: auto;
}

/* Whole card is the click target — same real <button> + hover-border pattern as
   .new-preset-dialog__tile, just left-aligned block layout instead of that one's centered
   icon-over-label, since the tag row + description here read better as stacked blocks.
   Pending templates stay disabled (native disabled, not just a visual dim) — chooseTemplate
   already no-ops for them, this is what stops the click and the hover border from firing. */
.new-preset-dialog__template {
  display: block;
  width: 100%;
  padding: 12px;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease;
}

.new-preset-dialog__template:not(.is-pending):hover {
  border-color: var(--el-color-primary-light-5);
}

.new-preset-dialog__template + .new-preset-dialog__template {
  margin-top: 8px;
}

/* 不降透明度：淡掉的文字對比不夠，「即將推出」標籤已經說明了狀態 */
.new-preset-dialog__template.is-pending {
  cursor: not-allowed;
}

.new-preset-dialog__template-head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.new-preset-dialog__template-name {
  font-size: 1rem;
  font-weight: 600;
}

.new-preset-dialog__template-desc {
  margin: 6px 0 0;
  font-size: 1rem;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}

.new-preset-dialog__template-pending {
  margin: 4px 0 0;
  font-size: 1rem;
  color: var(--el-text-color-placeholder);
  line-height: 1.5;
}
</style>
