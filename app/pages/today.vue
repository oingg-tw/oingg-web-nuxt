<script setup lang="ts">
import type { EventSection, HoldingDigest } from '~/utils/holdings-digest'

// 今日摘要（持股每日摘要，2026-11-30）。使用者定的四件事：新的一頁（首頁不動）、盯持股＋觀察清單、沒登入只放登入提示與全市場的連結、
// 不分時段（每一塊寫資料到哪一天）。同日從持股管理搬到頁首「我的股票」的第一個（使用者：「畢竟它包含了持股與watchlist的資訊」）：
// 沒有側欄，持股看全部帳戶（帳戶切換是持股管理的）。版面是設計第 14 版（https://claude.ai/artifact/TJ3RcSQYGqyM6cf3GKbiPy）：手機一欄，
// 照持股今天→明天→這個月股利→觀察清單；電腦版兩欄（持股今天｜觀察清單、明天｜這個月股利），同一列的卡片等高、最高 24rem、多的在
// 卡片裡捲。三塊事件是 SharedEventList，一種事一段（2026-12-04 換掉事件表，使用者選設計第 20 版的方案二）；這個月的股利照舊是表格。
// 說明只留服務操作的、表格沒有的（使用者：「只要服務UIUX就好」）。字怎麼寫在 utils/holdings-digest.ts
useSeoMeta({ title: '今日摘要', robots: 'noindex, nofollow' })

const authResolved = useAuthResolved()
const currentUser = useCurrentUser()
// 登入狀態還沒確定時畫骨架還是訪客卡：同持股與觀察清單各頁（useMemberGate）
const { resolving, member } = useMemberGate()
const request = useAuthedFetch()
const { ledgerVersion } = useHoldings()
const { routeFor } = useStockSearch()
// 伺服器算的台北日期：標題的日期從第一個畫面就在
const today = useState('taipei-today', () => holdingsTaipeiDate())

const digest = ref<HoldingDigest | null>(null)
const pending = ref(false)
const failed = ref(false)
async function load() {
  pending.value = true
  failed.value = false
  // 不帶 portfolioId＝全部帳戶（持股管理裡選的帳戶不影響這一頁）
  digest.value = await request<HoldingDigest>('/holdings/digest').catch(() => null)
  failed.value = digest.value === null
  pending.value = false
}
// 換人就重讀；帳本寫入後也重讀
watch([authResolved, () => currentUser.value?.uid, ledgerVersion], ([resolved, uid]) => {
  if (!resolved) return
  if (uid) void load()
  else digest.value = null
}, { immediate: true })
// 還在讀：登入狀態未定，或第一份摘要還沒到（之後的重讀不畫骨架；讀不到交給讀取失敗提示）
const loading = computed(() => resolving.value || (member.value && !digest.value && !failed.value))

const held = computed(() => digest.value?.holdings)
const unavailable = (block: { nullReason: string | null } | undefined) => block?.nullReason === UPSTREAM_UNAVAILABLE
// 整支讀不到，或其中一塊讀不到（數據中台的端點取不到）：交給全站的讀取失敗提示（會自動重讀），那一塊畫面上不說「沒有」
const blockFailed = computed(() => !!digest.value && [held.value?.recentEvents, held.value?.nextTradeDateEvents, held.value?.dividendsThisMonth, digest.value.watchlist.recentEvents, digest.value.watchlist.peRatioRiverBands].some(unavailable))
watchLoadFailure('holdings-today', () => failed.value || blockFailed.value, () => load())

