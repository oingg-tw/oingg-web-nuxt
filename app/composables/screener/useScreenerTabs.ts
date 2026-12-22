import type { FilterCriterion } from '~/composables/screener/useFilterSearch'
import type { ScreenerPreset, StatelessScreenerRunResult } from '~/composables/screener/useScreenerPresets'
import type { TabFilterSlot, ScreenerTab } from '~/composables/screener/screener-tab-model'
import type { PresetSelectItem } from '~/components/screener/ScreenerPresetSelect.vue'
import type { HubSector } from '#shared/types/hub'
const AUTO_SEARCH_DELAY_MS = 600
// 不屬於哪一組欄位組合的欄位在選單上的代表：總覽，或自己帶的（見 ownColumnsItem）
const OWN_COLUMNS_ID = 'own-columns'
// 上次用的那一組（每組篩選各記一份，跟特別股、ETF 同一個規則）：個人便利，存在瀏覽器
const REMEMBERED_TAB_KEY = 'oingg-screener-common-preset'

// Owns every screener tab's state — filter conditions, result rows, and which
// column-preset each tab is currently viewed through — plus the shared add-condition/
// add-column picker dialog. 2026-10-15 起回傳的就是 ScreenerWorkspace 的形狀（ScreenerPageShell 直接畫，
// 跟特別股、ETF 的 useUniverseScreener 同一份畫面），外加普通股自己的訪客與深層連結入口。
// `sectors`：證交所類股的型錄（頁面已經為了 SEO 區塊讀了 /api/hub/sectors），變成挑選面板裡的「類股」分類。
export function useScreenerTabs(sectors: Readonly<Ref<HubSector[]>>) {
  const { data: schema } = useFilterSchema()
  const currentUser = useCurrentUser()
  const authResolved = useAuthResolved()
  // 「已經持有」的帳戶（條件選項）
  const { portfolios: heldPortfolios } = useHeldSymbols()
  const { update, run, runStateless, list, lastError } = useScreenerPresets()
  // 搜尋讀不到（2026-10-11）：交給全站讀取失敗彈窗，重試＝同一個分頁、同一頁再搜一次。4xx（例如條件不合法）是可以
  // 行動的回饋，照舊用提示顯示上游給的理由；「載入更多」失敗也照舊用提示（已載入的列留著）。
  const searchFailure = shallowRef<{ tab: ScreenerTab; page?: number; error: unknown } | null>(null)
  let searchCount = 0
  watchLoadFailure('screener-search', () => searchFailure.value?.error ?? null, async () => {
    const failed = searchFailure.value
    if (!failed) return
    // 分頁被刪、或條件被清空：沒有要重搜的，這筆失敗就結束（原本會一直留著、彈窗清不掉）
    const tab = useState<ScreenerTab[]>('screener-tabs').value.find(entry => entry.id === failed.tab.id)
    if (!tab?.slots.some(slot => slot.fieldId !== null)) {
      searchFailure.value = null
      return
    }
    await handleSearch(tab, failed.page)
  })
  // 回傳 true＝交給彈窗了，呼叫端不必再出提示
  function reportSearchFailure(tab: ScreenerTab, page: number | undefined, error: unknown): boolean {
    if (!error || classifyApiError(error).kind === 'client') return false
    searchFailure.value = { tab, page, error }
    return true
  }
  const { list: listColumnPresets, create: createColumnPreset, update: updateColumnPreset } = useScreenerColumnPresets()
  // 上游說不認得的欄位（rejectedFieldOf，2026-12-05）：這一頁當成型錄沒有它，條件寫「已下架的條件」、自己帶的欄位與排序不送
  // 網站停讀的（RETIRED_METRICS）一開始就算在內
  const rejectedFields = new Set<string>(RETIRED_METRICS.map(key => `${key}.EOD`))

  // Real bug fixed 2026-09-11 (reported live: 欄位表頭顯示異常, right after 業務中台 finally
  // seeded real GET /screener/column-preset-templates rows) — result column headers used to
  // build from `fieldName` alone, discarding `metricName`, and showed literally "TTM"/"Q"
  // instead of the metric's real name. Fixed by columnLabelFrom, now shared with
  // useGuestScreener.ts — see its own comment in useFilterSchema.ts.
  //
  // Real bug fixed 2026-09-11 (reported live: 套用「財務韌性」screener template 之後，每個
  // condition pill 的欄位名稱都顯示成「TTM」而不是真正的指標名稱) — this used to return
  // `field.name`, but per useFilterSchema.ts's own documented 2026-09-09 finding, field.name is
  // ALWAYS just the field's own period code repeated (period "TTM" → name "TTM" too), never a
  // distinct display name; ScreenerIndicatorPickerBody.vue was already fixed to use the metric's
  // own name instead, this call site just hadn't been touched since (only exercised once a
  // preset/template supplies a fieldId that didn't go through the picker's own handleSelect,
  // which already threads the real label through separately — see its own fieldLabel param).
  function labelForField(fieldId: string): string {
    // 類股、已經持有不在型錄裡（前端加的條件），從網址或存檔還原時名稱照膠囊原本的寫法
    if (fieldId === SECTOR_FIELD_ID) return '類股'
    if (isHeldField(fieldId)) return '已經持有'
    if (rejectedFields.has(fieldId)) return GONE_FIELD_LABEL
    if (!schema.value) return fieldId
    for (const category of schema.value.categories) {
      for (const metric of category.metrics) {
        for (const field of metric.fields) {
          if (`${metric.key}.${field.key}` === fieldId) return metricDisplayName(metric)
        }
      }
    }
    return GONE_FIELD_LABEL
  }

  // 類別值換成目前選項的值（2026-10-23）：最新財報季別的選項改成相對值（latest-1），存檔裡是當時的實際季別（"2026Q2"），送舊值業務中台
  // 回 400。findScreenerOption 兩個都認；對不到選項的照原值
  function currentValues(fieldId: string, values: readonly (string | number)[]): (string | number)[] {
    const options = schema.value ? locateFieldInSchema(schema.value.categories, fieldId)?.metric.options : undefined
    return values.map(value => findScreenerOption(options, value)?.value ?? value)
  }
  // 這一條存檔讀回來之後會被換掉（舊指標或舊的類別值）：換過的組合第一次查詢前要照新的存回去
  const outdated = (filter: FilterCriterion) => replacedField(filter.field) !== filter.field
    || currentValues(replacedField(filter.field), filter.values ?? []).some((value, index) => value !== filter.values![index])

  // 存過的組合、網址打開的、範本的條件都從這裡進來：被藏起來的舊指標換成留下來的那一支（replaced-metrics.ts），類別值換成目前的選項值
  function buildSlots(filters: FilterCriterion[]): TabFilterSlot[] {
    return filters.map((filter, index) => ({
      id: index,
      fieldId: replacedField(filter.field),
      fieldLabel: labelForField(replacedField(filter.field)),
      min: filter.min,
      max: filter.max,
      exclude: filter.exclude,
      // 類別型條件（河道位置，2026-10-21）：存進帳號的組合讀回來帶 values（數字型是 null）
      values: filter.values?.length ? currentValues(replacedField(filter.field), filter.values) : undefined
    }))
  }

  // Empty placeholder slots (fieldId still null, waiting on the condition panel's picker)
  // never reach the API — they're not a real criterion yet.
  // 類股、已經持有不是指標條件，另外轉成 body 最上層的範圍（scopeFor）
  // 類別型（河道位置，2026-10-21）同特別股／ETF 的 useUniverseScreener.filtersOf：勾了項目才送 values、min／max 一律 null；還沒勾任何
  // 項目的不送（業務中台 對沒有 values 的類別型條件回 400）
  function filtersOfTab(tab: ScreenerTab): FilterCriterion[] {
    return tab.slots.flatMap((slot): FilterCriterion[] => {
      if (slot.fieldId === null || slot.fieldId === SECTOR_FIELD_ID || isHeldField(slot.fieldId)) return []
      if (slot.values?.length) return [{ field: slot.fieldId, min: null, max: null, exclude: slot.exclude, values: [...slot.values] }]
      if (slot.values !== undefined) return []
      return [{ field: slot.fieldId, min: slot.min, max: slot.max, exclude: slot.exclude }]
    })
  }

  // 伺服器上每一組目前存的條件（2026-10-16）：handleSearch 每次重查前都 PATCH 條件，而登入後第一次載入時那正是剛讀回來、一模一樣的東西，
  // 白白多一趟往返才開始搜。presetToTab（伺服器的版本，buildSlots 一對一不丟條件）與 PATCH 成功時記下，一樣就不送。用 handleSearch
  // 自己的轉法算，兩邊形狀才一致；composable 重掛時清空，最多多送一次（跟以前一樣）
  const persistedFilterKeys = new Map<string, string>()
  // 同一組的 PATCH 一個接一個：膠囊的 × 馬上查，連按兩個時兩次查詢同時在跑，先送的那一份不能晚寫進去，重新整理才不會回到舊條件
  const filterSaves = new Map<string, Promise<void>>()
  const filterKeyOf =(tab: ScreenerTab) => JSON.stringify({ filters: filtersOfTab(tab), ...scopeFor(tab) })
  const sortKeyOf = (tab: ScreenerTab) => JSON.stringify([tab.sortField, tab.sortOrder])

  function presetToTab(preset: ScreenerPreset): ScreenerTab {
    const slots = buildSlots(preset.filters ?? [])
    // Exclusion wins when both somehow arrive: the backend enforces that only one is non-empty,
    // so a preset carrying both is already outside the contract and a silent merge would hide it.
    if (preset.excludeSectorCodes?.length) slots.push(sectorSlot(slots.length, preset.excludeSectorCodes, true))
    else if (preset.sectorCodes?.length) slots.push(sectorSlot(slots.length, preset.sectorCodes, false))
    if (preset.excludeHeldPortfolioIds?.length) slots.push(heldSlot(slots.length, preset.excludeHeldPortfolioIds, true))
    else if (preset.heldPortfolioIds?.length) slots.push(heldSlot(slots.length, preset.heldPortfolioIds, false))
    // 上次的排序（業務中台 c9e2208）：被藏起來的舊指標換成留下來的那一支。那一欄已不在這組欄位裡的話，search 不帶排序重跑
    const savedSort = preset.sortField && preset.order && !rejectedFields.has(preset.sortField) ? { field: replacedField(preset.sortField), order: preset.order } : null
    const tab: ScreenerTab = {
      id: preset.id,
      name: preset.name,
      slots,
      // The preset itself carries its last-viewed column-preset id (confirmed via a real
      // run response), so this survives a reload even before the tab is searched again —
      // only the actual column tags stay empty until then, since GET /screener/presets
      // doesn't also echo back that column-preset's own field list. Falls through to
      // resolveDefaultColumnPresetId (not straight to null) so a brand-new tab, or one this
      // account has never viewed before, opens on the user's own isDefault column-preset
      // when they have one, instead of landing on nothing.
      columns: [],
      columnPresetId: preset.lastColumnPresetId ?? resolveDefaultColumnPresetId(),
      columnViewCache: {},
      results: [],
      resultColumns: [],
      page: 1,
      pageSize: SCREENER_TAB_PAGE_SIZE,
      totalPages: 1,
      total: 0,
      sortField: savedSort?.field ?? null,
      sortOrder: savedSort?.order ?? null,
      loading: false,
      loadingMore: false,
      searched: false,
      renaming: false,
      renameDraft: preset.name
    }
    // 條件裡有換過的舊指標或舊的類別值（buildSlots）就不記成伺服器的版本：第一次查詢前照新的 PATCH 回去，伺服器也照新的跑
    if (!(preset.filters ?? []).some(outdated)) persistedFilterKeys.set(tab.id, filterKeyOf(tab))
    return tab
  }

  // useState, not plain ref — this data needs to survive a client-side navigation away from
  // /screener and back (a plain ref resets to its initial value on every remount, since
  // useScreenerTabs() itself reruns from scratch each time the screener page mounts). Without
  // this, every return to the page re-triggered a full backend refetch and, worse, silently
  // lost every auto-search watcher registered on the previous mount (they're tied to that
  // mount's own effect scope, which Vue disposes on unmount) — auto-search would just stop
  // working after the first navigation away and back. See tabsBootstrapped below and
  // hasLoadedTabs' own comment for the matching pieces of this fix.
  const tabs = useState<ScreenerTab[]>('screener-tabs', () => [])
  const activeTabId = useState('screener-active-tab-id', () => '')
  const activeTab = computed<ScreenerTab | null>(
    () => tabs.value.find(tab => String(tab.id) === activeTabId.value) ?? null
  )

  // 欄位組合（切換／新增／改名／排序／刪除，以及結果表格上直接加減欄位）搬到
  // useScreenerTabColumnPresets，2026-10-02。放在這裡（而不是原本那段的位置）是因為核心的
  // presetToTab 與 syncColumnPreset 都要用到它回傳的東西；傳進去的兩個回呼都是 function 宣告，
  // 會被提升，所以在它們的宣告之前引用是安全的。
  const tabColumnPresets = useScreenerTabColumnPresets({
    tabs,
    cacheColumnView: tab => cacheCurrentColumnView(tab),
    applyRunResult: (tab, result, requestedFields) => applyRunResult(tab, result, requestedFields),
    syncColumnPreset: tab => syncColumnPreset(tab),
    runSearch: (tab, page) => handleSearch(tab, page),
    startSearch: tab => startSearch(tab)
  })
  const {
    columnPresetOptions,
    columnFieldsOf,
    columnPresetWithFields,
    resolveDefaultColumnPresetId,
    moveTabToColumnPreset,
    ensureOverviewColumnPreset,
    switchColumnPreset,
    newColumnPresetDialogVisible,
    openNewColumnPresetDialog,
    confirmCustomColumnPreset,
    saveOwnColumns,
    columnPresetTemplates,
    columnPresetTemplatesLoading,
    applyColumnPresetTemplate,
    removeColumnPresetOption,
    recoverDeleted,
    renameColumnPreset,
    reorderColumnPresets,
    copyColumnPreset,
    handleReorderColumns,
    applyColumnChoices
  } = tabColumnPresets
  // Also useState, for the same reason as tabs above — a plain closure variable here
  // was the original, more subtle version of the same bug: it alone reset to false on every
  // remount, silently triggering a redundant Promise.all([list(), listColumnPresets()])
  // refetch (and briefly, a real empty-shell render) even though tabs.value already held the
  // correct data — the bootstrap watcher below re-registers each tab's auto-search watcher on
  // that shortcut path, closing the other half of the gap.
  const hasLoadedTabs = useState('screener-tabs-has-loaded', () => false)

  // 一次查詢的結果套到頁籤上：本機與伺服器兩條搜尋路、切換欄位組合（useScreenerTabColumnPresets）共用。append＝無限捲動接在後面
  function applyRunResult(tab: ScreenerTab, result: StatelessScreenerRunResult, requestedFields: string[], append = false) {
    tab.results = append ? [...tab.results, ...result.results] : result.results
    tab.resultColumns = inRequestedOrder(result.columns.filter(column => !rejectedFields.has(column.field)), requestedFields)
    // 表頭的指標名稱讀型錄的顯示名稱（2026-12-06，業務中台回報）：POST /screener 回的 metricName 只有 name、沒有 nameSuffix，同名的
    // 現金流量股利保障倍數（近 3 年、近 5 年…）每一欄都寫成「現金流量股利保障倍數（年度）」。同觀察清單（useWatchlistColumns）；型錄還沒有的欄位照回應的
    tab.columns = tab.resultColumns.map((column) => {
      const located = schema.value ? locateFieldInSchema(schema.value.categories, column.field) : null
      return { field: column.field, label: columnLabelFrom(located ? metricDisplayName(located.metric) : column.metricName, column.fieldName) }
    })
    tab.page = result.page
    tab.pageSize = result.pageSize
    tab.totalPages = result.totalPages
    tab.total = result.count
    // 逾時清掉之後晚到的結果也算查過（見 handleSearch 的 catch），檔數才寫得出來
    tab.searched = true
    if (!append) tab.resultsSort = sortKeyOf(tab)
  }

  // 查詢失敗：結果與檔數一起清掉，也不算查過——只清結果的話「符合上述條件 N 檔」還是上一次的、表格卻是空的；檔數歸零又會說「沒有符合」。
  // 失敗本身由提示或讀取失敗彈窗說
  function clearRunResult(tab: ScreenerTab) {
    tab.results = []
    tab.resultColumns = []
    tab.total = 0
    tab.totalPages = 0
    tab.searched = false
  }

  // 查詢被上游以「不認得這個欄位」擋下：用到它的條件寫「已下架的條件」（結果區自己說明，不出提示），回 'condition'；不是條件（自己帶的
  // 欄位或排序）回 'column'，呼叫端不帶它再查。同一欄只認一次：拿掉之後上游還擋，就照舊出提示，不會一直重查
  function rejectField(tab: ScreenerTab, error: unknown): 'condition' | 'column' | null {
    const field = rejectedFieldOf(error)
    if (!field || rejectedFields.has(field)) return null
    rejectedFields.add(field)
    const gone = tab.slots.filter(slot => slot.fieldId === field)
    for (const slot of gone) slot.fieldLabel = GONE_FIELD_LABEL
    return gone.length ? 'condition' : 'column'
  }

  // Writes the tab's current on-screen columns/results back into its own cache slot —
  // call this after anything that changes what's displayed for the active column-preset,
  // so switching away and back reflects the latest edit without needing to refetch.
  function cacheCurrentColumnView(tab: ScreenerTab) {
    tab.columnViewCache[columnViewCacheKey(tab.columnPresetId)] = {
      results: tab.results,
      resultColumns: tab.resultColumns,
      columns: tab.columns,
      page: tab.page,
      pageSize: tab.pageSize,
      totalPages: tab.totalPages,
      total: tab.total,
      sortField: tab.sortField,
      sortOrder: tab.sortOrder,
      resultsSort: tab.resultsSort
    }
  }

  // No more 搜尋 button — a tab searches itself automatically whenever its actual filter
  // criteria change (field, min, max, exclude; adding/removing an empty slot doesn't
  // count). 電腦版的面板開著時是邊打邊套用，等打完 0.6 秒再查，不是每按一鍵查一次；其他都是一次改好（膠囊的 ×、手機清單的「儲存」），
  // 馬上查（2026-11-09，使用者：「電腦版刪除條件時 似乎不會馬上更新」：那 0.6 秒檔數還寫著舊的「符合上述條件」）。
  // Cancellable so a pending one doesn't fire after its tab is gone.
  const autoSearchControllers = new Map<string, { stopWatch: () => void; trigger: { cancel: () => void; flush: () => void } }>()
  // 監看掛在這一頁的 scope 上（2026-11-07）：開頁在 await 之後、新增頁籤在點擊裡才登記，那時沒有目前的 scope，監看會活過這一頁。
  // 離開再回來，一次編輯就查兩次、各自以為自己是最新的，晚到的舊失敗把新結果清掉（使用者看到「符合上述條件 48 檔」，表格卻是空的）
  const pageScope = getCurrentScope()

  function watchTabForAutoSearch(tab: ScreenerTab) {
    stopAutoSearch(tab.id)
    if (!pageScope?.active) return
    pageScope.run(() => {
      // handleSearch itself re-checks currentUser before doing anything — no need to gate on
      // it here too.
      const trigger = debounce(() => handleSearch(tab), AUTO_SEARCH_DELAY_MS)

      const stopWatch = watch(
        () =>
          // 類股也是一個條件（values＋exclude），所以同一個 JSON 就涵蓋：包含半導體與排除半導體的代碼一樣、exclude 不同
          JSON.stringify(tab.slots
            .filter((slot): slot is TabFilterSlot & { fieldId: string } => slot.fieldId !== null)
            .map(slot => ({ field: slot.fieldId, min: slot.min, max: slot.max, exclude: slot.exclude, values: slot.values }))),
        () => {
          if (conditionEditor.panelOpen.value) return trigger()
          trigger.cancel()
          void handleSearch(tab)
        }
      )

      // 排序記在這一組上（2026-10-23，業務中台 c9e2208；使用者：「screener 也要儲存用戶上次的排序 這樣用戶才不用每次點」）：換排序、
      // 取消排序、換欄位組合把排序清掉都存回去。未登入、還沒存的頁籤不存（排序只在網址）。打開時照存的值開，不算改
      const stopSortWatch = watch(() => [tab.sortField, tab.sortOrder], () => {
        if (!currentUser.value || tab.unsaved) return
        void update(tab.id, sortPatchOf(tab))
      })

      autoSearchControllers.set(tab.id, { stopWatch: () => { stopWatch(); stopSortWatch() }, trigger })
    })
  }


  function stopAutoSearch(tabId: string) {
    const controller = autoSearchControllers.get(tabId)
    if (!controller) return
    controller.stopWatch()
    controller.trigger.cancel()
    autoSearchControllers.delete(tabId)
  }

  // Any edit to a tab's columns (add/remove/reorder) pushes straight to its backing
  // column-preset immediately, rather than waiting for the next search — creating it lazily
  // on first use (i.e. the first edit made while columnPresetId is still null — the true
  // zero-preset case, since resolveDefaultColumnPresetId already assigns a real one whenever
  // the account has any), patching it from then on.
  async function syncColumnPreset(tab: ScreenerTab) {
    // Guest tab (see buildLocalTab) — columns live purely in tab.columns and are sent
    // directly on every stateless search; there's no owned ColumnPreset resource to persist
    // them into (and no login to persist against in the first place).
    if (!currentUser.value) return
    // 未儲存、又沒有綁欄位組合的一組（網址帶來的欄位）：欄位只改在畫面上，不替他建一組「顯示欄位 N」吃額度（2026-10-22）
    if (tab.unsaved && tab.columnPresetId === null) return
    const fields = tab.columns.map(column => column.field)
    if (tab.columnPresetId === null) {
      if (!fields.length) return
      const name = `顯示欄位 ${columnPresetOptions.value.length + 1}`
      const created = await createColumnPreset(name, fields)
      if (!created) return
      columnPresetOptions.value.push(toColumnPresetOption(created))
      tab.columnPresetId = created.id
      return
    }
    const updated = await updateColumnPreset(tab.columnPresetId, { fields })
    tab.columnsUnsaved = !updated
    // 選單裡記的欄位跟著更新：未儲存的頁籤切到這一組時，無狀態查詢帶的就是改過的欄位
    const option = columnPresetOptions.value.find(item => item.id === tab.columnPresetId)
    if (updated && option) option.fields = updated.columns.map(column => column.field)
  }

  // `page` omitted means "this is a real search" (filters changed, or the tab's first ever
  // run) — resets to page 1 and, for a signed-in tab, PATCHes filters and re-syncs columns.
  // Passing `page` explicitly (see loadMoreResults below) means "just paginating the same
  // result set" — skips the filter PATCH/column sync entirely (nothing about the search
  // itself changed) and keeps every other cached column view intact instead of dropping
  // them, since the underlying stock list hasn't changed, only which page of it is shown.
  // `append` is independent of that — changeSort/changePageSize-era callers still pass
  // page=1 (isPageChangeOnly=true) to skip the filter PATCH but want a REPLACE, not an
  // append; only loadMoreResults's page=tab.page+1 call passes append=true.
  // 同一組只算最新一次查詢（同 useUniverseScreener 的 requestSeq）：還沒回來又查了一次，晚到的舊結果不能蓋掉新的，也不能接在新的後面
  const searchSeq = new Map<string, number>()
  function startSearch(tab: ScreenerTab) {
    const seq = (searchSeq.get(tab.id) ?? 0) + 1
    searchSeq.set(tab.id, seq)
    return () => searchSeq.get(tab.id) !== seq
  }

  async function handleSearch(tab: ScreenerTab, page?: number, append = false) {
    if (goneSlot(tab.slots) || blankSlots(tab.slots).length) return
    const filters = filtersOfTab(tab)

    // 業務中台 要至少一個條件：數字條件、類股或已經持有的範圍都算（2026-10-19 起只有類股也能查，業務中台 5c3f36b；使用者要「只看某產業」）。
    // 都沒有就在這裡擋，不白跑一趟拿同一個 400
    const scope = scopeFor(tab)
    if (!filters.length && !Object.values(scope).some(ids => ids.length)) {
      ElMessage.warning('請至少設定一個篩選條件')
      return
    }

    const targetPage = page ?? 1
    const isPageChangeOnly = page !== undefined
    // 訪客、還沒存的頁籤：沒有 preset 可以 PATCH 或 run，走無狀態的 POST /screener，每次自己帶條件與欄位
    const isLocal = !currentUser.value || !!tab.unsaved
    const isStale = startSearch(tab)

    if (append) tab.loadingMore = true
    else tab.loading = true
    tab.searched = true
    lastError.value = null
    // 每次搜尋一個計時器名稱：同一個分頁的兩次搜尋會重疊（新的開始時舊的還沒回來），同名的話主控台警告 Timer already exists
    const debugLabel = `[screener] tab ${tab.id} search #${++searchCount}`
    if (import.meta.dev) console.time(debugLabel)
    try {
      // Every request inside this already has its own timeout (getIdToken at 10s, each
      // $fetch at 15s, the run itself at 25s) that resolves to null/throws rather than hanging — but this outer
      // bound is a hard guarantee that tab.loading always clears within a fixed window no
      // matter what, even if something inside turns out not to be as airtight as intended.
      // 30 秒（2026-12-03，原本 12）：要比查詢本身的 25 秒長，DEV 數據中台的資料庫睡醒時第一波篩選要 9～10 秒，業務中台等到 20 秒
      await withTimeout(
        (async () => {
          // Guest tab (see buildGuestTab below) — no ScreenerPreset to PATCH, no columnPresetId
          // to resolve server-side; the stateless endpoint takes filters/columns/sectorCodes
          // directly on every call, so this is the entire request, no separate sync step.
          if (isLocal) {
            // 自己帶欄位時，上游拿掉的那一欄會讓業務中台整個回 400（存檔的欄位組合才是它讀取時略過）。同網址的 urlSelection
            const columns = tab.columns.map(column => column.field).filter(field => !rejectedFields.has(field) && (!schema.value || field.startsWith('stock.') || locateFieldInSchema(categories.value, field)))
            const result = await runStateless({
              filters,
              ...(columns.length ? { columns } : {}),
              ...scope,
              pagination: { page: targetPage, pageSize: tab.pageSize },
              sort: tab.sortField && tab.sortOrder && !rejectedFields.has(tab.sortField) ? { field: tab.sortField, order: tab.sortOrder } : undefined
            })
            if (isStale()) return
            if (!isPageChangeOnly) tab.columnViewCache = {}
            if (result) {
              applyRunResult(tab, result, columns, append)
              cacheCurrentColumnView(tab)
              if (searchFailure.value?.tab.id === tab.id) searchFailure.value = null
            } else if (!append) {
              clearRunResult(tab)
              const rejected = rejectField(tab, lastError.value)
              // 擋下的是自己帶的欄位或排序：不帶它再查一次，新的那次接手 loading
              if (rejected === 'column') void handleSearch(tab, page)
              else if (!rejected && !reportSearchFailure(tab, page, lastError.value)) showErrorMessage(classifyApiError(lastError.value).kind === 'client' ? SEARCH_REJECTED_TEXT : '搜尋失敗，請稍後再試')
            } else {
              showErrorMessage('載入更多失敗，請稍後再試')
            }
            return
          }

          if (!isPageChangeOnly) {
            // 伺服器上已經是這一份就不送（見 persistedFilterKeys）；PATCH 失敗不記，下次再送
            const filterKey = filterKeyOf(tab)
            const saving = (filterSaves.get(tab.id) ?? Promise.resolve()).then(async () => {
              if (persistedFilterKeys.get(tab.id) !== filterKey && await update(tab.id, { filters, ...scope })) {
                persistedFilterKeys.set(tab.id, filterKey)
              }
            })
            filterSaves.set(tab.id, saving)
            await saving
            // 等存檔的時候又改了：新的那次會查，這次不再白跑一趟
            if (isStale()) return

            // 欄位一改當下就存了，這裡只補送上次沒存成功的。不能每次查詢都存：業務中台讀取時略過型錄已沒有的欄位（448b511），畫面比存檔少
            // 不是用戶改的；型錄暫時沒有也可能是部署時間差，存回去就真的把那一欄從帳號刪掉了。
            // Also skipped while columnPresetId is still null (the true zero-preset case) —
            // tab.columns there is just a read-only view of whatever the server resolved as
            // the default, not something the user configured, so syncing it would lazily
            // create a brand-new "顯示欄位 N" preset out of it and silently pin the tab to a
            // concrete id on the next filter edit, even though no column was ever touched.
            if (tab.columnsUnsaved && tab.columnPresetId !== null) {
              await syncColumnPreset(tab)
            }
          }

          // 第一次查詢時 tab.columns 還是空的，照這組欄位組合存下來的順序
          const requestedFields = tab.columns.length
            ? tab.columns.map(column => column.field)
            : (tab.columnPresetId ? columnFieldsOf(tab.columnPresetId) : null) ?? []
          const sort = tab.sortField && tab.sortOrder ? { field: tab.sortField, order: tab.sortOrder } : undefined
          const pagination = { page: targetPage, pageSize: tab.pageSize }
          let result = await run(tab.id, tab.columnPresetId ?? undefined, pagination, sort)
          if (isStale()) return
          const gone = !result && deletedElsewhere(lastError.value)
          if (gone) {
            clearRunResult(tab)
            return recoverDeleted(tab, tab.columnPresetId, gone)
          }
          // 條件用到上游拿掉的欄位（rejectField）：不必再不帶排序試一次，結果區會說明
          let goneCondition = !result && !append && rejectField(tab, lastError.value) === 'condition'
          // 存下來的排序那一欄已不在這組欄位裡（同一組欄位在別的篩選拿掉了那一欄）：業務中台只收代號或這次的欄位，回 400。不帶排序
          // 再跑一次，成功就清掉排序（排序的 watcher 存回帳號），整組照樣打得開
          // 只限第一頁：載入下一頁改成不帶排序，接上的是照代號排的那一頁，跟前面的列重複
          if (!result && !goneCondition && sort && !append && businessErrorStatus(lastError.value) === 400) {
            result = await run(tab.id, tab.columnPresetId ?? undefined, pagination)
            if (isStale()) return
            if (result) {
              tab.sortField = null
              tab.sortOrder = null
            } else {
              goneCondition = rejectField(tab, lastError.value) === 'condition'
            }
          }
          // Filters just (potentially) changed, so every other cached column view for this
          // tab could now be showing the wrong stock list — drop them all and keep just
          // this fresh one; the rest will refetch naturally next time they're switched to.
          // Skipped on a page-change-only call: the stock list itself hasn't changed, so
          // every other column-preset's cached view is still perfectly valid.
          if (!isPageChangeOnly) tab.columnViewCache = {}
          if (result) {
            applyRunResult(tab, result, requestedFields, append)
            // 回應的 columnPresetId 是 null 代表這組沒有欄位可顯示（空白，或全被上游拿掉），業務中台退回官方總覽，但選的還是這一組：
            // 跟著清掉，顯示欄位一重新整理就變「請選擇」。不存在的組合是 404（recoverDeleted），走不到這裡
            cacheCurrentColumnView(tab)
            if (searchFailure.value?.tab.id === tab.id) searchFailure.value = null
          } else if (!append) {
            // An append failure (load-more) leaves the already-accumulated rows on screen
            // as-is — clearing them here would wipe out everything the user has scrolled
            // through just because loading the NEXT batch failed.
            clearRunResult(tab)
            if (!goneCondition && !reportSearchFailure(tab, page, lastError.value)) showErrorMessage(SEARCH_REJECTED_TEXT)
          } else {
            showErrorMessage('載入更多失敗，請稍後再試')
          }
        })(),
        SCREENER_REQUEST_TIMEOUT_MS + 5_000,
        '搜尋逾時'
      )
    } catch (error) {
      // update()/createColumnPreset()/run() already catch their own request failures and
      // return null — reaching here means something more fundamental broke (e.g. a hung
      // Firebase token refresh past its timeout, or the 30s outer bound above firing), so
      // this is worth surfacing rather than leaving the user looking at a spinner that
      // quietly reset with no explanation.
      if (import.meta.dev) console.error('[screener] search failed', error)
      if (isStale()) return
      // 跟 run 回 null 一樣清掉（2026-11-16，換排序後同一檔出現兩次）：排序或條件已經換成新的，留著舊的列與頁數，往下捲就把新排序的
      // 第 N+1 頁接在舊的列後面（scripts/check-screener-load-more.mjs）
      if (!append) clearRunResult(tab)
      if (append || !reportSearchFailure(tab, page, error)) showErrorMessage('搜尋失敗，請稍後再試')
    } finally {
      // 舊的那次不收：新的還在跑
      if (!isStale()) {
        tab.loading = false
        tab.loadingMore = false
      }
      if (import.meta.dev) console.timeEnd(debugLabel)
    }
  }

  // 無限捲動的「載入下一批」——結果表的哨兵列進入視窗時觸發（SharedMetricTable）。同一分頁已有請求在飛、或已載完所有頁時 no-op。
  async function loadMoreResults(tab: ScreenerTab) {
    if (tab.loading || tab.loadingMore) return
    if (tab.page >= tab.totalPages) return
    // 畫面上的列不是照現在的排序查到的（排序已經改了、那次查詢還沒換掉列：逾時、移除排序中的那一欄還在存欄位）：
    // 不往後接，從第一頁重查。接上的話是新排序的第 N+1 頁，跟前面的列重複（2026-11-16，兩個技嘉、兩個大山）
    if (tab.resultsSort !== sortKeyOf(tab)) return handleSearch(tab)
    await handleSearch(tab, tab.page + 1, true)
  }

  // Full-result-set sort (symbol/metric fields — see ScreenerSortParams). Restarts at page
  // 1 (and accumulated infinite-scroll rows reset with it, via handleSearch's default
  // append=false): a new sort order reshuffles which rows land on which page,
  // so whatever page number was showing before has no guaranteed relationship to what
  // should show now. Passing page explicitly here (not omitted) is also what keeps this a
  // "page-change-only" call in handleSearch — a sort change touches neither filters nor
  // column-preset fields, so there's nothing there worth re-syncing.
  async function changeSort(tab: ScreenerTab, field: string | null, order: 'asc' | 'desc' | null) {
    if (field === tab.sortField && order === tab.sortOrder) return
    tab.sortField = field
    tab.sortOrder = order
    await handleSearch(tab, 1)
  }



  // 條件編輯（欄位挑選器＋區間編輯器＋移除條件）搬到 useScreenerConditionEditor，2026-10-02。
  const conditionEditor = useScreenerConditionEditor<ScreenerTab>()
  // 面板關掉（「完成」、設定範圍的 Enter、×、Esc）就是改好了：還在等那 0.6 秒的查詢馬上送（2026-11-10，使用者：「設定範圍 輸入數值後按下enter 要 視同儲存」）。
  // post：關掉的同一刻改的條件（「重置」）監看已經自己查了、也取消了等著的那一次，這裡不再多查一次
  watch(conditionEditor.panelOpen, (open) => {
    if (!open) for (const controller of autoSearchControllers.values()) controller.trigger.flush()
  }, { flush: 'post' })

  // 頁籤增刪改搬到 useScreenerTabCrud，2026-10-02（第三刀）。那個檔案的開頭寫了它的風險與驗證
  // 覆蓋範圍——建立路徑都在登入閘門後面，所以只有 typecheck 在保護，改之前要手動走一遍。
  const tabCrud = useScreenerTabCrud({
    tabs,
    activeTabId,
    runSearch: (tab, page, append) => handleSearch(tab, page, append),
    presetToTab: preset => presetToTab(preset),
    watchTabForAutoSearch: tab => watchTabForAutoSearch(tab),
    stopAutoSearch: tabId => stopAutoSearch(tabId),
    buildSlots: filters => buildSlots(filters),
    filtersOf: tab => filtersOfTab(tab),
    ensureOverviewColumnPreset: () => ensureOverviewColumnPreset(),
    resolveDefaultColumnPresetId: () => resolveDefaultColumnPresetId(),
    columnFieldsOf: id => columnFieldsOf(id),
    columnPresetWithFields: fields => columnPresetWithFields(fields)
  })
  const {
    addTab,
    addLocalTab,
    addLocalCopy,
    saveTab,
    copyTab,
    newTabDialogVisible,
    openNewTabDialog,
    addTemplateTab,
    templates,
    templatesLoading,
    renameTab,
    reorderTabs,
    removeTab
  } = tabCrud

  // A tab only auto-searches when its filter criteria actually *change* (see
  // watchTabForAutoSearch) — nothing re-runs one whose filters are simply sitting there
  // unchanged, which is exactly the state every tab loaded from a reload starts in (and
  // there's no manual search button to fall back on). Losing the previous session's
  // cached results across a refresh is fine; leaving the tab permanently blank until some
  // unrelated edit happens to fire the watcher is not — so fetch once here whenever a tab
  // becomes active and hasn't been searched yet this session. Skips tabs with no filter set
  // so switching to (or reloading into) a genuinely empty tab doesn't immediately pop the
  // "請至少設定一個篩選條件" warning.
  watch(activeTabId, id => {
    if (!id) return
    const tab = tabs.value.find(item => String(item.id) === id)
    if (!tab) return
    // 這組打開之後帳號才有了第一組欄位組合（在別組新增或套用的）：用那一組，跟重新整理後一樣，不停在「請選擇」
    if (tab.columnPresetId === null && !tab.unsaved && columnPresetOptions.value.length) moveTabToColumnPreset(tab, resolveDefaultColumnPresetId())
    if (tab.searched || tab.loading) return
    if (!tab.slots.length) return
    handleSearch(tab)
  })

  // Gated on authResolved, not just watching currentUser — currentUser starts null and a
  // real "signed out" resolution also leaves it null, so watching currentUser alone can't
  // tell "definitely signed out" apart from "haven't checked yet". Rendering the real
  // (empty) shell before that distinction is known would flash "no presets" for an instant
  // even for a signed-in user, before their actual tabs load — tabsReady (exposed below)
  // lets ScreenerPageShell.vue show a loading skeleton instead for that brief window.
  // Separate from authResolved on purpose — authResolved only means "we know who's signed
  // in", not "their tabs are actually loaded and assigned yet". Exposing authResolved
  // directly as tabsReady let the skeleton disappear the instant sign-in resolved, before the
  // Promise.all([list(), listColumnPresets()]) fetch below had actually populated tabs.value/
  // activeTabId — the page briefly rendered the real (empty) shell with no tabs and no
  // results. tabsBootstrapped only flips once each branch has fully finished assigning what
  // it renders from.
  const tabsBootstrapped = useState('screener-tabs-bootstrapped', () => false)

  watch(
    [authResolved, currentUser],
    async ([resolved, user], previous) => {
      if (!resolved) return
      if (!user) {
        // 這次載入才確定是訪客（之前是「還不知道」）就留著：沒登入過的瀏覽器從伺服器的第一個畫面就是選範本（ScreenerPageShell 的
        // guestReady），Firebase 還原完之前訪客可能已經開了一組。登出、站內換頁回來照舊清掉
        if (previous?.[0] !== false) {
          for (const tab of tabs.value) stopAutoSearch(tab.id)
          tabs.value = []
          activeTabId.value = ''
        }
        columnPresetOptions.value = []
        hasLoadedTabs.value = false
        tabsBootstrapped.value = true
        return
      }
      // 訪客按「存成我的篩選」去登入：登入之後那一組（未儲存）還在，可以直接再按一次存起來。欄位跟帳號裡哪一組一樣就是那一組
      const unsavedTabs = tabs.value.filter(tab => tab.unsaved)
      const activeUnsavedId = unsavedTabs.some(tab => tab.id === activeTabId.value) ? activeTabId.value : null

      if (hasLoadedTabs.value) {
        // tabs.value itself survived the remount (useState), but the auto-search watcher on
        // each of those tabs did not — it's tied to the PREVIOUS mount's effect scope, which
        // Vue already disposed. Re-registering here is what keeps editing a condition on an
        // already-loaded tab still triggering a search after the first navigation away and
        // back, instead of silently going quiet.
        for (const tab of tabs.value) watchTabForAutoSearch(tab)
        tabsBootstrapped.value = true
        return
      }
      hasLoadedTabs.value = true

      const [presets, columnPresets] = await Promise.all([list(), listColumnPresets()])
      // Populated before presets.map(presetToTab) below runs, so presetToTab's own
      // resolveDefaultColumnPresetId() call already sees the real list, not last session's.
      columnPresetOptions.value = columnPresets.map(toColumnPresetOption)
      // 欄位組合裡被藏起來的舊指標換成留下來的那一支（replaced-metrics.ts），存回帳號之後才往下：第一次查詢的欄位照伺服器存的那份
      await Promise.all(columnPresetOptions.value.map((option) => {
        const fields = replacedFields(option.fields)
        if (fields.join() === option.fields.join()) return null
        option.fields = fields
        return updateColumnPreset(option.id, { fields })
      }))

      for (const tab of unsavedTabs) tab.columnPresetId ??= columnPresetWithFields(tab.columns.map(column => column.field))
      tabs.value = [...unsavedTabs, ...presets.map(presetToTab)]
      for (const tab of tabs.value) watchTabForAutoSearch(tab)
      // 一組篩選都沒有的帳號：什麼都不建，畫面跟訪客一樣是挑選區（頁面的 #no-tab）。原本自動套用官方範本、還存進帳號，2026-12-22 投顧法檢查後
      // 使用者選「範本只帶指標不帶數字」、不用操作就不出名單
      const remembered = rememberedChoice(REMEMBERED_TAB_KEY)
      activeTabId.value = activeUnsavedId
        ?? tabs.value.find(tab => tab.id === remembered)?.id
        ?? (tabs.value[0] ? String(tabs.value[0].id) : '')
      tabsBootstrapped.value = true
    },
    { immediate: true }
  )

  watch(activeTabId, id => {
    if (id && !id.startsWith('unsaved-')) rememberChoice(REMEMBERED_TAB_KEY, id)
  })

  // ---- ScreenerPageShell 要的形狀（ScreenerWorkspace）----
  const categories = computed(() => {
    const base = withSectorCondition(schema.value?.categories ?? [], sectors.value)
    return currentUser.value ? withHeldCondition(base, heldPortfolios.value) : base
  })
  const presetItems = computed<PresetSelectItem[]>(() => tabs.value.map(tab => ({
    id: tab.id,
    name: tab.name,
    editable: !tab.unsaved,
    unsaved: !!tab.unsaved
  })))
  // 訪客和一組都沒有的帳號（新帳號的第一個畫面），表格就是官方總覽：選單照實寫，不是空的「請選擇」
  const overviewOnly = computed(() => !currentUser.value || !columnPresetOptions.value.length)
  // 欄位不屬於哪一組欄位組合：總覽，或未儲存的頁籤自己帶的——網址來的、訪客自己改的（2026-12-15，原本登入的人是「請選擇」、訪客照樣寫
  // 「總覽」，存不起來）。自己帶的標「未儲存」、旁邊有「存成我的欄位組合」，同 ETF、特別股的「基本欄位（未儲存）」
  const ownColumnsItem = computed<PresetSelectItem | null>(() => {
    const tab = activeTab.value
    const fields = tab?.unsaved ? (tab.columnPresetId === null ? tab.columns.map(column => column.field) : tab.ownFields) : undefined
    if (!fields && !overviewOnly.value) return null
    const unsaved = !!fields?.length && fields.join('|') !== COMMON_BASIC_FIELDS.join('|')
    return { id: OWN_COLUMNS_ID, name: unsaved ? '自訂欄位' : '總覽', editable: false, unsaved }
  })
  const columnSetItems = computed<PresetSelectItem[]>(() => [
    ...(ownColumnsItem.value ? [ownColumnsItem.value] : []),
    ...(overviewOnly.value ? [] : columnPresetOptions.value.map(option => ({ id: option.id, name: option.name })))
  ])
  const activeColumnSetId = computed(() => (overviewOnly.value ? null : activeTab.value?.columnPresetId) ?? OWN_COLUMNS_ID)

  function findTab(id: string) {
    return tabs.value.find(tab => tab.id === id) ?? null
  }

  return {
    ready: tabsBootstrapped,
    categories,
    activeTab,
    sortMode: 'server' as const,
    rowLink: (symbol: string) => `/stock/${symbol}`,
    cellLink: useMetricCellPath(categories),
    periodToggle: { cellDates: true },
    dataDate: null,
    presetItems,
    activeTabId,
    selectTab: (id: string) => { activeTabId.value = id },
    openNewTabDialog,
    renamePreset: async (id: string, name: string) => {
      const tab = findTab(id)
      if (tab) await renameTab(tab, name)
    },
    removePreset: (id: string) => removeTab(id),
    reorderTabs,
    copyPreset: async (id: string, name: string) => {
      const tab = findTab(id)
      const copy = tab ? await copyTab(tab, name) : null
      return copy ? String(copy.id) : null
    },
    saveActiveTab: () => {
      if (activeTab.value) saveTab(activeTab.value)
    },
    columnSetItems,
    activeColumnSetId,
    selectColumnSet: (id: string) => {
      if (activeTab.value && currentUser.value) switchColumnPreset(activeTab.value, id === OWN_COLUMNS_ID ? null : id)
    },
    openNewColumnPresetDialog,
    renameColumnSet: renameColumnPreset,
    removeColumnSet: async (id: string) => {
      if (activeTab.value) await removeColumnPresetOption(activeTab.value, id)
    },
    reorderColumnSets: reorderColumnPresets,
    copyColumnSet: (id: string, name: string) => copyColumnPreset(activeTab.value, id, name),
    saveColumnSet: () => {
      if (activeTab.value) saveOwnColumns(activeTab.value)
    },
    ...conditionEditor,
    loadMoreResults,
    changeSort,
    handleReorderColumns,
    applyColumnChoices,
    newTabDialogVisible,
    templates,
    templatesLoading,
    addTab,
    addTemplateTab,
    copyActiveTab: () => {
      if (activeTab.value) copyTab(activeTab.value)
    },
    newColumnPresetDialogVisible,
    columnPresetTemplates,
    columnPresetTemplatesLoading,
    confirmCustomColumnPreset,
    applyColumnPresetTemplate,
    // 普通股自己的入口（頁面用）：訪客挑好範本、?template、?sector、網址帶來的篩選（tabs：找跟網址同一組條件、已存的那一組）
    addLocalTab,
    addLocalCopy,
    tabs
  }
}
