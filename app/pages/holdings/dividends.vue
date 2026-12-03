<script setup lang="ts">
import type { HoldingDividendEvent, HoldingDividendsResult } from '~/composables/holdings/holdings-model'

// 配息日程（2026-10-17，使用者：「持股管理那邊也要加上配息日程。放配息表格」，選了「持股管理新增一頁」＋「也列過去一年領過的」）。
// 資料是業務中台的 GET /holdings/dividends（97bd1e2）：股數用除息日前一天的持股回推，所以「過去一年領過的」是當時真的持有的股數，
// 不是拿現在的股數去乘。一頁一個問句、一張表：還沒發放的在前（日期近的先），已發放的在後（新的先）。
//
// 表格不用 HoldingsSymbolTable：那是「一檔一列、可展開交易明細」，這裡一個事件一列、同一檔會出現好幾次，也沒有明細可展開。
// 金額是應收（股數 × 每股），還沒扣匯費與二代健保補充保費，實際入帳可能略少——寫在表頭與頁尾，不寫成「實領」。
useSeoMeta({ title: '配息日程', robots: 'noindex, nofollow' })

const authResolved = useAuthResolved()
const { fetchDividends, ledgerVersion } = useHoldings()
const { routeFor } = useStockSearch()

const result = ref<HoldingDividendsResult | null>(null)
const pending = ref(false)
const failed = ref(false)
// 讀不到時交給全站的讀取失敗彈窗（AppLoadFailureDialog），畫面上不再各自出訊息
watchLoadFailure('holdings-dividends', () => failed.value, () => load())

async function load() {
  pending.value = true
  failed.value = false
  result.value = await fetchDividends()
  failed.value = result.value === null
  pending.value = false
}

// 誰＋哪個帳戶（2026-10-19）：換帳戶就跟換人一樣重新載入
const { holdingsScope } = useHoldingsPortfolios()
watch([authResolved, holdingsScope, ledgerVersion], ([resolved, uid]) => {
  if (!resolved) return
  if (uid) load()
  else result.value = null
}, { immediate: true })

const companyByCode = useCompanyLookup(() => result.value?.dividends.map(event => event.symbol) ?? [])
// 公司名稱晚於配息資料到：名稱到了才畫答句、月曆與表格（同持股總覽、今日摘要），代號換成名稱時欄寬與答句的長短不再變一次
const namesReady = useCompanyNamesReady()

const STATUS_TEXT: Record<HoldingDividendEvent['payoutStatus'], string> = { paid: '已發放', awaiting_payment: '待發放', announced: '已公告', ex_rights_done: '已除權' }
// 已經發生的：該發的都發了，或只配股、已除權而且沒有配股發放日（10/20 以前的配股，見 holdings-model.ts）
const settled = (event: HoldingDividendEvent) => event.payoutStatus === 'paid' || event.payoutStatus === 'ex_rights_done'
const slashDate = (date: string) => date.replaceAll('-', '/')
// 寫法同股東月曆的 payLines（2026-12-03 方案 A，「持股配息日程也比照」）：沒標的日期是現金發放日，配股的寫「配股 日期」，同一天只寫一次。
// 這裡寫完整日期，因為表格跨兩個年度
function payTextOf(event: HoldingDividendEvent): string {
  const { paymentDate: cash, stockDividendDistributionDate: stock } = event
  if (event.exType === '權') return stock ? `配股 ${slashDate(stock)}` : '新股上市日入帳'
  if (!cash) return stock ? `配股 ${slashDate(stock)}` : '待更新'
  return stock && stock !== cash ? `${slashDate(cash)}、配股 ${slashDate(stock)}` : slashDate(cash)
}
const money = (amount: number) => `${groupThousands(String(Math.round(amount)))} 元`
const cashWord = (symbol: string) => (symbol.startsWith('00') ? '每單位配息' : '現金')

// 還沒發放的（已公告、待發放）在前、依除息日由近到遠；已發放的在後、由新到舊
const events = computed(() => {
  const list = result.value?.dividends ?? []
  const upcoming = list.filter(event => !settled(event)).sort((a, b) => a.exDate.localeCompare(b.exDate))
  const paid = list.filter(settled).sort((a, b) => b.exDate.localeCompare(a.exDate))
  return [...upcoming, ...paid].map((event) => {
    const entry = companyByCode.value.get(event.symbol)
    const name = entry?.name ?? event.symbol
    return {
      ...event,
      key: `${event.symbol}-${event.exDate}-${event.exType}`,
      name,
      link: entry ? routeFor(entry) : securityPath(event.symbol),
      // 不分除息、除權、除權息（方案 A）：日期就好，拿到什麼看「配發」那一格
      exText: slashDate(event.exDate),
      // paymentDate 只代表現金（2026-10-17「世紀 除權 未公布? 可是我都拿到了」）。配股的發放日 2026-10-20 起才有
      //（stockDividendDistributionDate，之前的配股沒有）：有就寫日期，沒有的只配股照舊寫入帳時點
      payText: payTextOf(event),
      // 拿到什麼，同股東月曆：「現金 5 元＋每張配股 25 股」（現金最多四位小數，上游浮點數帶雜訊，2330 是 7.00000137；ETF 寫每單位配息）
      perShareText: [
        event.cashDividend ? `${cashWord(event.symbol)} ${perShareText(event.cashDividend)} 元` : event.cashDividend === null && event.exType !== '權' ? `${cashWord(event.symbol)}待公告` : null,
        event.stockDividendRatio ? `每張配股 ${sharesPerLotText(event.stockDividendRatio)} 股` : null
      ].filter(Boolean).join('＋') || '－',
      sharesText: `${groupThousands(event.sharesHeld)} 股${event.sharesHeldIsEstimate ? '（目前持股）' : ''}`,
      amountText: [
        event.cashAmount !== null ? money(event.cashAmount) : null,
        event.stockShares !== null ? `${groupThousands(event.stockShares)} 股` : null
      ].filter(Boolean).join('＋') || '－'
    }
  })
})