const asOf = computed(() => digest.value?.asOfDate ?? today.value)
// 段落的順序：先看要小心的（處置股、注意股），再看錢與觀察清單自己的訊號，最後是公告、營收與內部人申報
const todaySections = computed(() => {
  const events = held.value?.recentEvents
  return eventSections([dispositionSection(events), attentionSection(events), paidTodaySection(events?.dividends ?? [], asOf.value), announcementSection(events, asOf.value), revenueSection(events), insiderSection(events)])
})
const next = computed(() => nextDayWords(asOf.value, digest.value?.nextTradeDate ?? null))
const nextSections = computed(() => {
  const block = held.value?.nextTradeDateEvents
  const day = digest.value?.nextTradeDate
  return block && day ? eventSections([exRightsSection(block.dividends ?? [], day), meetingSection(block.shareholderMeetings), paymentSection(block.capitalIncreases ?? [])]) : []
})
const month = computed(() => monthRows(held.value?.dividendsThisMonth.dividends ?? [], asOf.value))
const riverEntries = computed(() => digest.value?.watchlist.peRatioRiverBands.entries ?? [])
const watchSections = computed(() => {
  const events = digest.value?.watchlist.recentEvents
  return eventSections([dispositionSection(events), attentionSection(events), riverSection(riverEntries.value), announcementSection(events, asOf.value), revenueSection(events), insiderSection(events)])
})
// 每一塊底下：資料到哪一刻、哪一天的收盤，列出注意股或處置股時接著寫交易所的出處
const noteText = (note: { text: string | null; credit: string | null }) => [note.text, note.credit].filter(Boolean).join('・')
const todayNote = computed(() => noteText(eventsNote(held.value?.recentEvents)))
const watchNote = computed(() => noteText(eventsNote(digest.value?.watchlist.recentEvents, riverEntries.value.map(entry => entry.knowledgeDate))))

const symbols = computed(() => [...new Set([...[todaySections.value, nextSections.value, watchSections.value].flat().flatMap(section => section.items), ...month.value.rows].map(row => row.symbol))])
const companyByCode = useCompanyLookup(() => symbols.value)
const nameOf = (symbol: string) => companyByCode.value.get(symbol)?.name ?? symbol
const linkOf = (symbol: string) => {
  const entry = companyByCode.value.get(symbol)
  return entry ? routeFor(entry) : securityPath(symbol)
}

// 沒事的時候一句話（設計的寫法；「都沒事」指「這一頁怎麼整理的」列的那幾種）。開休市日表排不到前一個或下一個交易日時，那一塊說一句
const heldCount = computed(() => held.value?.symbolCount)
const TRADE_DATE_UNKNOWN = '開休市日表還沒排到這一天，這一塊先不列。'
const todayQuiet = computed(() => {
  if (held.value?.recentEvents.nullReason === 'trade_date_unknown') return TRADE_DATE_UNKNOWN
  return heldCount.value === 0 ? '你還沒有記錄持股。' : `你的${typeof heldCount.value === 'number' ? ` ${heldCount.value} 檔` : ''}持股今天都沒事。`
})
const nextQuiet = computed(() => (held.value?.nextTradeDateEvents.nullReason === 'trade_date_unknown'
  ? TRADE_DATE_UNKNOWN
  : `${next.value.lead}你的股票沒有除權息、股東會或增資繳款。`))
const monthQuiet = computed(() => `${month.value.monthText}沒有要入帳的現金股利。`)
// 已經持有的移到持股那一塊（業務中台照這次的帳戶範圍排除，heldSymbolCount 是移走的檔數）：有移走的寫「另外」；持股也沒事才寫「也」
const watchQuiet = computed(() => {
  const watch = digest.value?.watchlist
  if (watch?.recentEvents?.nullReason === 'trade_date_unknown') return TRADE_DATE_UNKNOWN
  const count = watch?.symbolCount ?? 0
  const moved = watch?.heldSymbolCount ?? 0
  if (!count) return moved ? '觀察清單的股票你都持有，列在持股那一塊。' : '觀察清單還沒有股票。'
  return `觀察清單${moved ? '另外' : ''} ${count} 檔今天${todaySections.value.length ? '' : '也'}都沒事。`
})

// 電腦版的側欄（2026-12-07，使用者選「本頁目錄加資料時間」）：四塊各幾件，點了跳過去；下面是資料到哪一刻、下一個交易日。還在讀時不寫件數
const countOf = (sections: EventSection[]) => sections.reduce((sum, section) => sum + section.items.length, 0)
const navItems = computed(() => {
  const ready = !!digest.value && namesReady.value
  const events = (n: number) => (ready ? (n ? `${n} 件` : '沒事') : null)
  return [
    { id: 'holdings-today-held', label: '持股今天', count: events(countOf(todaySections.value)) },
    { id: 'holdings-today-next', label: next.value.lead === '明天' ? '明天' : '下一個交易日', count: events(countOf(nextSections.value)) },
    { id: 'holdings-today-month', label: '這個月股利', count: ready ? (month.value.rows.length ? `${month.value.rows.length} 筆` : '沒有') : null },
    { id: 'holdings-today-watch', label: '觀察清單', count: events(countOf(watchSections.value)) }
  ]
})
const navNotes = computed(() => {
  if (!digest.value) return []
  const note = eventsNote(held.value?.recentEvents ?? digest.value.watchlist.recentEvents, riverEntries.value.map(entry => entry.knowledgeDate)).text
  return [...(note ? note.split('・') : []), nextTradeDayLine(digest.value.nextTradeDate ?? null)].filter((line): line is string => !!line)
})

