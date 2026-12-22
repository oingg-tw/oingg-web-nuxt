import type { MetricCategory } from '~/composables/screener/useFilterSchema'
import type { ScreenerResultColumn, ScreenerResultRow } from '~/composables/screener/useFilterSearch'
import type { ScreenerTemplate } from '~/composables/screener/useScreenerTemplates'
import type { ColumnPresetTemplate } from '~/composables/screener/useScreenerColumnPresets'
import type { PresetSelectItem } from '~/components/screener/ScreenerPresetSelect.vue'

// 篩選器頁籤的**資料模型**：型別，加上幾支只讀參數、不閉包任何狀態的純函式。
// 2026-10-02 從 useScreenerTabs.ts 抽出來（拆檔的最後一步，前三刀是條件編輯／欄位組合／頁籤增刪改）。
//
// 為什麼值得獨立一個檔案：這些型別的註解**就是**這份資料模型的文件——為什麼有 columnViewCache、
// 為什麼 sectorMode 是一個模式而不是第二個清單、為什麼 loadingMore 要跟 loading 分開——而它們被
// 四個 composable 與兩個元件共用。夾在核心的實作前面，讀起來像是核心的內部細節，它們不是。
//
// 計畫原本把檔名寫成 screener-tab-types.ts；這裡叫 model 是因為它不只有型別。那幾支純函式
// （`columnViewCacheKey`、`sectorScopeFor`、兩個 sector setter）本來就不該住在 composable 的閉包裡，
// 它們只是 `(tab, …) => …`。
// Each tab is an independent, backend-persisted preset (POST /screener/presets on
// creation) — switching tabs never re-fetches, since every tab keeps its own last-run
// results until its own filters change again.
//
// "新增條件" doesn't append anything here directly — it opens the field picker
// (ScreenerConditionPanel), then once a field's picked, the value editor
// (ScreenerRangeEditor), and only once the user actually sets a value does a
// real slot get pushed here (see closeRangeEditor). Picking a field but abandoning the value
// editor without setting anything never creates a slot at all — per explicit feedback that
// the old "add first, ask questions later" flow left a visible empty filter on screen before
// the user had chosen anything. Reassigning an already-filled slot's field goes through the
// same two dialogs, just against a real slot instead of a still-being-built one.
export interface TabFilterSlot {
  id: number
  fieldId: string | null
  fieldLabel: string | null
  min: number | null
  max: number | null
  exclude: boolean
  // 類別型條件選了哪些項目（2026-10-15）；數字型條件不帶。exclude 對類別型的意思是「排除這些」
  values?: (string | number)[]
}

// 條件用到的欄位上游拿掉了（2026-11-05）：算不出來，也不能默默少掉這個條件（業務中台對這種存檔回 400，結果會比用戶以為的多），所以膠囊寫這個
// 名字、不查，結果區說明並給移除的按鈕。只擋查詢、不動帳號裡的存檔：型錄暫時沒有也可能是上游部署的時間差（market.EOD，2026-10-21 被誤刪過）
export const GONE_FIELD_LABEL = '已下架的條件'
export const goneSlot = (slots: TabFilterSlot[]) => slots.find(slot => slot.fieldLabel === GONE_FIELD_LABEL)
// 還沒填數字的條件（2026-12-22，官方範本只帶指標、不帶數字）：有一個沒填就不查——業務中台把沒有上下限的條件當成「有值就算」，會列出一千多家。
// 結果區換成 ScreenerFillConditions。類別型沒勾的（values 是空陣列）不算條件，照舊略過
export const blankSlots = (slots: TabFilterSlot[]) =>
  slots.filter(slot => slot.fieldId !== null && slot.values === undefined && slot.min === null && slot.max === null && slot.fieldLabel !== GONE_FIELD_LABEL)

// 查詢被擋下來（4xx）：上游的理由是寫給工程師的（英文、欄位 id、API 路徑），不給用戶看
export const SEARCH_REJECTED_TEXT = '查不出結果，請調整條件或欄位後再試'

