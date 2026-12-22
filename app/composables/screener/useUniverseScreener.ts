import type { Ref } from 'vue'
import type { MetricCategory } from '~/composables/screener/useFilterSchema'
import type { FilterCriterion, ScreenerResultRow } from '~/composables/screener/useFilterSearch'
import type { ScreenerPreset } from '~/composables/screener/useScreenerPresets'
import type { ColumnPresetTemplate, ScreenerColumnPreset } from '~/composables/screener/useScreenerColumnPresets'
import type { ResultColumnChoice, ScreenerTemplateOption, TabFilterSlot, WorkspaceTab } from '~/composables/screener/screener-tab-model'
import type { PresetSelectItem } from '~/components/screener/ScreenerPresetSelect.vue'
import type { ScreenerResultTableColumn } from '~/components/shared/SharedMetricTable.vue'
import type { ScreenerUniverse } from '~/utils/screener-zone'

// 特別股與 ETF 的篩選狀態（2026-10-15 三組篩選重新設計）。畫面是 ScreenerPageShell，跟普通股同一份；這裡是另一個實作。
//
// 為什麼不用普通股的 useScreenerTabs：那一族是圍著普通股的後端長的——查詢走 /screener/presets/{id}/run、欄位由伺服器解析、
// 訪客走另一條路。這兩組的「我的篩選」「欄位組合」存在同一個後端資源（universe 分開，業務中台 84112d8），查詢卻是各自的
// （ETF 打 POST /etf-screener，特別股 28 檔一次讀進來自己篩），所以共用儲存與畫面，不共用查詢流程。
//
// 跟普通股一樣的（學一組就會用另外兩組）：改條件自動查、已存的那一組同時存回帳號；新增、改名、上下移、刪除。
// 只有這兩組有的：最前面一組內建的「全部」（進來就列出全部，使用者決定）與內建的「基本欄位」。內建的改了就標「未儲存」，
// 按「存成…」才存進帳號——免費額度是三組合計 3 組（業務中台 2026-10-15），不能一進來就替使用者建一組。

// 這兩組的欄位沒有期別。型錄轉成普通股的形狀（類別 → 指標 → 欄位）時每個指標只有一個 snapshot 欄位，條件膠囊、挑選面板、
// 結果表都直接能用。畫面上的欄位 id 是「欄位.snapshot」；存進帳號、送給查詢的是原本的欄位名，在這裡的邊界轉換。
const SNAPSHOT_SUFFIX = '.snapshot'

export function snapshotFieldId(field: string): string {
  return `${field}${SNAPSHOT_SUFFIX}`
}

export function snapshotField(fieldId: string): string {
  return fieldId.endsWith(SNAPSHOT_SUFFIX) ? fieldId.slice(0, -SNAPSHOT_SUFFIX.length) : fieldId
}

export interface SnapshotMetric {
  field: string
  name: string
  unit?: string
  kind?: 'numeric' | 'categorical' | 'date'
  options?: { value: string | number; label: string }[]
  description?: string
  columnOnly?: boolean
  // 同一個量的幾個期間（2026-12-09，ETF 的累積、年化報酬率）：指標的 key 是量的代碼（field），每個期間一個欄位，期間到設定範圍選；
  // 欄位 id 照舊是上游欄位名＋.snapshot（MetricField.id），存起來的條件與欄位組合不用換
  periods?: { field: string, period: string }[]
}

export function snapshotCategory(key: string, name: string, sort: number, metrics: SnapshotMetric[]): MetricCategory {
  return {
    key,
    name,
    sort,
    metrics: metrics.map((metric, index) => ({
      key: metric.field,
      name: metric.name,
      path: metric.field,
      unit: metric.unit ?? '',
      sort: index,
      kind: metric.kind ?? 'numeric',
      options: metric.options,
      description: metric.description ?? null,
      columnOnly: metric.columnOnly,
      fields: metric.periods
        ? [...metric.periods].sort((a, b) => periodSortRank(a.period) - periodSortRank(b.period)).map((period, sort) => ({ id: snapshotFieldId(period.field), key: period.period, name: metric.name, period: period.period, unit: metric.unit ?? '', sort }))
        : [{ key: 'snapshot', name: metric.name, period: 'snapshot', unit: metric.unit ?? '', sort: 0, description: metric.description }]
    }))
  }
}

// 查詢用的是原本的欄位名（不帶 .snapshot）；回來的列要用畫面的欄位 id 當 values 的鍵
export interface UniverseQuery {
  filters: FilterCriterion[]
  columns: string[]
  sort: { field: string; order: 'asc' | 'desc' } | null
  page: number
  pageSize: number
  // 只要這幾檔（觀察清單的 ETF、特別股段）；不給是整個母體
  symbols?: string[]
}

export interface UniverseResult {
  rows: ScreenerResultRow[]
  total: number
  totalPages: number
}

export interface UniverseTemplate extends ScreenerTemplateOption {
  filters: FilterCriterion[]
}

