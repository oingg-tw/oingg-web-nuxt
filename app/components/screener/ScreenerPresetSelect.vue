<script setup lang="ts">
// 「我的篩選」與「顯示欄位」共用的一列：下拉選單＋「＋新增」＋「管理」（2026-10-15 三組篩選重新設計，使用者選「一個選單＋欄位選單」）。
// 取代原本的兩排分頁標籤（PresetFolder）：標籤一多，手機上整列超出畫面（ETF 那一列量到 1386px 寬），切換時標籤列與內容高度也會跳。
// 下拉選單不論有幾組都只佔一行。
//
// 「管理」打開 ScreenerPresetManageDialog（2026-10-22，原本是下拉選單）：一次看到全部、按「儲存」才套用，變更整包交給父層（manage）。
// 兩組都有「管理」：顯示欄位的「管理」2026-10-21 併進欄位設定，11/1 使用者「希望管理 欄位設定 分開」又搬回來
import type { PresetChanges } from '~/utils/preset-changes'

export interface PresetSelectItem {
  id: string
  name: string
  // false＝不能改名、移動、刪除（內建的「全部 ETF」「基本欄位」、訪客那一組）
  editable?: boolean
  // 還沒存進帳號：名稱後面標「未儲存」，旁邊出現「存成…」按鈕（訪客按下去是登入）
  unsaved?: boolean
}

const props = defineProps<{
  // 看得見的標籤，也是這一組控制項的名稱：「我的篩選」「顯示欄位」
  label: string
  items: PresetSelectItem[]
  // 「＋新增」的可及名稱：「新增篩選」「新增欄位組合」
  addLabel?: string
  // 目前這一組未儲存時的按鈕文字：「存成我的篩選」「存成我的欄位組合」；沒給就沒有這顆（還有條件沒填數字時）
  saveLabel?: string
  // 只選不管理（觀察清單的顯示欄位：組合的新增、改名、刪除都在篩選）：沒有「＋新增」與「管理」
  pickOnly?: boolean
  // 外框（container）窄於 720px 時標籤收進選單框裡當前綴、「＋新增」只留「＋」、「存成…」換到下一行：結果區的「顯示欄位」用「欄位」
  //（2026-10-22 操作區方案 A），設定區的「我的篩選」用「篩選」（同日設定區方案 B）
  compactLabel?: string
}>()

const activeId = defineModel<string>('activeId', { required: true })

const emit = defineEmits<{
  add: [triggerEl: HTMLElement]
  manage: [changes: PresetChanges]
  save: []
}>()

const manageOpen = ref(false)
const uid = useId()
const labelId = `${uid}-label`
const activeItem = computed(() => props.items.find(item => item.id === activeId.value) ?? null)

function optionLabel(item: PresetSelectItem) {
  return item.unsaved ? `${item.name}（未儲存）` : item.name
}
</script>

<template>
  <div class="screener-preset-select" :class="{ 'screener-preset-select--compact': compactLabel }" role="group" :aria-labelledby="labelId">
    <span :id="labelId" class="screener-preset-select__label">{{ label }}</span>
    <!-- aria-label（不是 aria-labelledby）：Element Plus 只把 aria-label 轉給裡面真正的輸入框，aria-labelledby 留在外框（2026-10-15 axe 量到） -->
    <!-- ClientOnly：觀察清單與持股的顯示欄位在伺服器就畫（會員頁的第一個畫面），el-select 的 id 與彈出層的 z-index 在伺服器與瀏覽器
         順序不同，hydration 不一致（2026-11-14 量到）。接手前是同大小的佔位（.select-placeholder，觸控時同樣 44px），寫著現在那一組 -->
    <ClientOnly>
      <el-select
        :model-value="activeItem?.id ?? ''"
        class="screener-preset-select__select"
        :aria-label="label"
        @update:model-value="(id: string) => { activeId = id }"
      >
        <template v-if="compactLabel" #prefix>
          <span class="screener-preset-select__prefix" aria-hidden="true">{{ compactLabel }}</span>
        </template>
        <el-option v-for="item in items" :key="item.id" :label="optionLabel(item)" :value="item.id" />
      </el-select>
      <template #fallback>
        <span class="select-placeholder screener-preset-select__placeholder" aria-hidden="true"><span v-if="compactLabel" class="screener-preset-select__prefix">{{ compactLabel }}</span>{{ activeItem ? optionLabel(activeItem) : '' }}</span>
      </template>
    </ClientOnly>
    <el-button v-if="activeItem?.unsaved && saveLabel && !pickOnly" type="primary" class="screener-preset-select__button screener-preset-select__save" @click="emit('save')">{{ saveLabel }}</el-button>
    <el-button v-if="!pickOnly" class="screener-preset-select__button" :aria-label="addLabel" @click="emit('add', $event.currentTarget as HTMLElement)">＋<span class="screener-preset-select__add-text">新增</span></el-button>
    <el-button v-if="!pickOnly" class="screener-preset-select__button" :aria-label="`管理${label}`" @click="manageOpen = true">管理</el-button>
    <ScreenerPresetManageDialog v-if="!pickOnly" v-model:open="manageOpen" :label="label" :items="items" @save="changes => emit('manage', changes)" />
  </div>