// 上游不認得的欄位（2026-12-05，使用者回報普通股篩選跳「查不出結果，請調整條件或欄位後再試」）：網站的型錄還列著、上游已經拿掉時（伺服器的
// 型錄快取最多舊 25 小時，瀏覽器分頁整個 session 留著第一次讀到的那份），存過的條件照送，上游回 400。讀出是哪一欄，呼叫端當成型錄沒有它：
// 條件寫「已下架的條件」，自己帶的欄位或排序拿掉再查。普通股（POST /screener、存檔的 run）與 ETF（POST /etf-screener）同一個代碼
export function rejectedFieldOf(error: unknown): string | null {
  return businessErrorCode(error) === 'unknown_filter_field' ? businessErrorField(error) : null
}

// 在別的分頁或裝置刪掉的，/run 整個回 404：是這組篩選（screen）還是查詢用的欄位組合（columns）
export function deletedElsewhere(error: unknown): 'screen' | 'columns' | null {
  const code = businessErrorCode(error)
  return code === 'screener_preset_not_found' ? 'screen' : code === 'column_preset_not_found' ? 'columns' : null
}

// 條件編輯（useScreenerConditionEditor）只碰頁籤的這三個欄位——普通股、特別股、ETF 三組的頁籤都滿足它，共用同一套條件流程
export interface ConditionTab {
  slots: TabFilterSlot[]
  columns: ResultColumnChoice[]
  searched: boolean
}

// 三組篩選共用的畫面（ScreenerPageShell）看得到的頁籤：普通股的 ScreenerTab 與特別股／ETF 的頁籤（useUniverseScreener）都滿足它
export interface WorkspaceTab extends ConditionTab {
  id: string
  name: string
  results: ScreenerResultRow[]
  page: number
  totalPages: number
  total: number
  sortField: string | null
  sortOrder: 'asc' | 'desc' | null
  loading: boolean
  loadingMore: boolean
}

// 新增篩選對話框列出的範本：普通股來自 GET /screener/templates，特別股與 ETF 是本地的幾組起點
export type ScreenerTemplateOption = Pick<ScreenerTemplate, 'id' | 'name' | 'category' | 'description' | 'status' | 'pendingReason'>

// ScreenerPageShell 從這裡拿到它畫的每一樣東西（2026-10-15 三組篩選重新設計，「三組最後使用 UIUX 要接近」）。
// 三組的差異只在實作：普通股是 useScreenerTabs，特別股與 ETF 是 useUniverseScreener。畫面只有 ScreenerPageShell 一份，
// 改一個控制項三組一起改，不會有哪一頁漏接。頁面傳 reactive(...) 進來，裡面的 ref 會自動解開。
//
// 方法用「方法」語法宣告（不是箭頭屬性）：普通股的實作吃 ScreenerTab，比 WorkspaceTab 多欄位，方法語法讓它可以直接放進來。
export interface ScreenerWorkspace {
  // 登入狀態與清單都讀到了才畫（沒登入的那一瞬間不要閃一個空的）
  ready: boolean
  categories: MetricCategory[]
  activeTab: WorkspaceTab | null
  // 結果表的排序：server＝點表頭打後端（普通股、ETF），client＝在手上的列自己排（特別股，全部一次讀進來）
  sortMode: 'server' | 'client'
  rowLink(symbol: string): string
  // 每一格的連結（普通股：那家公司這支指標的頁；ETF、特別股：那個面向的頁）；null＝整列連 rowLink
  cellLink(symbol: string, field: string): string | null
  // 有「顯示期別」開關的才給（null：欄名照原樣、不印每格日期，特別股）。suffix：開關關掉時從欄名拿掉的那段（不給是普通股的「（期別）」）；
  // cellDates：每格下面也印期別（只有普通股的值帶日期）。ETF 從 2026-12-22 也有（使用者：「screener/etf 表頭請比照個股 也可以開關資料時間」），拿掉的是基金月報的月份
  periodToggle: { suffix?: RegExp, cellDates: boolean } | null
  // 整份結果的資料日期（特別股是最新收盤日）；沒有就不顯示
  dataDate: string | null