// 骨架畫幾列＝上次看到的筆數（useLayoutHint）；0＝上次沒有任何配息，讀的時候就不畫月曆與表格
const eventCountHint = useLayoutHint('holdings-dividends-rows', 5)
watch(events, (list) => {
  if (result.value) eventCountHint.value = list.length
})

// 表頭不左右移（2026-12-03，DEV 量到 1440 寬 0.0031）：表格是自動欄寬，每一欄照它最寬的內容分寬度，骨架的範例字跟真的內容不一樣寬，
// 資料一到每一欄的左緣都往旁邊滑。記下每一欄上次最寬的內容（cookie，伺服器讀得到），骨架的每一格照它畫，欄寬就跟資料到了一樣；
// 第一次來照範例字，可能動一次。範例字依序是股票、除權息日、發放日、配發、股數、應收、狀態
const SKELETON_CELLS = ['台積電 2330', '2026/11/05', '2026/12/02', '現金 5 元', '1,000 股', '5,000 元', '待發放']
const columnWidthHint = useCookie<number[] | null>('layout-hint-holdings-dividends-columns', { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
const skeletonWidths = computed(() => {
  const widths = columnWidthHint.value
  return Array.isArray(widths) && widths.length === SKELETON_CELLS.length && widths.every(width => Number.isFinite(width) && width > 0 && width < 2000) ? widths : null
})
const rowsBody = ref<HTMLTableSectionElement | null>(null)
watch([rowsBody, events], ([body]) => {
  if (!body?.rows.length) return
  const contentWidth = (cell: Element) => {
    const range = document.createRange()
    range.selectNodeContents(cell)
    return range.getBoundingClientRect().width
  }
  const widths = SKELETON_CELLS.map((_, column) => Math.round(Math.max(...[...body.rows].map(row => contentWidth(row.cells[column]!))) * 10) / 10)
  if (widths.join() !== columnWidthHint.value?.join()) columnWidthHint.value = widths
}, { flush: 'post' })

// 答句：接下來幾筆、最近的是哪一筆；過去一年發放了幾筆、合計多少。只陳述數字
const answer = computed(() => {
  if (!result.value) return null
  const upcoming = events.value.filter(event => !settled(event))
  const paid = events.value.filter(event => event.payoutStatus === 'paid')
  const next = upcoming[0]
  const nextText = next
    ? `接下來 ${upcoming.length} 筆，最近的是 ${next.exText.slice(5)} 除權息的${next.name}${next.cashAmount !== null ? `，應收 ${money(next.cashAmount)}` : ''}`
    : '目前沒有已公告、還沒發放的配息'
  const paidTotal = paid.reduce((sum, event) => sum + (event.cashAmount ?? 0), 0)
  // 有配股發放日的配股（2026-10-20 起）發了也算 paid，股數一起說
  const paidShares = paid.reduce((sum, event) => sum + (event.stockShares ?? 0), 0)
  const paidText = paid.length ? `過去一年發放 ${paid.length} 筆，現金合計應收 ${money(paidTotal)}${paidShares ? `、配股 ${groupThousands(paidShares)} 股` : ''}` : '過去一年沒有發放的配息'
  // 只配股、已除權的：股數另外說（沒有現金，入帳日上游沒有）
  const exRights = events.value.filter(event => event.payoutStatus === 'ex_rights_done')
  const exRightsShares = exRights.reduce((sum, event) => sum + (event.stockShares ?? 0), 0)
  const exRightsText = exRights.length ? `；另有 ${exRights.length} 筆已除權配股，共 ${groupThousands(exRightsShares)} 股` : ''
  return `${nextText}；${paidText}${exRightsText}。`
})
// 骨架的答句跟上次一樣長（useLineHint）：固定一句範例字的話，答句長短不同，手機上多或少一行，月曆與表格在資料到的那一刻上下移
//（2026-11-11 正式建置 375 寬量到 0.0193）。第一次來照上次有沒有配息挑一句
const { sample: answerSample, remember: rememberAnswer } = useLineHint('holdings-dividends-answer')
watch([answer, namesReady], ([text, ready]) => {
  if (text && ready) rememberAnswer(text)
})
</script>

<template>
  <HoldingsPageShell title="配息日程" guest-title="登入後查看你的配息日程" guest-text="持股與交易資料存在你的帳號裡，只有你看得到。" :pending="(pending && !result) || !namesReady">
    <template #default="{ loading }">
      <!-- 讀的時候問句、月曆（這個月、空的）、表頭、註腳照畫，答句與表格的列是骨架（2026-10-20）。月曆的格子有最小高度，
           事件標籤放進去不變高。上次沒有任何配息時（列數提示是 0）不畫月曆與表格，跟資料到了一樣 -->
      <section aria-labelledby="dividends-title" :aria-busy="loading">
        <h2 id="dividends-title" class="dividends-page__section-title">接下來與過去一年的配息有哪些？</h2>
        <!-- 讀不到：彈窗會說明並自動重讀 -->
        <template v-if="failed" />
        <template v-else-if="loading || result">
          <p class="dividends-page__answer">
            <!-- 範例字跟上次的答句一樣長；第一次來照上次有沒有配息挑一句：沒有配息的那句短很多，手機上少一行 -->
            <span v-if="loading" class="app-skeleton app-skeleton--flow" aria-hidden="true">{{ answerSample || (eventCountHint ? '接下來 2 筆，最近的是 11/05 除權息的台積電，應收 5,000 元；過去一年發放 6 筆，現金合計應收 34,934 元。' : '目前沒有已公告、還沒發放的配息；過去一年沒有發放的配息。') }}</span>
            <template v-else>{{ answer }}</template>
          </p>
          <!-- 月曆在上、表格在下（2026-10-19 使用者：「要先呈現配息月曆，下半部才會是表格」） -->
          <HoldingsDividendCalendar v-if="loading ? eventCountHint > 0 : events.length" :events="loading ? [] : events" :as-of="result?.asOf ?? holdingsTaipeiDate()" class="dividends-page__calendar" />
          <SharedTable v-if="loading ? eventCountHint > 0 : events.length" label="持股的配息日程" caption="持股的配息日程：還沒發放的在前、已發放的在後" table-class="dividends-page__table" :ssr="false">
            <thead>
              <tr>
                <th scope="col">股票</th>
                <th scope="col">除權息日</th>
                <th scope="col">發放日</th>
                <th scope="col">配發</th>
                <th scope="col">股數</th>
                <th scope="col">應收</th>
                <th scope="col">狀態</th>
              </tr>
            </thead>
            <tbody v-if="loading" aria-hidden="true">
              <tr v-for="index in eventCountHint" :key="index">
                <component :is="column ? 'td' : 'th'" v-for="(sample, column) in SKELETON_CELLS" :key="column" :scope="column ? undefined : 'row'" :class="{ 'seo-table__num': column === 4 || column === 5 }">
                  <span v-if="skeletonWidths" class="app-skeleton app-skeleton--inline" :style="{ width: `${skeletonWidths[column]}px` }" />
                  <span v-else class="app-skeleton app-skeleton--flow">{{ sample }}</span>
                </component>
              </tr>
            </tbody>
            <tbody v-else ref="rowsBody">
              <tr v-for="event in events" :key="event.key">
                <th scope="row">
                  <NuxtLink :to="event.link">{{ event.name }}</NuxtLink>
                  <span class="dividends-page__code">{{ event.symbol }}</span>
                </th>
                <td>{{ event.exText }}</td>
                <td>{{ event.payText }}</td>
                <td>{{ event.perShareText }}</td>
                <td class="seo-table__num">{{ event.sharesText }}</td>
                <td class="seo-table__num">{{ event.amountText }}</td>
                <td>{{ STATUS_TEXT[event.payoutStatus] }}</td>
              </tr>
            </tbody>
          </SharedTable>
          <p class="dividends-page__footnote">
            除息是發現金，除權是配股，同一天兩個都有叫除權息。股數是除權息日前一天收盤時的持股；還沒除權息的用目前持股估算。應收是股數乘以每股金額，還沒扣匯費與二代健保補充保費，實際入帳可能略少。
            配股無條件捨去到整股，不足一股的部分通常依面額折發現金，這裡沒有算進去；配股在新股上市（上櫃）買賣日入帳：2026 年 10 月 20 日以後公告的配股有發放日，之前的沒有資料，只標「已除權」。
          </p>
        </template>
      </section>
    </template>
  </HoldingsPageShell>
</template>

<style scoped>
.dividends-page__section-title {
  font-size: 1.125rem;
  font-weight: 600;
  margin: 0 0 12px;
}

.dividends-page__answer {
  margin: 0 0 16px;
}

.dividends-page__calendar {
  margin-bottom: 24px;
}

.dividends-page__code {
  margin-left: 6px;
  color: var(--el-text-color-regular);
  font-variant-numeric: tabular-nums;
}

.dividends-page__table th[scope='row'] {
  white-space: nowrap;
}

.dividends-page__footnote {
  margin: 16px 0 0;
  color: var(--el-text-color-regular);
}
</style>