</template>

<style scoped>
/* 手機：標籤、選單、按鈕各一行；外框寬 528px 起排成一行。外框是最近的容器：設定區（ScreenerPageShell）或結果表（SharedMetricTable，
   觀察清單與持股的指標也是），手機上都是視窗減左右邊距 32 */
.screener-preset-select {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.screener-preset-select__label {
  flex-basis: 100%;
  font-size: 1rem;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

/* 手機：選單獨佔一行（名稱不會被按鈕擠掉），按鈕排在下一行。高度是全站的控制項高度（element-plus.css 的 --app-control-height） */
/* 佔位（ClientOnly 接手前）跟選單同一套大小 */
.screener-preset-select__select,
.screener-preset-select__placeholder {
  flex: 1 1 100%;
  min-width: 0;
}

.screener-preset-select__button {
  margin: 0;
  font-size: 1rem;
}

@container (min-width: 528px) {
  /* 一行就不換行（選單會縮）：這一組放在別人的同一列裡時（設定區、結果表工具列）寬度看內容，而 Chrome 算「會換行」的 flex 容器
     的內容寬度只取最寬的一個子項、不是加總，整組會被擠成標籤／選單／按鈕三行（2026-10-15 量到 276px 寬） */
  .screener-preset-select {
    flex-wrap: nowrap;
  }

  .screener-preset-select__label {
    flex-basis: auto;
    /* 中文可以在任何字之間斷：不換行之後要縮的是選單，不是把標籤擠成直排 */
    flex-shrink: 0;
  }

  /* width 要寫死：只有 flex-basis 的話，整組靠內容決定寬度時選單只算到它最窄的寬度（箭頭加內距），名稱整個不見（2026-10-15 量到）。
     窄的時候還是可以縮，但不小於 160px */
  .screener-preset-select__select,
  .screener-preset-select__placeholder {
    flex: 0 1 280px;
    width: 280px;
    min-width: 160px;
  }
}

.screener-preset-select__prefix {
  display: none;
  color: var(--el-text-color-secondary);
}

.screener-preset-select__placeholder {
  gap: 8px;
}
/* compactLabel：外框窄於 720px——結果區（SharedMetricTable，同卡片版面的斷點）或設定區（ScreenerPageShell）——時標籤收進選單框、
   ＋新增只留＋；標籤只是不畫，照樣替整組命名。兩個 class 的選擇器，蓋過上面 528px 那段 */
@container not (min-width: 720px) {
  .screener-preset-select--compact {
    flex: 1 1 auto;
    flex-wrap: wrap;
    min-width: 0;
  }

  .screener-preset-select--compact .screener-preset-select__label,
  .screener-preset-select--compact .screener-preset-select__add-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* 從 7rem 長：選單吃掉＋與管理剩下的寬度，不會先佔一大塊把＋擠到下一行（字級 120%、360 寬時「＋」原本自己一行）。選單與接手前
     的佔位從同一個寬度起算、不看字：真的選單（Element）把選到的字疊在上面，字不算進它的寬度，佔位的字會算——原本兩邊都從 0 長，
     佔位想要 215px、選單 116px，觀察清單的骨架在 375 寬被擠到分段標題下一行，接手後跳回同一行（2026-11-15 正式建置量到 0.083）。
     7rem 比真的選單原本的寬（116px）少一點：375 寬「普通股3 檔」加這一組剛好 343px，留一點餘裕才排得進同一行 */
  .screener-preset-select--compact .screener-preset-select__select,
  .screener-preset-select--compact .screener-preset-select__placeholder {
    flex: 1 1 auto;
    width: 7rem;
    min-width: 0;
  }

  .screener-preset-select--compact .screener-preset-select__prefix {
    display: inline;
  }
  /* 未儲存時「存成…」自己一行、整組寬：選單、＋、管理留在第一行，不會被擠成選單＋存成一行、＋與管理另一行 */
  .screener-preset-select--compact .screener-preset-select__save {
    order: 1;
    flex: 1 1 100%;
  }
}
</style>