  // 我的篩選
  presetItems: PresetSelectItem[]
  activeTabId: string
  selectTab(id: string): void
  openNewTabDialog(): void
  // 管理彈窗一次存好幾項時由 ScreenerPageShell 依序 await（刪除做完才排序）
  renamePreset(id: string, name: string): Promise<void> | void
  removePreset(id: string): Promise<void> | void
  reorderTabs(ids: string[]): Promise<void> | void
  // 管理彈窗的「複製」：用 id 那一組的條件建立新的一組、取這個名稱，回傳新的 id（失敗是 null，提示由它自己出）
  copyPreset(id: string, name: string): Promise<string | null>
  saveActiveTab(): void

  // 顯示欄位
  columnSetItems: PresetSelectItem[]
  activeColumnSetId: string
  selectColumnSet(id: string): void
  openNewColumnPresetDialog(tab: WorkspaceTab): void
  // 欄位設定彈窗的「這一組」按「儲存」時，同上依序 await
  renameColumnSet(id: string, name: string): Promise<void> | void
  removeColumnSet(id: string): Promise<void> | void
  reorderColumnSets(ids: string[]): Promise<void> | void
  // 同 copyPreset，複製的是欄位
  copyColumnSet(id: string, name: string): Promise<string | null>
  saveColumnSet(): void
  // 欄位設定彈窗按「儲存」：整份欄位一次換掉（多了欄位要重查；排序的那一欄不在了就清掉排序）
  applyColumnChoices(tab: WorkspaceTab, columns: ResultColumnChoice[]): Promise<void> | void

  // 條件（useScreenerConditionEditor）
  pickerVisible: boolean
  pickerCurrentFieldId: string | null
  rangeEditorVisible: boolean
  rangeEditorSlot: TabFilterSlot | null
  // slotId null＝新增條件
  openFieldPicker(tab: WorkspaceTab, slotId: number | null): void
  openRangeEditor(tab: WorkspaceTab, slotId: number): void
  removeSlot(tab: WorkspaceTab, slotId: number): void
  handleSelect(fieldId: string, fieldLabel: string): void
  changeRangeEditorPeriod(fieldId: string): void
  backToPicker(): void
  // 手機的條件清單（面板的第一頁）與「完成」回到上一頁
  listVisible: boolean
  openConditionList(tab: WorkspaceTab): void
  finishStep(): void
  // 面板裡改的是草稿（2026-11-09）：清單畫草稿的條件；「儲存」換回頁籤，closePanel（取消、×、Esc）丟掉
  draftSlots: TabFilterSlot[] | null
  savePanel(): void
  closePanel(): void

  // 結果表
  loadMoreResults(tab: WorkspaceTab): void
  changeSort(tab: WorkspaceTab, field: string | null, order: 'asc' | 'desc' | null): void
  handleReorderColumns(tab: WorkspaceTab, fields: string[]): void

  // 新增篩選／新增欄位組合的對話框
  newTabDialogVisible: boolean
  templates: ScreenerTemplateOption[]
  templatesLoading: boolean
  addTab(): void
  addTemplateTab(id: string): void
  copyActiveTab(): void
  newColumnPresetDialogVisible: boolean
  columnPresetTemplates: ColumnPresetTemplate[]
  columnPresetTemplatesLoading: boolean
  confirmCustomColumnPreset(): void
  applyColumnPresetTemplate(key: string): void
}

// Display columns are their own saved resource (/screener/column-presets), separate from
// filter presets. Each screener tab gets its own backing column-preset, created lazily
// the first time the tab has any columns to show — `columnPresetId` tracks it so later
// edits PATCH the same one instead of creating duplicates. The server also remembers a
// preset's last-viewed columnPresetId on its own, so after any run this gets reconciled
// to whatever the server says was actually applied (which may already be set from a
// previous session, even before this tab has been searched here).
export interface ResultColumnChoice {
  field: string
  label: string
}

