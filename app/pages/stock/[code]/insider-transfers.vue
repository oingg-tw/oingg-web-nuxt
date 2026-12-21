<script setup lang="ts">
import type { InsiderTransfers } from '~/utils/insider-transfers'

// 內部人申報轉讓（2026-11-22，數據中台 B 批第 12 項；使用者「按照建議執行」：不顯示申報人與受讓人姓名；設計
// https://claude.ai/artifact/BffXAybhLkibJSNAcRTDkz）：董監、經理人與大股東轉讓持股前的事前申報，依申報日分組、一位申報人一列，期滿沒轉讓的
// 那一列底下寫一句。只寫身分與人數，不做依人名查詢（09-13 法律研究：目的外利用違反個資法第 20 條）。沒有任何一筆就 noindex。
// 2026-12-15 起有 2013 年以來的申報：一天一張卡片改成一張表、一天一段，只列最近的。張數排在身分後面，手機不用捲就看得到
const route = useRoute()
const code = computed(() => String(route.params.code))

const TOPIC = '內部人申報轉讓'

const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)
// 申報與公司資料（普通股股數算占比）一起等它到了才換頁：頁面沒有讀取中的樣子，資料晚到不會把版面往下推
const [{ data, error, refresh }, { data: detail }] = await Promise.all([
  useFetch<InsiderTransfers>(() => `/api/cached/stocks/${code.value}/insider-transfers`, { key: () => `stock-insider-transfers-${code.value}`, query: { limit: 500 }, watch: [code], transform: recentInsiderTransfers }),
  useCompanyProfileDetail(code)
])
// 404（不在名單）是沒有資料，不是讀不到
watchLoadFailure(() => `stock-insider-transfers:${code.value}`, () => (error.value?.statusCode === 404 ? null : error.value), refresh)
const entries = computed(() => data.value?.entries ?? [])
// 伺服器算的「今天」帶到瀏覽器：今天／昨天的組名在 hydration 時不會不一樣
const today = useState('taipei-today', () => holdingsTaipeiDate())
const yesterday = computed(() => new Date(Date.parse(`${today.value}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10))
const thisYear = computed(() => today.value.slice(0, 4))
// 一年一組、日期自己一欄，同一天只寫一次（2026-12-22，使用者的表格設計）：原本一天一條分組列，底下多半只有一筆，等於每筆佔兩列
const years = computed(() => {
  const list: { year: string; rows: { entry: InsiderTransfer; day: string; weekday: string; repeated: boolean }[] }[] = []
  for (const { day, items } of insiderTransferGroups(entries.value)) {
    const [date, weekday = ''] = shortDayLabel(day).split(/(?=（)/)
    if (list.at(-1)?.year !== day.slice(0, 4)) list.push({ year: day.slice(0, 4), rows: [] })
    for (const [index, entry] of items.entries()) list.at(-1)!.rows.push({ entry, day: date!, weekday: day === today.value ? '（今天）' : day === yesterday.value ? '（昨天）' : weekday, repeated: index > 0 })
  }
  return list
})

const older = computed(() => data.value && olderInsiderTransfersText(data.value))

const answer = computed(() => insiderTransferAnswer(entries.value, detail.value?.numberOfOrdinaryShares ?? null, thisYear.value)
  ?? (data.value ? `2013 年以來查不到${stockShortName.value}的內部人申報轉讓。` : null))
const description = computed(() => clampDescription(`${stockShortName.value}（${code.value}）董監、經理人與大股東的持股轉讓事前申報：身分、轉讓方式、預定轉讓張數、轉讓前後持股與期間，資料取自公開資訊觀測站。`))

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '內部人申報轉讓：董監與大股東的持股轉讓',
  pathSuffix: '/insider-transfers',
  stock,
  description,
  sectorCode: computed(() => profile.value?.sectorCode ?? null),
  noindex: computed(() => !entries.value.length)
})

// 出處（2026-12-20）：2013 年起是公開資訊觀測站；最近的日子以兩所的開放資料為主（數據中台：上市 2026-09-30、上櫃 2026-11-12 起），照政府資料開放
// 授權條款第 1 版附件寫。提供機關照政府資料開放平臺的登記，四份都是證期局，兩所只提供 API（證交所、櫃買中心 12-20 查的；平臺編號 22813、22815、22814、22816）
const footer = {
  sources: [
    '公開資訊觀測站（MOPS）內部人持股轉讓事前申報與未轉讓申報',
    '金融監督管理委員會證券期貨局（2026）上市公司每日內部人持股轉讓事前申報表-持股轉讓日報表、上市公司每日內部人持股轉讓事前申報表-持股未轉讓日報表、上櫃公司每日內部人持股轉讓事前申報表-持股轉讓日報表、上櫃公司每日內部人持股轉讓事前申報表-持股未轉讓日報表'
  ],
  links: [{ to: 'https://data.gov.tw/license', label: '政府資料開放授權條款第 1 版', external: true }]
}
const GUIDE = [
  '公司的董事、監察人、經理人與持股超過 10% 的大股東，要轉讓持股前得先向主管機關申報，寫明轉讓方式、預定轉讓多少與期間。這一頁依申報日列出，一位申報人一列；同一次申報贈與好幾個人時合成一列，寫受讓人有幾位。',
  '只寫身分與人數，不寫申報人與受讓人的姓名。期間過了沒有轉讓的，那一列底下寫「期間內沒有轉讓」。1 張是 1,000 股。',
  '上市、上櫃與興櫃公司從 2013 年起的申報都有；平日中午過後，看得到前一個工作日的申報。申報後又變更的，只列變更後的那一筆。'
]
</script>

<template>
  <StockPageShell
    class="stock-insider-transfers-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="TOPIC"
    :breadcrumbs="breadcrumbs"
    :footer="footer"
  >
    <StockQuestionSection id="stock-insider-transfers" :question="`${stockShortName}的內部人最近申報轉讓多少？`" :answer="answer">
      <!-- 手機：方式、期間、持股變化收在第二行，不必左右捲；電腦各自一欄 -->
      <SharedTable v-if="years.length" :label="`${stockShortName}的內部人申報轉讓，依申報日`" table-class="stock-insider-transfers-page__table">
        <thead>
          <tr>
            <th scope="col">申報日</th>
            <th scope="col">身分</th>
            <th scope="col" class="seo-table__num">預定轉讓</th>
            <th scope="col" class="seo-table__num app-wide-only">持股：前 → 後</th>
            <th scope="col" class="app-wide-only">方式</th>
            <th scope="col" class="app-wide-only">轉讓期間</th>
          </tr>
        </thead>
        <tbody v-for="group in years" :key="group.year">
          <tr class="seo-table__group">
            <th colspan="6" scope="rowgroup">{{ group.year }} 年</th>
          </tr>
          <template v-for="({ entry, day, weekday, repeated }, index) in group.rows" :key="index">
            <tr>
              <th scope="row"><span :class="{ 'visually-hidden': repeated }">{{ day }}<span class="app-wide-only">{{ weekday }}</span></span></th>
              <td>{{ entry.declarantRole }}<span class="seo-table__sub app-narrow-only">{{ transferMethodText(entry) }}・<span class="stock-insider-transfers-page__whole">{{ transferPeriodText(entry) }}</span></span></td>
              <td class="seo-table__num">{{ lotsText(sharesOf(entry.plannedTransferShares)) }}<span class="seo-table__sub app-narrow-only">{{ withoutUnit(holdingChangeText(entry), ' 張') }}</span></td>
              <td class="seo-table__num app-wide-only">{{ holdingChangeText(entry) }}</td>
              <td class="app-wide-only">{{ transferMethodText(entry) }}</td>
              <td class="app-wide-only">{{ transferPeriodText(entry) }}</td>
            </tr>
            <tr v-if="untransferredText(entry)" class="seo-table__remark">
              <td colspan="6"><span class="seo-table__remark-text">{{ untransferredText(entry) }}</span></td>
            </tr>
          </template>
        </tbody>
      </SharedTable>
      <p v-if="older" class="stock-answer">{{ older }}</p>
    </StockQuestionSection>
    <template #guide>
      <StockMetricGuide id-prefix="stock-insider-transfers" :topic="TOPIC" definition-question="內部人申報轉讓是什麼？" :definition="GUIDE" />
    </template>
  </StockPageShell>
</template>

<style scoped>
/* 手機三欄剛好一行：欄與欄之間收成 12px */
@media not all and (min-width: 768px) {
  .shared-table :deep(.stock-insider-transfers-page__table tr > :not(:first-child)) {
    padding-left: 6px;
  }

  .shared-table :deep(.stock-insider-transfers-page__table tr > :not(:last-child):not([colspan])) {
    padding-right: 6px;
  }
}

/* 期間整段換行，不從中間斷（7/31～8/2） */
.stock-insider-transfers-page__whole {
  white-space: nowrap;
}
</style>