// 一組篩選的資料來源：三組的差異只寫在這裡（型錄、查詢、欄位格式、範本、點進去的頁面）
export interface UniverseSource {
  universe: Exclude<ScreenerUniverse, 'common'>
  // 內建的那一組「我的篩選」：沒有條件、列出全部
  allName: string
  categories: Readonly<Ref<MetricCategory[]>>
  // 型錄讀到了才開始（條件膠囊要用型錄的名稱）
  ready: Readonly<Ref<boolean>>
  // 內建「基本欄位」的欄位 id
  defaultColumns: string[]
  // 上游改過名的欄位（舊名 → 新名）：存檔的條件與排序、欄位組合、網址裡的舊名，讀進來就換成新名
  renamedFields?: Record<string, string>
  // 改名時連值也換了的類別欄位（新欄位名 → 舊值 → 新值）：存檔、網址裡的舊條件值讀進來就換成新值
  renamedValues?: Record<string, Record<string, string>>
  filterTemplates: UniverseTemplate[]
  // fieldKeys 是畫面的欄位 id
  columnTemplates: ColumnPresetTemplate[]
  column(fieldId: string): ScreenerResultTableColumn
  // 這一組現在有沒有這個欄位：舊書籤、分享連結與存檔可能帶著上游拿掉的。欄位不影響篩出誰，不畫就好（不然表頭是欄位 id、整欄「－」）；
  // 條件不能默默少，見 GONE_FIELD_LABEL
  knownField(fieldId: string): boolean
  run(query: UniverseQuery): Promise<UniverseResult>
  rowLink(symbol: string): string
  // 每一格連到這檔哪個面向的頁；null＝整列（rowLink）
  cellLink(symbol: string, fieldId: string): string | null
  sortMode: 'server' | 'client'
  // 整份資料的日期（特別股：最新的收盤日）；ETF 各欄位的時間不同，不給
  dataDate?: Readonly<Ref<string | null>>
  // 欄名尾巴的期別（ETF 的月份）：給了就有「顯示期別」開關，關掉時拿掉這一段
  periodSuffix?: RegExp
}

interface UniverseTab extends WorkspaceTab {
  columns: ScreenerResultTableColumn[]
  // 存在帳號裡；false＝內建的「全部」
  saved: boolean
  // 這一組上次選的欄位組合（業務中台的 lastColumnPresetId）；null＝沒記過
  columnSetId: string | null
}

interface ColumnSet {
  id: string
  name: string
  fields: string[]
  saved: boolean
}

// 篩選與欄位組合兩支 API 共同的那一半（改名、排序、錯誤訊息），renameSaved／reorderSaved 用
interface SavedListApi {
  update(id: string, patch: { name: string }): Promise<{ name: string } | null>
  reorder(ids: string[]): Promise<boolean>
  lastErrorMessage: Ref<string | null>
}

const AUTO_SEARCH_DELAY_MS = 600
const PAGE_SIZE = 20
const BUILT_IN_ID = 'built-in'