// One fetched column view — this tab's results/columns as seen through one particular
// column-preset. Cached per tab so flipping back and forth between column-preset tabs
// re-displays instantly instead of re-hitting the API every time. Page/pageSize/totalPages
// travel with it too, so returning to a column-preset you'd paged into earlier restores
// that same page instead of silently resetting to page 1.
interface ScreenerColumnView {
  results: ScreenerResultRow[]
  resultColumns: ScreenerResultColumn[]
  columns: ResultColumnChoice[]
  page: number
  pageSize: number
  totalPages: number
  // 符合條件的總檔數（業務中台 回應的 count；2026-10-07 實測是整個結果集的總數、不是這一頁的筆數）
  total: number
  // Scoped to the column view (not the tab as a whole) because a metric sortField only
  // makes sense against the fields that column-preset actually shows — carrying it over to
  // a different column-preset's fetch risks asking 業務中台 to sort by a field that request's
  // columns don't include. Reset to null rather than carried forward on a switch to an
  // uncached view (see switchColumnPreset).
  sortField: string | null
  sortOrder: 'asc' | 'desc' | null
  // 這些列是照哪個排序查到的（同 ScreenerTab.resultsSort）
  resultsSort?: string
}

// Server-side pagination (業務中台 /screener and /screener/presets/{id}/run both take
// page/pageSize now) — page is 1-indexed. Every tab keeps its own, since each is an
// independent search against its own filters.
export const SCREENER_TAB_PAGE_SIZE = 20

export interface ScreenerTab extends WorkspaceTab {
  // UUID (a real backend-persisted preset) — never a sequential integer.
  id: string
  name: string
  // 條件。證交所類股（2026-10-15 起）也是其中一個類別型條件（fieldId 是 SECTOR_FIELD_ID），送出時才轉成 sectorCodes／
  // excludeSectorCodes（sectorScopeFor）；原本是條件區旁邊另一組「包含／排除＋多選」，三組篩選統一之後跟其他條件同一種膠囊
  slots: TabFilterSlot[]
  // 還沒存進帳號（從 ?template／?sector 打開的、訪客的那一組）：查詢走無狀態的 POST /screener，不 PATCH 條件。
  // 原本登入的人每點一次 ?template 就新建一組、?sector 會蓋掉目前那一組已存的類股（2026-10-15 三組篩選重新設計修掉）
  unsaved?: boolean
  columns: ResultColumnChoice[]
  columnPresetId: string | null
  // 未儲存的頁籤自己帶的欄位（網址來的），換到某一組欄位組合時記著，選單上選得回來；沒換過的話就是 columns
  ownFields?: string[]
  // 上次改欄位沒存進帳號：下一次查詢補送，不然查詢讀帳號裡的欄位，畫面上剛改的會被蓋回去
  columnsUnsaved?: boolean
  // Keyed by columnViewCacheKey(columnPresetId) — 'default' for null. tab.columns /
  // tab.results / tab.resultColumns always mirror whichever entry columnPresetId
  // currently points to; the cache is the source of truth for everything not currently
  // on screen, so re-selecting a previously-viewed column-preset is a pure local swap.
  columnViewCache: Record<string, ScreenerColumnView>
  results: ScreenerResultRow[]
  resultColumns: ScreenerResultColumn[]
  page: number
  pageSize: number
  totalPages: number
  // 符合條件的總檔數（業務中台 回應的 count；2026-10-07 實測是整個結果集的總數、不是這一頁的筆數）
  total: number
  // 整個結果集的排序（業務中台，2026-09-01 實測）——只能是 symbol 或指標欄位；"name" 後端不支援（見 ScreenerSortParams），
  // 在 SharedMetricTable 裡做頁內的用戶端排序。
  sortField: string | null
  sortOrder: 'asc' | 'desc' | null
  // 畫面上這些列是照哪個排序查到的：下一頁只接在同一個排序的列後面（loadMoreResults，2026-11-16）
  resultsSort?: string
  loading: boolean
  // Separate from `loading` on purpose — `loading` drives SharedMetricTable.vue's
  // full-table loading overlay for a real search/reset; this drives only the small
  // append-slot indicator for an infinite-scroll "load next batch" fetch, so scrolling
  // near the bottom doesn't flash the whole table under an opaque overlay every time.
  loadingMore: boolean
  searched: boolean
  renaming: boolean
  renameDraft: string
}