// 公司名稱晚於摘要到：名稱到了才畫清單與表格，代號換成名稱時不會折行把列撐高（同持股總覽、已實現損益）
const namesReady = useCompanyNamesReady()

// 骨架要多大（2026-11-30）：每一塊上次是幾行（0＝一句話；事件清單是段落小標加列，股利表加合計那一列）、那句話多長（中文字數）、卡片畫好的
// 高度（窄、寬各一份，720 換排法），放在同一個 cookie。骨架照它畫：列數一樣、卡片撐到一樣高（骨架的範例字短到 320 寬也不折行，比內容矮，
// 高度交給這個數字）、句子一樣長，資料到了不會把下面推動（DEV 正式建置量到 375 寬：名稱晚到折成兩行 0.0185、範例字折行比內容高 0.0056）。
// 同指標速覽的 layout-hint-quick-view；第一次來照預設，可能動一次。只是給畫面的提示，不帶身分
type Block = 'today' | 'next' | 'month' | 'watch'
// 一句話的長度：四塊沒事時的句子，加上持股今天與觀察清單底下那一行（資料時間與出處，0＝上次沒有這一行）
type Line = Block | 'todayNote' | 'watchNote'
type DigestHints = { rows?: Partial<Record<Block, number>>; lines?: Partial<Record<Line, number>>; n?: Partial<Record<Block, number>>; w?: Partial<Record<Block, number>> }
const layoutHint = useCookie<DigestHints | null>('layout-hint-holdings-today', { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
// cookie 是瀏覽器送來的：只收合理的數字，其餘當沒有
const hinted = (group: keyof DigestHints, key: Line) => {
  const value = (layoutHint.value?.[group] as Partial<Record<Line, number>> | undefined)?.[key]
  return typeof value === 'number' && value >= 0 && value <= 2000 ? Math.round(value) : null
}
const ROW_DEFAULTS: Record<Block, number> = { today: 3, next: 2, month: 3, watch: 2 }
const rowsHint = computed(() => ({ today: hinted('rows', 'today') ?? ROW_DEFAULTS.today, next: hinted('rows', 'next') ?? ROW_DEFAULTS.next, month: hinted('rows', 'month') ?? ROW_DEFAULTS.month, watch: hinted('rows', 'watch') ?? ROW_DEFAULTS.watch }))
// 沒記過照範例字；記過的照它的長度，0 是上次沒有這一行（回空字串，那一行不畫）
const sample = (key: Line, fallback: string) => {
  const width = hinted('lines', key)
  return width === null ? fallback : '字'.repeat(width)
}
const cardVars = (block: Block) => {
  const px = (value: number | null) => (value && value >= 24 ? `${value}px` : 'auto')
  return { '--digest-card-n': px(hinted('n', block)), '--digest-card-w': px(hinted('w', block)) }
}
const rowsOf = (sections: EventSection[]) => sections.reduce((sum, section) => sum + 1 + section.items.length, 0)
const root = ref<HTMLElement | null>(null)
// 全部畫好（摘要與名稱都到了）才記；讀不到的那一塊沒畫，照舊留上次的
watch([digest, namesReady], async ([value, ready]) => {
  if (!value || !ready) return
  await nextTick()
  if (!root.value) return
  const blocks: [Block, number, string, { nullReason: string | null } | undefined, string | null][] = [
    ['today', rowsOf(todaySections.value), todayQuiet.value, value.holdings.recentEvents, todayNote.value],
    ['next', rowsOf(nextSections.value), nextQuiet.value, value.holdings.nextTradeDateEvents, null],
    ['month', month.value.rows.length ? month.value.rows.length + 1 : 0, monthQuiet.value, value.holdings.dividendsThisMonth, null],
    ['watch', rowsOf(watchSections.value), watchQuiet.value, unavailable(value.watchlist.recentEvents) ? value.watchlist.recentEvents : value.watchlist.peRatioRiverBands, watchNote.value]
  ]
  const hint: DigestHints = { ...layoutHint.value }
  const heights: Partial<Record<Block, number>> = {}
  for (const [block, rows, sentence, source, note] of blocks) {
    if (unavailable(source)) continue
    hint.rows = { ...hint.rows, [block]: rows }
    hint.lines = { ...hint.lines, [block]: rows ? 0 : Math.ceil(cjkWidth(sentence)), ...(note === null ? {} : { [`${block}Note`]: note ? Math.ceil(cjkWidth(note)) : 0 }) }
    const card = root.value.querySelector<HTMLElement>(`[data-digest-card="${block}"]`)
    if (card) heights[block] = Math.round(card.getBoundingClientRect().height)
  }
  hint[root.value.clientWidth >= 720 ? 'w' : 'n'] = heights
  layoutHint.value = hint
})
</script>

<template>
  <div class="app-page">
    <!-- 日期放在標題裡（2026-11-30，使用者：「為什麼今日日期不放在標題裡就好 要自己站一行空間?」） -->
    <h1 class="app-page__title app-page__title--app">今日摘要<span class="holdings-today__date">{{ shortDayLabel(today) }}</span></h1>

    <template v-if="!member">
      <SharedLoginPrompt title="登入後，每天幫你盯持股和觀察清單" text="重大訊息、月營收、注意股與處置股、除權息與股利入帳，有事的才列出來。" />
      <section class="holdings-today__guest" aria-labelledby="holdings-today-market">
        <h2 id="holdings-today-market" class="holdings-today__title">先看全市場的</h2>
        <ul class="hub-chip-list">
          <li><NuxtLink to="/calendar" class="hub-chip">股東月曆</NuxtLink></li>
          <li><NuxtLink to="/market/alerts" class="hub-chip">處置股與注意股</NuxtLink></li>
          <li><NuxtLink to="/market/announcements" class="hub-chip">重大訊息</NuxtLink></li>
        </ul>
      </section>
    </template>

    <template v-else>
      <TodayNav :items="navItems" :notes="navNotes" />
      <div ref="root" class="holdings-today">
        <div class="holdings-today__grid">
          <section class="holdings-today__section holdings-today__section--held" aria-labelledby="holdings-today-held" :aria-busy="loading || !namesReady">
            <h2 id="holdings-today-held" class="holdings-today__title">你的持股今天有什麼事？</h2>
            <SharedEventList
              v-if="loading || !namesReady ? rowsHint.today > 0 : todaySections.length"
              data-digest-card="today"
              :class="{ 'holdings-today__wait': loading || !namesReady }"
              :style="cardVars('today')"
              :sections="todaySections"
              :loading="loading || !namesReady"
              :skeleton-lines="rowsHint.today"
              :name-of="nameOf"
            />
            <div v-else-if="loading || !namesReady" class="app-card holdings-today__empty" aria-hidden="true"><SharedEmptyState><span class="app-skeleton app-skeleton--flow">{{ sample('today', '你的 12 檔持股今天都沒事。') }}</span></SharedEmptyState></div>
            <div v-else-if="digest && !unavailable(held?.recentEvents)" class="app-card holdings-today__empty"><SharedEmptyState :description="todayQuiet" /></div>
            <!-- 資料到哪一刻（沒事的時候也寫）：讀的時候是上次一樣長的骨架，資料到了換成字，不會從沒有變成有 -->
            <p v-if="loading || !namesReady ? sample('todayNote', '重大訊息到 11/30 19:29・收盤資料 11/30') : todayNote" class="holdings-today__note">
              <span v-if="loading || !namesReady" class="app-skeleton app-skeleton--flow" aria-hidden="true">{{ sample('todayNote', '重大訊息到 11/30 19:29・收盤資料 11/30') }}</span>
              <template v-else>{{ todayNote }}</template>
            </p>
          </section>

          <section class="holdings-today__section holdings-today__section--next" aria-labelledby="holdings-today-next" :aria-busy="loading || !namesReady">
            <h2 id="holdings-today-next" class="holdings-today__title">{{ next.title }}</h2>
            <SharedEventList
              v-if="loading || !namesReady ? rowsHint.next > 0 : nextSections.length"
              data-digest-card="next"
              :class="{ 'holdings-today__wait': loading || !namesReady }"
              :style="cardVars('next')"
              :sections="nextSections"
              :loading="loading || !namesReady"
              :skeleton-lines="rowsHint.next"
              :name-of="nameOf"
            />
            <div v-else-if="loading || !namesReady" class="app-card holdings-today__empty" aria-hidden="true"><SharedEmptyState><span class="app-skeleton app-skeleton--flow">{{ sample('next', '明天你的股票沒有除權息或增資繳款。') }}</span></SharedEmptyState></div>
            <div v-else-if="digest && !unavailable(held?.nextTradeDateEvents)" class="app-card holdings-today__empty"><SharedEmptyState :description="nextQuiet" /></div>
          </section>

          <section class="holdings-today__section holdings-today__section--month" aria-labelledby="holdings-today-month" :aria-busy="loading || !namesReady">
            <h2 id="holdings-today-month" class="holdings-today__title">這個月領多少股利？</h2>
            <SharedTable
              v-if="loading || !namesReady ? rowsHint.month > 0 : month.rows.length"
              data-digest-card="month"
              :class="['holdings-today__month', { 'holdings-today__wait': loading || !namesReady }]"
              :style="cardVars('month')"
              label="這個月入帳的股利"
              :scrollable="false"
              :ssr="false"
              table-class="holdings-today__month-table"
            >
              <thead>
                <tr>
                  <th scope="col">名稱</th>
                  <th scope="col" class="seo-table__num holdings-today__col-date">除息</th>
                  <th scope="col" class="seo-table__num holdings-today__col-date">入帳</th>
                  <th scope="col" class="seo-table__num holdings-today__col-amount">預估（元）</th>
                </tr>
              </thead>
              <tbody v-if="loading || !namesReady" aria-hidden="true">
                <tr v-for="index in rowsHint.month" :key="index">
                  <th scope="row"><span class="app-skeleton app-skeleton--flow">統一</span></th>
                  <td class="seo-table__num"><span class="app-skeleton app-skeleton--flow">12/11</span></td>
                  <td class="seo-table__num"><span class="app-skeleton app-skeleton--flow">12/26</span></td>
                  <td class="seo-table__num"><span class="app-skeleton app-skeleton--flow">3,600</span></td>
                </tr>
              </tbody>
              <tbody v-else>
                <tr v-for="(row, index) in month.rows" :key="index">
                  <th scope="row" class="holdings-today__name"><NuxtLink :to="linkOf(row.symbol)">{{ nameOf(row.symbol) }}</NuxtLink></th>
                  <td class="seo-table__num">{{ row.exText }}</td>
                  <td class="seo-table__num">{{ row.payText }}</td>
                  <td class="seo-table__num">{{ row.amountText }}</td>
                </tr>
                <tr class="holdings-today__total">
                  <th scope="row" colspan="3">{{ month.monthText }}合計</th>
                  <td class="seo-table__num">{{ month.total }}</td>
                </tr>
              </tbody>
            </SharedTable>
            <div v-else-if="loading || !namesReady" class="app-card holdings-today__empty" aria-hidden="true"><SharedEmptyState><span class="app-skeleton app-skeleton--flow">{{ sample('month', '12 月沒有要入帳的現金股利。') }}</span></SharedEmptyState></div>
            <div v-else-if="digest && !unavailable(held?.dividendsThisMonth)" class="app-card holdings-today__empty"><SharedEmptyState :description="monthQuiet" /></div>
            <NuxtLink to="/holdings/dividends" class="hub-inline-link holdings-today__more">看全部股利 ›</NuxtLink>
          </section>

          <section class="holdings-today__section holdings-today__section--watch" aria-labelledby="holdings-today-watch" :aria-busy="loading || !namesReady">
            <h2 id="holdings-today-watch" class="holdings-today__title">觀察清單有什麼事？</h2>
            <SharedEventList
              v-if="loading || !namesReady ? rowsHint.watch > 0 : watchSections.length"
              data-digest-card="watch"
              :class="{ 'holdings-today__wait': loading || !namesReady }"
              :style="cardVars('watch')"
              :sections="watchSections"
              :loading="loading || !namesReady"
              :skeleton-lines="rowsHint.watch"
              :name-of="nameOf"
            />
            <div v-else-if="loading || !namesReady" class="app-card holdings-today__empty" aria-hidden="true"><SharedEmptyState><span class="app-skeleton app-skeleton--flow">{{ sample('watch', '觀察清單 20 檔今天也都沒事。') }}</span></SharedEmptyState></div>
            <div v-else-if="digest && !unavailable(digest.watchlist.recentEvents) && !unavailable(digest.watchlist.peRatioRiverBands)" class="app-card holdings-today__empty"><SharedEmptyState :description="watchQuiet" /></div>
            <p v-if="loading || !namesReady ? sample('watchNote', '重大訊息到 11/30 19:29・收盤資料 11/30') : watchNote" class="holdings-today__note">
              <span v-if="loading || !namesReady" class="app-skeleton app-skeleton--flow" aria-hidden="true">{{ sample('watchNote', '重大訊息到 11/30 19:29・收盤資料 11/30') }}</span>
              <template v-else>{{ watchNote }}</template>
            </p>
          </section>
        </div>

        <section class="holdings-today__how" aria-label="這一頁怎麼整理的">
          <details class="app-disclosure">
            <summary>這一頁怎麼整理的？</summary>
            <ul class="holdings-today__how-list">
              <li>只列有事的股票：前一個交易日到今天的重大訊息、月營收、注意股與內部人申報轉讓，處置中與即將處置的，和今天入帳的股利。</li>
              <li>「明天」是下一個交易日，照證交所的開休市日，列除權息、股東會與增資繳款。</li>
              <li>重大訊息每天晚上 19:30、22:30 收當天的，早上 07:30 補齊前一天；22:30 以後的公告隔天早上才列。注意股與處置股的名單在收盤後公布。</li>
              <li>月營收照公開資訊觀測站第一次看到的日期，接近公司公布的那一天；2026 年 10 月以前的營收照交易所的出表日。</li>
              <li>內部人申報轉讓在平日中午過後更新前一個工作日的，早上看到的是再前一次的申報。申報的是打算轉讓多少，信託與贈與也要申報。</li>
              <li>預估金額是股數乘以每股，還沒扣匯費與二代健保補充保費；除權息用今天的持股估算。</li>
              <li>「這個月領多少股利」照入帳日算，配息日程照除息日排。</li>
              <li>觀察清單的本益比落在它近 5 年河流圖的破底或底層才列，只寫位置；已經持有的股票只列在持股那一塊。</li>
            </ul>
          </details>
          <p class="holdings-today__disclaimer">本頁整理公開資訊，不代表本站對個股的評等或投資建議。</p>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 卡片怎麼排看這一塊自己的寬度：720 是全站表格換成卡片的那個寬度，兩欄時一欄約 348px，四欄的股利表放得下 */
.holdings-today {
  container: holdings-today / inline-size;
  display: flex;
  flex-direction: column;
  gap: 32px;
}

.holdings-today__grid,
.holdings-today__guest {
  display: flex;
  flex-direction: column;
  gap: 32px;
}

.holdings-today__section,
.holdings-today__guest {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.holdings-today__date {
  margin-left: 0.5em;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.holdings-today__title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.4;
  /* 側欄點過來：讓開頂部的頁首與橫幅 */
  scroll-margin-top: calc(var(--app-header-height) + var(--app-banner-height, 0px) + 16px);
}

/* 沒事的區塊也是一張卡片，句子是全站的空狀態（2026-12-03，使用者：「當該區段沒有資料的時候，是不是仍把"沒有要注意的"之類的說明放進卡片中，
   讓每個區段的視覺仍是有區隔的」，同時「層級識別不可以犧牲全站的樣式共用」）。兩欄時跟同一排的表格卡片等高，句子在卡片正中 */
.holdings-today__empty {
  display: grid;
  place-items: center;
}

.holdings-today__note,
.holdings-today__disclaimer {
  margin: 0;
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.holdings-today__more {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 600;
}

/* 讀的時候卡片照上次畫好的高度（cardVars）；兩欄時用寬的那一份（下面的 @container） */
.holdings-today__wait {
  min-height: var(--digest-card-n);
}

/* 名稱會長（「範例高股息 ETF」）：折行，日期與金額不折。數字欄之間 8px（設計稿的欄距，比全站的 12px 窄）：375 寬時五個字的名稱不必折行 */
.holdings-today__name {
  white-space: normal;
}

/* 數字欄定寬（日期 3em、金額放得下「預估（元）」）、名稱拿剩下的：骨架換成資料時欄寬不跟著字變，表頭不左右移（DEV 正式建置量到 0.0022） */
.holdings-today__month :deep(.holdings-today__month-table) {
  table-layout: fixed;
  width: 100%;
}

/* 全站是 border-box：寬度連內距一起算（日期左右 8；金額左 8、右 16）。金額欄窄的時候表頭折成「預估／（元）」兩行，名稱多一點寬；
   340 起放得下一行「預估（元）」：日期 64×2＋金額 108＝236，名稱要 104（五個字 80＋內距 24）才不折行 */
.holdings-today__col-date {
  width: calc(3em + 16px);
}

.holdings-today__col-amount {
  width: calc(3em + 24px);
  white-space: normal;
}

@container holdings-today (min-width: 340px) {
  .holdings-today__col-amount {
    width: calc(5.25em + 24px);
    white-space: nowrap;
  }
}

.holdings-today__month :deep(.holdings-today__month-table) :is(th, td) {
  padding-inline: 8px;
}

.holdings-today__month :deep(.holdings-today__month-table) :is(th, td):first-child {
  padding-left: 16px;
}

.holdings-today__month :deep(.holdings-today__month-table) :is(th, td):last-child {
  padding-right: 16px;
}

.holdings-today__total > * {
  font-weight: 600;
}

.holdings-today__how {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.holdings-today__how-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding-left: 20px;
  line-height: 1.7;
  color: var(--el-text-color-regular);
}

/* 電腦版兩欄：第一排持股今天｜觀察清單，第二排明天｜這個月股利（DOM 照手機的順序；支援 reading-flow 的瀏覽器 Tab 照畫面的順序走）。
   每一塊是標題、卡片、底下一行三列的 subgrid，同一排的標題、卡片、註腳對齊、卡片等高；兩排之間 8px 的空列，加上下 12px 的間距是 32 */
@container holdings-today (min-width: 720px) {
  .holdings-today__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: repeat(3, auto) 8px repeat(3, auto);
    column-gap: 24px;
    row-gap: 12px;
    reading-flow: grid-rows;
  }

  .holdings-today__section {
    display: grid;
    grid-template-rows: subgrid;
    row-gap: 12px;
  }

  .holdings-today__section--held {
    grid-row: 1 / span 3;
    grid-column: 1;
  }

  .holdings-today__section--watch {
    grid-row: 1 / span 3;
    grid-column: 2;
  }

  .holdings-today__section--next {
    grid-row: 5 / span 3;
    grid-column: 1;
  }

  .holdings-today__section--month {
    grid-row: 5 / span 3;
    grid-column: 2;
  }

  .holdings-today__wait {
    min-height: var(--digest-card-w);
  }

  /* 事件清單同這個月股利的表格：最高 24rem、在卡片裡捲（24rem 讓 1366×768、1536×864 的筆電第一屏放得下一整排；30rem 會超出螢幕，
     框內捲動跟頁面捲動搶在一起，2026-11-30） */
  .holdings-today__grid {
    --event-list-max-height: 24rem;
  }

  /* 這個月股利同事件表：最高 24rem、在卡片裡捲，表頭貼頂、合計貼底（overflow 蓋過 SharedTable 根元素 .shared-table 的 clip） */
  .shared-table.holdings-today__month {
    max-height: 24rem;
    overflow-y: auto;
  }

  .holdings-today__month :deep(thead th) {
    position: sticky;
    top: 0;
    z-index: 2;
  }

  .holdings-today__total > * {
    position: sticky;
    bottom: 0;
    z-index: 1;
    background: var(--app-card-bg);
  }
}
</style>