export function useUniverseScreener(source: UniverseSource) {
  const currentUser = useCurrentUser()
  const authResolved = useAuthResolved()
  const { open: openLogin } = useLoginDialog()
  const presetsApi = useScreenerPresets(source.universe)
  const columnsApi = useScreenerColumnPresets(source.universe)
  const tabKey = `oingg-screener-${source.universe}-preset`
  const columnSetKey = `oingg-screener-${source.universe}-columns`

  const tabs = ref<UniverseTab[]>([])
  const activeTabId = ref('')
  const activeTab = computed(() => tabs.value.find(tab => tab.id === activeTabId.value) ?? null)
  const columnSets = ref<ColumnSet[]>([])
  const activeColumnSetId = ref('')
  const activeColumnSet = computed(() => columnSets.value.find(set => set.id === activeColumnSetId.value) ?? columnSets.value[0] ?? null)
  const ready = ref(false)
  // 帳號（存檔、欄位組合）與網址來的欄位名換成畫面的 id；上游改過名的先換成新名
  const storedFieldId = (field: string) => snapshotFieldId(source.renamedFields?.[field] ?? field)

  // 上游說不認得的欄位（rejectedFieldOf，2026-12-05；送出的 id）：這一頁當成型錄沒有它
  const rejectedFields = new Set<string>()
  const known = (fieldId: string) => !rejectedFields.has(snapshotField(fieldId)) && source.knownField(fieldId)
  const knownFields = (fieldIds: string[]) => fieldIds.filter(known)

  function labelOf(fieldId: string): string {
    if (!known(fieldId)) return GONE_FIELD_LABEL
    return locateFieldInSchema(source.categories.value, fieldId)?.metric.name ?? source.column(fieldId).label
  }

  function columnsOf(fieldIds: string[]): ScreenerResultTableColumn[] {
    const known = knownFields(fieldIds)
    // 一欄都不剩（全被上游拿掉、空白的一組）：畫基本欄位，同普通股業務中台退回總覽，不是只有代號與名稱。查詢本來就退回這幾欄（source.run）
    return (known.length ? known : knownFields(source.defaultColumns)).map(fieldId => source.column(fieldId))
  }

  function slotsOf(filters: FilterCriterion[]): TabFilterSlot[] {
    return filters.map((filter, index) => {
      const fieldId = storedFieldId(filter.field)
      return {
        id: index,
        fieldId,
        fieldLabel: labelOf(fieldId),
        // 存進帳號的區間也可能是日期字串（業務中台 收），這兩組的畫面目前只產生數字
        min: typeof filter.min === 'number' ? filter.min : null,
        max: typeof filter.max === 'number' ? filter.max : null,
        exclude: filter.exclude ?? false,
        // 類別值換成選項的型別（同普通股的 currentValues）：ETF 的除權息月份選項 2026-11-03 起是整數，存檔、網址裡是 "7"；
        // 不換的話條件標籤寫「7」不寫「7 月」、勾選框不打勾
        values: filter.values?.length
          ? filter.values.map((stored) => {
            const value = source.renamedValues?.[snapshotField(fieldId)]?.[String(stored)] ?? stored
            return findScreenerOption(locateFieldInSchema(source.categories.value, fieldId)?.metric.options, value)?.value ?? value
          })
          : undefined
      }
    })
  }

  // 只送真的條件：沒選欄位、數字型沒有上下限、類別型沒勾任何項目的都不算
  function filtersOf(tab: UniverseTab): FilterCriterion[] {
    return tab.slots.flatMap((slot): FilterCriterion[] => {
      if (slot.fieldId === null) return []
      const field = snapshotField(slot.fieldId)
      if (slot.values?.length) return [{ field, min: null, max: null, exclude: slot.exclude, values: [...slot.values] }]
      if (slot.values !== undefined || (slot.min === null && slot.max === null)) return []
      return [{ field, min: slot.min, max: slot.max, exclude: slot.exclude }]
    })
  }

  function makeTab(id: string, name: string, saved: boolean, filters: FilterCriterion[]): UniverseTab {
    return {
      id,
      name,
      saved,
      slots: slotsOf(filters),
      columns: columnsOf(activeColumnSet.value?.fields ?? source.defaultColumns),
      results: [],
      page: 1,
      totalPages: 0,
      total: 0,
      sortField: null,
      sortOrder: null,
      loading: false,
      loadingMore: false,
      searched: false,
      columnSetId: null
    }
  }

  // 每一組記著上次選的欄位組合（2026-11-04，使用者：「我的篩選至少要保留 用戶 最後選擇了哪一組 欄位組合」；業務中台 9eca7f6 起
  // 三種組合都收 lastColumnPresetId，普通股原本就有）：切到記過的那一組就換成它，沒記過的照目前的、不換（不會把正在看的欄位換掉）。
  // shortcut: 內建的「基本欄位」沒有 id、記不住——選它就清掉這一組的記憶，切回來照目前的；要記住得請業務中台給內建組合一個代號
  const rememberedColumnSet = (tab: UniverseTab | null) => (tab?.saved && tab.columnSetId ? columnSets.value.find(set => set.id === tab.columnSetId) : undefined)
  function rememberColumnSet(tab: UniverseTab, set: ColumnSet) {
    const columnSetId = set.saved ? set.id : null
    if (!tab.saved || !currentUser.value || tab.columnSetId === columnSetId) return
    tab.columnSetId = columnSetId
    void presetsApi.update(tab.id, { lastColumnPresetId: columnSetId })
  }

  function presetToTab(preset: ScreenerPreset): UniverseTab {
    const tab = makeTab(preset.id, preset.name, true, preset.filters ?? [])
    tab.columnSetId = preset.lastColumnPresetId ?? null
    // 上次的排序（業務中台 c9e2208，2026-10-23；使用者：「screener 也要儲存用戶上次的排序」）：那一欄要在這一組的欄位裡——上游只收
    // 代號或 columns 裡的欄位，其他一律 400。不在就照預設順序開
    if (preset.sortField && preset.order) {
      const field = preset.sortField === 'symbol' ? 'symbol' : storedFieldId(preset.sortField)
      if (field === 'symbol' || tab.columns.some(column => column.field === field)) {
        tab.sortField = field
        tab.sortOrder = preset.order
      }
    }
    return tab
  }

  // 排序存回這一組（同普通股）：已存的頁籤、登入時才存；送上游的欄位寫法（snapshotField）
  function saveSort(tab: UniverseTab) {
    if (!tab.saved || !currentUser.value) return
    void presetsApi.update(tab.id, tab.sortField && tab.sortOrder ? { sortField: snapshotField(tab.sortField), order: tab.sortOrder } : { sortField: null, order: null })
  }

  function toColumnSet(preset: ScreenerColumnPreset): ColumnSet {
    return { id: preset.id, name: preset.name, fields: knownFields(preset.columns.map(column => storedFieldId(column.field))), saved: true }
  }

  // ---- 查詢 ----
  // 每個頁籤自己的序號：條件連續改的時候，晚回來的舊查詢不能蓋掉新的
  const requestSeq = new Map<string, number>()
  const searchFailure = shallowRef<{ tabId: string; error: unknown } | null>(null)
  watchLoadFailure(`${source.universe}-screener`, () => searchFailure.value?.error ?? null, async () => {
    const tab = tabs.value.find(item => item.id === searchFailure.value?.tabId)
    if (tab) await search(tab)
    else searchFailure.value = null
  })

  async function search(tab: UniverseTab, append = false) {
    if (goneSlot(tab.slots) || blankSlots(tab.slots).length) return
    const seq = (requestSeq.get(tab.id) ?? 0) + 1
    requestSeq.set(tab.id, seq)
    const page = append ? tab.page + 1 : 1
    if (append) tab.loadingMore = true
    else tab.loading = true
    tab.searched = true
    try {
      const result = await source.run({
        filters: filtersOf(tab),
        columns: knownFields(tab.columns.map(column => column.field)).map(snapshotField),
        sort: tab.sortField && tab.sortOrder && known(tab.sortField) ? { field: snapshotField(tab.sortField), order: tab.sortOrder } : null,
        page,
        pageSize: PAGE_SIZE
      })
      if (requestSeq.get(tab.id) !== seq) return
      tab.results = append ? [...tab.results, ...result.rows] : result.rows
      tab.page = page
      tab.total = result.total
      tab.totalPages = result.totalPages
      if (searchFailure.value?.tabId === tab.id) searchFailure.value = null
    } catch (error) {
      if (requestSeq.get(tab.id) !== seq) return
      if (append) {
        showErrorMessage('載入更多失敗，請稍後再試')
        return
      }
      tab.results = []
      tab.total = 0
      tab.totalPages = 0
      // 不算查過：檔數不寫 0 檔、也不說「沒有符合」，失敗由下面的提示說（同普通股的 clearRunResult）
      tab.searched = false
      // 上游以「不認得這個欄位」擋下（同普通股的 rejectField）：用到它的條件寫「已下架的條件」，結果區說明；不是條件就是自己帶的欄位
      // 或排序，拿掉再查（新的那次接手 loading）。同一欄只認一次
      const rejected = rejectedFieldOf(error)
      if (rejected && !rejectedFields.has(rejected)) {
        rejectedFields.add(rejected)
        const gone = tab.slots.filter(slot => slot.fieldId !== null && snapshotField(slot.fieldId) === rejected)
        for (const slot of gone) slot.fieldLabel = GONE_FIELD_LABEL
        if (!gone.length) {
          tab.columns = tab.columns.filter(column => known(column.field))
          void search(tab)
        }
        return
      }
      // 4xx 重試也不會好，請用戶調整；其他交給全站讀取失敗彈窗
      if (classifyApiError(error).kind === 'client') showErrorMessage(SEARCH_REJECTED_TEXT)
      else searchFailure.value = { tabId: tab.id, error }
    } finally {
      if (requestSeq.get(tab.id) === seq) {
        tab.loading = false
        tab.loadingMore = false
      }
    }
  }

  // 改條件就查；已存的那一組同時存回帳號。電腦版的面板開著時是邊打邊套用，等打完 0.6 秒（每個頁籤自己一個計時器，改完馬上切走也不會被
  // 下一組的改動吃掉）；其他都是一次改好（膠囊的 ×、手機清單的「儲存」），馬上查（2026-11-09，使用者：「電腦版刪除條件時 似乎不會馬上更新」）。
  // 同一組的存檔一個接一個：連按兩個 × 時，先送的那一份不能晚寫進去
  const pendingEdits = new Map<string, ReturnType<typeof debounce<[]>>>()
  const filterSaves = new Map<string, Promise<void>>()

  async function applyEdit(tab: UniverseTab) {
    const filters = filtersOf(tab)
    const saving = tab.saved && currentUser.value
      ? (filterSaves.get(tab.id) ?? Promise.resolve()).then(() => presetsApi.update(tab.id, { filters })).then((updated) => {
          if (!updated) showErrorMessage(presetsApi.lastErrorMessage.value ?? '條件沒有存進帳號，請稍後再試')
        })
      : null
    if (saving) filterSaves.set(tab.id, saving)
    await Promise.all([saving, search(tab)])
  }

  function scheduleEdit(tabId: string) {
    let trigger = pendingEdits.get(tabId)
    if (!trigger) {
      trigger = debounce(() => {
        const tab = tabs.value.find(item => item.id === tabId)
        if (tab) applyEdit(tab)
      }, AUTO_SEARCH_DELAY_MS)
      pendingEdits.set(tabId, trigger)
    }
    trigger()
  }

  // 同一個頁籤的條件變了才算「改」；換頁籤不算（換頁籤由 selectTab 自己決定要不要查）
  watch(
    () => (activeTab.value ? { id: activeTab.value.id, filters: JSON.stringify(filtersOf(activeTab.value)) } : null),
    (next, previous) => {
      if (!ready.value || !next || !previous || next.id !== previous.id || next.filters === previous.filters) return
      if (editor.panelOpen.value) return scheduleEdit(next.id)
      pendingEdits.get(next.id)?.cancel()
      const tab = tabs.value.find(item => item.id === next.id)
      if (tab) applyEdit(tab)
    }
  )

  // ---- 我的篩選 ----
  function selectTab(id: string) {
    const tab = tabs.value.find(item => item.id === id)
    if (!tab) return
    activeTabId.value = id
    rememberChoice(tabKey, id)
    const set = rememberedColumnSet(tab)
    if (set && set.id !== activeColumnSetId.value) {
      activeColumnSetId.value = set.id
      rememberChoice(columnSetKey, set.id)
      applyColumns(set.fields)
      search(tab)
      return
    }
    if (!tab.searched) search(tab)
  }

  function registerTab(tab: UniverseTab): UniverseTab {
    tabs.value.push(tab)
    // 之後一律改 tabs 裡那一份（被 Vue 包過的），改原本的物件畫面不會更新（同 useScreenerTabCrud 的 registerTab）
    return tabs.value[tabs.value.length - 1]!
  }

  async function createPreset(filters: FilterCriterion[], name: string): Promise<UniverseTab | null> {
    const created = await presetsApi.create(filters)
    if (!created) {
      if (presetsApi.lastErrorCode.value === 'quota_exceeded') showQuotaReached('screenerPresets')
      else showErrorMessage(presetsApi.lastErrorMessage.value ?? '新增篩選失敗，請稍後再試')
      return null
    }
    // POST 不收名稱（業務中台 自己給一個預設名），建好再改名；改名失敗（例如同名）就留預設名並說明
    const renamed = await presetsApi.update(created.id, { name })
    if (!renamed) showErrorMessage(presetsApi.lastErrorMessage.value ?? `已新增，但名稱沒有改成「${name}」`)
    return registerTab(presetToTab(renamed ?? created))
  }

  // 新的這一組接手目前的結果，不必再查一次
  function adoptResults(target: UniverseTab, from: UniverseTab) {
    target.results = from.results
    target.page = from.page
    target.total = from.total
    target.totalPages = from.totalPages
    target.sortField = from.sortField
    target.sortOrder = from.sortOrder
    target.searched = from.searched
    if (target.sortField) saveSort(target)
  }

  function requireLogin(): boolean {
    if (currentUser.value) return true
    openLogin()
    return false
  }

  async function saveActiveTab() {
    const tab = activeTab.value
    if (!tab || tab.saved || !requireLogin()) return
    const name = await promptPresetName('存成我的篩選', `我的篩選 ${tabs.value.filter(item => item.saved).length + 1}`)
    if (!name) return
    const created = await createPreset(filtersOf(tab), name)
    if (!created) return
    adoptResults(created, tab)
    // 內建的回到沒有條件、列出全部，下次切回去再查
    tab.slots = []
    tab.searched = false
    selectTab(created.id)
  }

  const newTabDialogVisible = ref(false)

  function openNewTabDialog() {
    if (requireLogin()) newTabDialogVisible.value = true
  }

  async function addTab() {
    const created = await createPreset([], `未命名 ${tabs.value.length}`)
    if (created) selectTab(created.id)
  }

  async function addTemplateTab(id: string) {
    const template = source.filterTemplates.find(item => item.id === id)
    if (!template) return
    const created = await createPreset(template.filters, template.name)
    if (created) selectTab(created.id)
  }

  // 「新增篩選」的「複製目前這組」與管理彈窗的「複製」（名稱是在彈窗裡定的）。副本會變成目前這一組
  async function copyTab(tab: UniverseTab, name = `${tab.name} 的副本`.slice(0, 20)): Promise<string | null> {
    const created = await createPreset(filtersOf(tab), name)
    if (!created) return null
    adoptResults(created, tab)
    // 副本記著跟原本那一組一樣的欄位組合（業務中台建立時不帶它）
    const set = rememberedColumnSet(tab)
    if (set) rememberColumnSet(created, set)
    selectTab(created.id)
    return created.id
  }

  function copyActiveTab() {
    if (activeTab.value) copyTab(activeTab.value)
  }

  function copyPreset(id: string, name: string): Promise<string | null> {
    const tab = tabs.value.find(item => item.id === id)
    return tab ? copyTab(tab, name) : Promise.resolve(null)
  }

  // 改名與排序：篩選（tabs／presetsApi）與欄位組合（columnSets／columnsApi）同一套——先改畫面，上游失敗再改回來
  async function renameSaved<T extends { id: string; name: string; saved: boolean }>(list: Ref<T[]>, api: SavedListApi, id: string, name: string) {
    const item = list.value.find(entry => entry.id === id)
    if (!item?.saved) return
    const previous = item.name
    item.name = name
    const updated = await api.update(id, { name })
    if (updated) item.name = updated.name
    else {
      item.name = previous
      showErrorMessage(api.lastErrorMessage.value ?? '改名失敗，請稍後再試')
    }
  }

  // 內建的永遠在最前面；業務中台 要這個 universe 全部已存的 id、照新順序
  async function reorderSaved<T extends { id: string; saved: boolean }>(list: Ref<T[]>, api: SavedListApi, ids: string[]) {
    const previous = list.value
    const byId = new Map(previous.map(item => [item.id, item]))
    const saved = ids.filter(id => byId.get(id)?.saved)
    list.value = [...previous.filter(item => !item.saved), ...saved.map(id => byId.get(id)!)]
    if (!saved.length) return
    if (!await api.reorder(saved)) {
      list.value = previous
      showErrorMessage(api.lastErrorMessage.value ?? '排序失敗，請稍後再試')
    }
  }

  // 選單已經先切到旁邊那一組、10 秒復原時間也過了才會到這裡（ScreenerPresetSelect）
  async function removePreset(id: string) {
    const ok = await presetsApi.remove(id)
    if (!ok) {
      showErrorMessage(presetsApi.lastErrorMessage.value ?? '刪除失敗，請稍後再試')
      return
    }
    pendingEdits.get(id)?.cancel()
    pendingEdits.delete(id)
    tabs.value = tabs.value.filter(tab => tab.id !== id)
    if (activeTabId.value === id) selectTab(BUILT_IN_ID)
  }


  // ---- 顯示欄位 ----
  function builtInColumnSet(): ColumnSet {
    return { id: BUILT_IN_ID, name: '基本欄位', fields: [...source.defaultColumns], saved: false }
  }

  // 欄位換了：每個頁籤的欄位跟著換；目前這一組要不要重查由呼叫端決定，其他組下次切過去再查（ETF 只回要的欄位）。
  // 排序的那一欄不在了（換了欄位組合、移除了那一欄）就清掉排序：ETF 的上游只接受 symbol 或 columns 裡的欄位當 sortField，其他一律 400
  // （2026-10-16「sortField "expenseRatio" 要嘛是 "symbol"，要嘛要先出現在 columns 裡才能排序」）。回傳目前這一組的排序有沒有被清掉
  // 只清目前這一組（2026-11-04）：原本每一組都清、還存回帳號，換一次欄位組合就把其他組存好的排序一起清掉。其他組的排序照留：
  // ETF 送出時會把排序欄位補進 columns（run），特別股在瀏覽器裡排，排序的那一欄不在畫面上也查得到
  function applyColumns(fieldIds: string[]): boolean {
    let activeSortCleared = false
    for (const tab of tabs.value) {
      tab.columns = columnsOf(fieldIds)
      if (tab.id === activeTabId.value && tab.sortField && tab.sortField !== 'symbol' && !tab.columns.some(column => column.field === tab.sortField)) {
        tab.sortField = null
        tab.sortOrder = null
        saveSort(tab)
        activeSortCleared = true
      }
      if (tab.id !== activeTabId.value) tab.searched = false
    }
    return activeSortCleared
  }

  // refetch：多了欄位（欄位設定彈窗一次存好幾欄）也要重查，ETF 只回要的欄位
  function setActiveColumns(fieldIds: string[], refetch = false) {
    const set = activeColumnSet.value
    if (!set) return
    set.fields = fieldIds
    // 排序被清掉就從第一頁重查：不然畫面上這一頁還是照舊的順序，往下捲接的下一頁卻是預設順序
    const sortCleared = applyColumns(fieldIds)
    if ((sortCleared || refetch) && activeTab.value) search(activeTab.value)
    if (set.saved && currentUser.value) {
      columnsApi.update(set.id, { fields: fieldIds.map(snapshotField) }).then((updated) => {
        if (!updated) showErrorMessage(columnsApi.lastErrorMessage.value ?? '欄位沒有存進帳號，請稍後再試')
      })
    }
  }

  function selectColumnSet(id: string) {
    const set = columnSets.value.find(item => item.id === id)
    if (!set) return
    activeColumnSetId.value = id
    rememberChoice(columnSetKey, id)
    applyColumns(set.fields)
    if (activeTab.value) {
      rememberColumnSet(activeTab.value, set)
      search(activeTab.value)
    }
  }

  async function createColumnSet(name: string, fieldIds: string[]): Promise<ColumnSet | null> {
    const created = await columnsApi.create(name, fieldIds.map(snapshotField))
    if (!created) {
      if (columnsApi.lastErrorCode.value === 'quota_exceeded') showQuotaReached('columnPresets')
      else showErrorMessage(columnsApi.lastErrorMessage.value ?? '新增欄位組合失敗，請稍後再試')
      return null
    }
    columnSets.value.push(toColumnSet(created))
    return columnSets.value[columnSets.value.length - 1]!
  }

  async function saveColumnSet() {
    const set = activeColumnSet.value
    if (!set || set.saved || !requireLogin()) return
    const name = await promptPresetName('存成我的欄位組合', `欄位組合 ${columnSets.value.filter(item => item.saved).length + 1}`)
    if (!name) return
    const created = await createColumnSet(name, set.fields)
    if (!created) return
    set.fields = [...source.defaultColumns]
    activeColumnSetId.value = created.id
    rememberChoice(columnSetKey, created.id)
  }

  const newColumnPresetDialogVisible = ref(false)

  function openNewColumnPresetDialog() {
    if (requireLogin()) newColumnPresetDialogVisible.value = true
  }

  async function confirmCustomColumnPreset() {
    const created = await createColumnSet(`欄位組合 ${columnSets.value.length}`, [])
    if (created) selectColumnSet(created.id)
  }

  async function applyColumnPresetTemplate(key: string) {
    const template = source.columnTemplates.find(item => item.key === key)
    if (!template) return
    const created = await createColumnSet(template.name, template.fieldKeys)
    if (created) selectColumnSet(created.id)
  }


  // 「顯示欄位」管理彈窗的「複製」：同樣的欄位、彈窗裡定的名稱；副本會變成目前這一組
  async function copyColumnSet(id: string, name: string): Promise<string | null> {
    const set = columnSets.value.find(item => item.id === id)
    const created = set ? await createColumnSet(name, set.fields) : null
    if (created) selectColumnSet(created.id)
    return created?.id ?? null
  }

  async function removeColumnSet(id: string) {
    const ok = await columnsApi.remove(id)
    if (!ok) {
      showErrorMessage(columnsApi.lastErrorMessage.value ?? '刪除失敗，請稍後再試')
      return
    }
    columnSets.value = columnSets.value.filter(set => set.id !== id)
    // 業務中台把記著它的那幾組改成 null，這裡跟著改
    for (const tab of tabs.value) if (tab.columnSetId === id) tab.columnSetId = null
    if (activeColumnSetId.value === id) selectColumnSet(BUILT_IN_ID)
  }


  // ---- 條件與欄位的編輯（三組共用同一套流程）----
  const editor = useScreenerConditionEditor<UniverseTab>()
  // 面板關掉就是改好了：還在等的那一次馬上查、存（同 useScreenerTabs，2026-11-10，使用者：「設定範圍 輸入數值後按下enter 要 視同儲存」）
  watch(editor.panelOpen, (open) => {
    if (!open) for (const trigger of pendingEdits.values()) trigger.flush()
  }, { flush: 'post' })

  function handleReorderColumns(_tab: UniverseTab, fields: string[]) {
    setActiveColumns(fields)
  }

  // 欄位設定彈窗按「儲存」：整份換掉、存一次
  function applyColumnChoices(_tab: UniverseTab, choices: ResultColumnChoice[]) {
    const fields = choices.map(choice => choice.field)
    const before = activeColumnSet.value?.fields ?? []
    setActiveColumns(fields, fields.some(field => !before.includes(field)))
  }

  function loadMoreResults(tab: UniverseTab) {
    if (tab.loading || tab.loadingMore || tab.page >= tab.totalPages) return
    search(tab, true)
  }

  function changeSort(tab: UniverseTab, field: string | null, order: 'asc' | 'desc' | null) {
    if (field === tab.sortField && order === tab.sortOrder) return
    tab.sortField = field
    tab.sortOrder = order
    saveSort(tab)
    // 在瀏覽器裡排的（特別股全部一次讀進來）不用重查
    if (source.sortMode === 'server') search(tab)
  }

  // ---- 畫面的兩個選單 ----
  const hasConditions = (tab: UniverseTab) => tab.slots.some(slot => slot.fieldId !== null)
  const presetItems = computed<PresetSelectItem[]>(() => tabs.value.map(tab => ({
    id: tab.id,
    name: tab.name,
    editable: tab.saved,
    unsaved: !tab.saved && hasConditions(tab)
  })))
  const columnSetItems = computed<PresetSelectItem[]>(() => columnSets.value.map(set => ({
    id: set.id,
    name: set.name,
    editable: set.saved,
    unsaved: !set.saved && set.fields.join('|') !== source.defaultColumns.join('|')
  })))

  // 網址帶篩選（2026-10-22，使用者要書籤與分享，選了條件＋欄位＋排序）：第一次載入時讀一次 ?f=…&c=…&sort=…（app/utils/screener-url.ts，
  // 欄位名不帶 .snapshot）。條件跟已存的哪一組一樣就選那一組，不然套進內建的那一組；網址帶的欄位換掉內建的「基本欄位」。之後網址跟著畫面走
  let pendingUrlState = decodeScreenerQuery(useRoute().query)

  // ---- 載入：登入狀態確定、型錄到了才開始。登入或登出後重讀，但內建那兩組的修改留著（訪客按「存成…」登入之後還在）----
  let bootSeq = 0
  watch(
    [authResolved, currentUser, source.ready],
    async ([resolved, user, sourceReady]) => {
      if (!resolved || !sourceReady) return
      const seq = ++bootSeq
      const [presets, columnPresets] = user ? await Promise.all([presetsApi.list(), columnsApi.list()]) : [[], []]
      if (seq !== bootSeq) return

      const builtInColumns = columnSets.value.find(set => !set.saved) ?? builtInColumnSet()
      columnSets.value = [builtInColumns, ...columnPresets.map(toColumnSet)]
      const rememberedColumns = rememberedChoice(columnSetKey)
      activeColumnSetId.value = columnSets.value.find(set => set.id === rememberedColumns)?.id
        ?? columnPresets.find(preset => preset.isDefault)?.id
        ?? BUILT_IN_ID

      // 網址的欄位先套上（下面建的每一組都用目前的欄位組合）；跟目前選的那一組一樣就不動。上游拿掉的不收：全都拿掉了就當網址沒帶欄位
      const urlState = pendingUrlState
      pendingUrlState = null
      const urlColumns = knownFields(urlState?.columns.map(storedFieldId) ?? [])
      if (urlColumns.length && urlColumns.join('|') !== activeColumnSet.value?.fields.join('|')) {
        columnSets.value[0]!.fields = urlColumns
        activeColumnSetId.value = BUILT_IN_ID
      }

      const builtInTab = tabs.value.find(tab => !tab.saved) ?? makeTab(BUILT_IN_ID, source.allName, false, [])
      builtInTab.columns = columnsOf(activeColumnSet.value?.fields ?? source.defaultColumns)
      builtInTab.searched = false
      const savedTabs = presets.map(presetToTab)
      let urlTab: UniverseTab | undefined
      if (urlState) {
        // 網址只有欄位：剛才在一組沒有條件的已存篩選上就還是那一組，不跳回內建的「全部」
        urlTab = urlState.filters.length
          ? savedTabs.find(tab => sameFilters(urlFiltersOf(tab.slots, snapshotField), urlState.filters))
          : savedTabs.find(tab => tab.id === rememberedChoice(tabKey) && !tab.slots.length)
        if (!urlTab) {
          builtInTab.slots = slotsOf(filtersFromUrl(urlState.filters, source.categories.value, storedFieldId).map(filter => ({ ...filter, field: snapshotField(filter.field) })))
          urlTab = builtInTab
        }
        // 排序只收代號或畫面上有的欄位：ETF 的上游對其他欄位回 400
        const sortField = urlState.sort && (urlState.sort.field === 'symbol' ? 'symbol' : storedFieldId(urlState.sort.field))
        if (sortField && (sortField === 'symbol' || urlTab.columns.some(column => column.field === sortField))) {
          urlTab.sortField = sortField
          urlTab.sortOrder = urlState.sort!.order
        }
      }
      tabs.value = [builtInTab, ...savedTabs]
      const rememberedTab = rememberedChoice(tabKey)
      activeTabId.value = urlTab?.id ?? tabs.value.find(tab => tab.id === rememberedTab)?.id ?? BUILT_IN_ID
      // 打開時那一組記著欄位組合就用它（網址帶了欄位照網址）
      const remembered = urlColumns.length ? undefined : rememberedColumnSet(activeTab.value)
      if (remembered && remembered.id !== activeColumnSetId.value) {
        activeColumnSetId.value = remembered.id
        applyColumns(remembered.fields)
      }
      ready.value = true
      if (activeTab.value) search(activeTab.value)
    },
    { immediate: true }
  )

  // 之後網址跟著目前這一組走；欄位是預設的「基本欄位」就不寫進網址（一般打開不帶一長串參數）
  useScreenerUrlSync(() => {
    const tab = activeTab.value
    if (!ready.value || !tab || blankSlots(tab.slots).length) return null
    const columns = (activeColumnSet.value?.fields ?? []).map(snapshotField)
    return {
      filters: urlFiltersOf(tab.slots, snapshotField),
      columns: columns.join('|') === source.defaultColumns.map(snapshotField).join('|') ? [] : columns,
      sort: tab.sortField && tab.sortOrder ? { field: snapshotField(tab.sortField), order: tab.sortOrder } : null
    }
  })

  return {
    ready,
    categories: source.categories,
    activeTab,
    sortMode: source.sortMode,
    rowLink: source.rowLink,
    cellLink: source.cellLink,
    periodToggle: source.periodSuffix ? { suffix: source.periodSuffix, cellDates: false } : null,
    dataDate: source.dataDate ?? ref(null),
    presetItems,
    activeTabId,
    selectTab,
    openNewTabDialog,
    renamePreset: (id: string, name: string) => renameSaved(tabs, presetsApi, id, name),
    removePreset,
    reorderTabs: (ids: string[]) => reorderSaved(tabs, presetsApi, ids),
    copyPreset,
    saveActiveTab,
    columnSetItems,
    activeColumnSetId,
    selectColumnSet,
    openNewColumnPresetDialog,
    renameColumnSet: (id: string, name: string) => renameSaved(columnSets, columnsApi, id, name),
    removeColumnSet,
    reorderColumnSets: (ids: string[]) => reorderSaved(columnSets, columnsApi, ids),
    copyColumnSet,
    saveColumnSet,
    ...editor,
    loadMoreResults,
    changeSort,
    handleReorderColumns,
    applyColumnChoices,
    newTabDialogVisible,
    templates: source.filterTemplates,
    templatesLoading: false,
    addTab,
    addTemplateTab,
    copyActiveTab,
    newColumnPresetDialogVisible,
    columnPresetTemplates: source.columnTemplates,
    columnPresetTemplatesLoading: false,
    confirmCustomColumnPreset,
    applyColumnPresetTemplate
  }
}