// Column-presets are a global, per-user catalog with no ownership tie to any one filter
// preset — a filter preset holds only its conditions, a column-preset holds only a
// display configuration (which columns, i.e. what the table shows), and neither belongs
// to the other.
//
// No more "預設" sentinel tab standing in for columnPresetId = null — removed 2026-09-01
// per 業務中台's own read (they'd just shipped null resolving server-side to a real curated
// "overview" preset, which made the client's separate always-there empty tab redundant, not
// load-bearing): once a user has ≥1 saved ColumnPreset, isDefault on a real, owned preset
// already answers "what opens first" better than a magic tab that never actually held
// anything of its own. null now only ever flows to the API for the true zero-preset case
// (a fresh account, or briefly before the first list() resolves) — see
// resolveDefaultColumnPresetId below, which every tab-bootstrap path runs through instead of
// defaulting to null whenever the user actually has a preset to fall back to.
export interface ColumnPresetOption {
  id: string
  name: string
  isDefault: boolean
  // 這一組的欄位：未儲存的頁籤走無狀態查詢，要自己帶欄位（存過的頁籤由伺服器依 columnPresetId 解析）
  fields: string[]
}

// 業務中台 把型錄外的股價（stock.price）接在回應的最後一欄，不管送出時排第幾（2026-10-15 實測：送在第一欄、回來在最後）。
// 照送出的順序排回去，不然結果表一重畫（例如 0 檔之後回來）股價就從第一欄跳到最後。沒送過的欄位留在後面（sort 是穩定的）。
export function inRequestedOrder<T extends { field: string }>(columns: T[], requested: string[]): T[] {
  const rank = new Map(requested.map((field, index) => [field, index]))
  return [...columns].sort((a, b) => (rank.get(a.field) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.field) ?? Number.MAX_SAFE_INTEGER))
}

export function toColumnPresetOption(preset: { id: string; name: string; isDefault: boolean; columns: { field: string }[] }): ColumnPresetOption {
  return { id: preset.id, name: preset.name, isDefault: preset.isDefault, fields: preset.columns.map(column => column.field) }
}

// export 給 useScreenerTabColumnPresets 用（2026-10-02 拆檔時）——兩邊都要用同一個 key 規則讀寫
// tab.columnViewCache，各寫一份就是一個等著漂移的 bug（key 算得不一樣等於快取永遠 miss）。
export function columnViewCacheKey(columnPresetId: string | null) {
  return columnPresetId === null ? 'default' : String(columnPresetId)
}

// ── 類股範圍 ───────────────────────────────────────────────────────────────────
// 證交所類股是一個類別型條件（2026-10-15）：values 是類股代碼、exclude 是「排除這些類股」。跟指標條件是兩套分類系統，
// 所以它不是上游型錄的指標，由前端加進「基本資料」（withSectorCondition），送出時從條件裡拿出來、轉成 業務中台 的 sectorCodes／excludeSectorCodes。
// 2026-11-16 起叫 sector.name（詞彙檢核 X17 第 1 步：值一直是類股名稱；業務中台之後把 sector.code 改成真的類股代碼）。存檔、網址裡的舊 id
// 由 replacedField 換過來。當條件時 values 照舊是類股代碼、送出時轉成 sectorCodes，這個 id 不會送到業務中台
export const SECTOR_FIELD_ID = 'sector.name'

export function sectorSlot(id: number, codes: string[], exclude: boolean): TabFilterSlot {
  return { id, fieldId: SECTOR_FIELD_ID, fieldLabel: '類股', min: null, max: null, exclude, values: codes }
}

// The one place the sector condition turns into wire fields. Both keys are always present (never
// spread-conditionally) so a PATCH that switches modes actively CLEARS the other side rather
// than leaving the preset's stale list in place — 業務中台 400s when both arrive non-empty, and a
// request that says what it means doesn't depend on its auto-clear.
export function sectorScopeFor(tab: Pick<ScreenerTab, 'slots'>): { sectorCodes: string[]; excludeSectorCodes: string[] } {
  const slot = tab.slots.find(item => item.fieldId === SECTOR_FIELD_ID)
  // 類股代碼是字串（選項目的值也可能是數字，例如河道位置，但那不是這一格）
  const codes = (slot?.values ?? []).map(String)
  return slot?.exclude ? { sectorCodes: [], excludeSectorCodes: codes } : { sectorCodes: codes, excludeSectorCodes: [] }
}

// ── 已經持有 ───────────────────────────────────────────────────────────────────
// 2026-10-22，使用者：「screener 加上一個指標 叫做 已經持有」，選了條件＋欄位、可以選帳戶、三組都要。條件是帳戶的類別型條件（values 是帳戶 id，
// 包含＝選的帳戶裡任一個有持股、排除＝選的帳戶都沒有），欄位是有這一檔的帳戶名稱。個人資料不在上游型錄，由前端加進挑選面板（withHeldCondition）。
// 普通股與 ETF 送出時轉成 業務中台 body 最上層的 heldPortfolioIds／excludeHeldPortfolioIds（同類股），特別股在瀏覽器裡篩（usePreferredSource）。
// ETF、特別股的畫面欄位 id 帶 .snapshot（useUniverseScreener），存進帳號與網址的都是 HELD_FIELD_ID
export const HELD_FIELD_ID = 'holding.portfolioNames'
export const isHeldField = (fieldId: string | null): boolean => fieldId === HELD_FIELD_ID || fieldId === `${HELD_FIELD_ID}.snapshot`

export function heldSlot(id: number, ids: string[], exclude: boolean): TabFilterSlot {
  return { id, fieldId: HELD_FIELD_ID, fieldLabel: '已經持有', min: null, max: null, exclude, values: ids }
}

export function heldScopeFor(slots: TabFilterSlot[]): { heldPortfolioIds: string[]; excludeHeldPortfolioIds: string[] } {
  const slot = slots.find(item => isHeldField(item.fieldId))
  const ids = (slot?.values ?? []).map(String)
  return slot?.exclude ? { heldPortfolioIds: [], excludeHeldPortfolioIds: ids } : { heldPortfolioIds: ids, excludeHeldPortfolioIds: [] }
}

// 送出時放在 body 最上層的範圍（類股、已經持有）。四個鍵都給，理由同 sectorScopeFor
export function scopeFor(tab: Pick<ScreenerTab, 'slots'>) {
  return { ...sectorScopeFor(tab), ...heldScopeFor(tab.slots) }
}

// 還沒查到結果的欄位（網址、範本、換欄位組合時先放進去的）：表頭先寫型錄的名稱，查詢失敗時才不會一直停在 liveMarketCap.EOD 這種代號
//（2026-12-07，本機業務中台查詢 500 時看到）。型錄外的三欄照查詢回來時的寫法；查到了 applyRunResult 換成回應的
// 觀察清單、持股的欄名也讀這一份（useWatchlistColumns，2026-12-08 欄名同篩選）
export const OFF_CATALOG_LABELS: Record<string, string> = { 'stock.price': '收盤價', [SECTOR_FIELD_ID]: '類股', [HELD_FIELD_ID]: '已經持有' }
export function pendingColumns(categories: MetricCategory[] | undefined, fields: string[]): ResultColumnChoice[] {
  return fields.map((field) => {
    const located = categories ? locateFieldInSchema(categories, field) : null
    return { field, label: located ? columnLabelFrom(metricDisplayName(located.metric), located.field.name) : OFF_CATALOG_LABELS[field] ?? field }
  })
}

// 這一組的排序寫成存回帳號的樣子（業務中台 c9e2208）：兩個一起給，都 null 是清掉
export function sortPatchOf(tab: Pick<ScreenerTab, 'sortField' | 'sortOrder'>) {
  return tab.sortField && tab.sortOrder ? { sortField: tab.sortField, order: tab.sortOrder } : { sortField: null, order: null }
}

// 挑選面板裡的「已經持有」：自成「我的持股」一類放最後（個人資料，不跟財報指標混在一起）。只給登入的人，帳戶讀到了卻一個都沒有就不加。
// 選項是帳戶；條件裡有、清單裡沒有的 id 是刪掉的帳戶（業務中台 執行時當成沒持股）。欄位的值是好幾個帳戶名稱用「、」串起來（joinedOptions）。
// fieldId 決定指標與欄位的 key：普通股 holding.portfolioNames，ETF、特別股 holding.portfolioNames.snapshot
export function withHeldCondition(categories: MetricCategory[], portfolios: { portfolioId: string; name: string }[] | null, fieldId = HELD_FIELD_ID): MetricCategory[] {
  if (portfolios?.length === 0) return categories
  const cut = fieldId.lastIndexOf('.')
  const metric = {
    key: fieldId.slice(0, cut),
    name: '已經持有',
    path: fieldId.slice(0, cut),
    unit: '',
    sort: 0,
    kind: 'categorical' as const,
    options: (portfolios ?? []).map(portfolio => ({ value: portfolio.portfolioId, label: portfolio.name })),
    // 帳戶清單還沒讀到時不能說是刪掉的
    missingOptionLabel: portfolios ? '已刪除的帳戶' : '…',
    joinedOptions: true,
    // 搜「持股」要找得到（分類就叫我的持股）
    searchAliases: ['我的持股'],
    description: '你記錄的持股裡，哪些帳戶有這一檔',
    fields: [{ key: fieldId.slice(cut + 1), name: '已經持有', period: 'snapshot', unit: '', sort: 0 }]
  }
  return [...categories, { key: 'holding', name: '我的持股', sort: Number.MAX_SAFE_INTEGER, metrics: [metric] }]
}

// 挑選面板裡的「類股」。放在型錄的「基本資料」裡、市場別後面（2026-10-22，使用者：「為什麼 篩選指標 類股 不放在 基本資料中?
// 產業不算是基本資料嗎」——原本自成一個分類排最後）；型錄沒有基本資料時才自成一類。
// 條件也是欄位（同一天：「篩選指標 與 欄位 應該要有非常多重疊才對」）：同已經持有，條件送代碼，欄位是 業務中台 填的類股名稱
export function withSectorCondition(categories: MetricCategory[], sectors: Pick<ScreenerSector, 'code' | 'name' | 'screenerCount' | 'subSectors'>[]): MetricCategory[] {
  const profile = categories.find(category => category.key === 'profile')
  const metric = {
    key: 'sector',
    name: '類股',
    path: 'sector',
    unit: '',
    sort: Math.max(-1, ...(profile?.metrics ?? []).map(item => item.sort)) + 1,
    kind: 'categorical' as const,
    // 使用者叫它產業（上面那句「產業不算是基本資料嗎」），站上的產業頁也叫產業：搜「產業」要找得到（2026-11-15）
    searchAliases: ['產業別'],
    options: sectors.flatMap(sector => [
      { value: sector.code, label: sector.name, count: sector.screenerCount },
      ...sector.subSectors.map(sub => ({ value: sub.code, label: sub.name, count: sub.screenerCount, parent: sector.code }))
    ]),
    fields: [{ key: 'name', name: '類股', period: 'snapshot', unit: '', sort: 0 }]
  }
  if (!profile) return [...categories, { key: 'sector', name: '類股', sort: Number.MAX_SAFE_INTEGER, metrics: [metric] }]
  return categories.map(category => (category === profile ? { ...category, metrics: [...category.metrics, metric] } : category))
}
