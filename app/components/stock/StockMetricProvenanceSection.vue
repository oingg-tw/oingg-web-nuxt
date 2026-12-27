<script setup lang="ts">
import type { MetricProvenanceEntry, MetricProvenanceResponse } from '#shared/types/metric-provenance'
// 「X 是怎麼算出來的？」那一張計算依據表，2026-10-01 從當時的徽章頁抽出來共用
// （「eps 沒有怎麼算出來的稽核表格又是為什麼? 都補上好嗎?」）。
//
// 抽出來而不是在指標模板再寫一份：那張表的三個細節都是踩過坑才長成現在這樣的（見下面的註解），
// 複製一份等於把那三個坑也複製一份。現在兩個模板共用同一份。
//
// GET /stocks/{symbol}/metric-provenance?metricCode= 對任何 metricCode 都有回應（實測 eps 5 列、
// 負債比率 2 列、存貨週轉天數 5 列且帶 methodologyNote），所以指標頁不需要另外的欄位或端點。
const props = defineProps<{
  symbol: string
  shortName: string
  topic: string
  provenance: MetricProvenanceResponse | null
  // 這一頁在「是多少」那一段講的那個數字，拿來對帳：溯源表描述的若不是同一個數字，整段不渲染。
  // null（無法計算、不適用）也不渲染：沒有數字可以對帳，而上游的溯源可能是別一期或別種期別的（2026-12-02，3644 年度股利保障倍數
  // 無法計算，表格卻列出近四季 2026 Q3 的輸入、結果寫「無法計算｜2026 Q3（年度）」）。原本 null 就不對帳、照畫，是給徽章頁的，徽章頁 11-26 拿掉了
  expectedValue?: number | null
  // 表的最後一列「這些數字算出來的結果」：頁面上講的那個數字與它的期別（單季／近四季…），跟 expectedValue 同時給（2026-10-23，使用者：
  //「要標清楚 到底是單季還是近四季 數字 與 稽核 要真實可靠」）。對帳不過整段不渲染，所以這一列不會跟上面的數字矛盾
  // period：頁面講的那一期（2025 年、2026 Q3）。N 年期的溯源掛在最新一季，照它寫會變成「2026 年」，跟答句的 2025 年對不上（2026-12-22）
  result?: { value: string; basis: string; period: string } | null
  // 表格上面的那一句，只有頁面上方的數字跟這張表算的不是同一個時才需要（河流圖三頁，StockMetricDetailPage）。原本是在來源裡找「收盤價」、
  // 把那一格再念一次，沒有說兩個數字為什麼不同（2026-12-16）
  answer?: string | null
  // 這個數字的說明（換了會計準則、比較的那一季沒有重編）：歷年表列的是另一種期別時才給，不然上面那張表已經寫了（2026-12-28）
  note?: string | null
}>()

// 對帳（2026-10-01）。analysis-ts 通知約 25 支指標的溯源數值跟指標本身還有落差，平均分母類最明顯，
// 正在修。我自己量了 41 個帶期別的指標頁（以各頁自己的期別比，不是一律 TTM）：34 支相符、**7 支不符**
// ——存貨週轉天數差 16.03、應收 9.33、應付 3.99、營業週期 25.36、現金循環週期 21.37、
// 資本支出占營收 5.46、研發密集度 0.31（2026-10-01，2330）。
//
// 那 7 頁上「X 是怎麼算出來的？」描述的不是「X 是多少？」講的那個數字，而讀者會拿表格去驗算。
// 一段自己跟自己矛盾的稽核表比沒有稽核表糟，所以對不起來就不渲染。
//
// 門檻用誤差預算推導、不是用觀測值挑的：兩個數字是同一個量、各自獨立四捨五入到小數兩位（±0.005），
// 合計 ±0.01，取 0.02 留一倍餘裕；大數值那一端小數兩位不是限制因素，所以再給 0.2% 的相對門檻。
// 實測這條線把 0.31 跟 0.01 乾淨分開。
//
// 這是**通則不是那 7 支的名單**：上游修好就自己恢復，而未來任何一支出現同樣的問題也會被擋住。
const reconciles = computed(() => {
  const expected = props.expectedValue
  const actual = props.provenance?.value
  if (expected == null) return false
  if (actual == null) return true
  return Math.abs(actual - expected) <= Math.max(0.02, Math.abs(expected) * 0.002)
})

const label = computed(() => `${props.shortName} ${props.symbol} 的${props.topic}計算依據`)
// 年度的溯源（2026-12-02 起年度頁拿年度的）：資料裡的期別是 Q4，照寫會變成「2025 Q4」，跟歷史表一樣只寫年
const annual = computed(() => !!props.provenance?.timeframe && isAnnualTimeframe(props.provenance.timeframe))
const quarterOf = (fiscalQuarter: number | null) => (annual.value ? null : fiscalQuarter)
const groups = computed(() => provenanceGroups(props.provenance?.entries ?? [], annual.value))
// 名稱裡已經寫了哪一年的（2025 年年報、2025 年度宣告的現金股利），底下不再寫一次期別
const periodUnder = (item: MetricProvenanceEntry) => (item.fiscalYear === null || /\d{3,4} 年/.test(item.role) ? '' : formatProvenancePeriod(item.fiscalYear, quarterOf(item.fiscalQuarter)))
</script>

<template>
  <StockQuestionSection v-if="provenance?.entries.length && reconciles" id="stock-metric-provenance" :question="`${topic}是怎麼算出來的？`" :answer="answer">
    <!-- data-ssr-table="audit"：計算依據是審計（2026-10-14 使用者：「審計功能要保留」），不算在一圖一表的「表」裡 -->
    <!-- 數值緊跟在名稱後面、名稱與來源換行（2026-10-23）：原本數值是最後一欄，來源一長就被擠到卡片外，要左右捲才看得到。會計期別 2026-12-22 不再
         自己一欄：同一個項目的好幾期收成一組、底下只寫季別（provenanceGroups），單獨一列的寫在名稱底下 -->
    <SharedTable :label="label" ssr="audit" table-class="stock-provenance__table">
      <thead>
        <tr>
          <th scope="col">用到的數字</th>
          <th scope="col" class="seo-table__num">數值</th>
          <th scope="col">來源</th>
        </tr>
      </thead>
      <tbody>
        <template v-for="(group, groupIndex) in groups" :key="groupIndex">
          <tr v-if="group.topic" class="seo-table__group"><th scope="rowgroup" colspan="3">{{ group.topic }}</th></tr>
          <tr v-for="({ item, label: rowLabel }, index) in group.rows" :key="index">
            <th scope="row" :class="group.topic ? 'seo-table__inner' : 'seo-table__text'">
              <button v-if="opensStatement(item)" type="button" class="stock-provenance__link" @click="openProvenanceEntry(item, opensFullYear(item, annual))">
                {{ rowLabel }}
              </button>
              <template v-else>{{ rowLabel }}</template>
              <span v-if="!group.topic && periodUnder(item)" class="seo-table__sub">{{ periodUnder(item) }}</span>
            </th>
            <td class="seo-table__num">{{ formatProvenanceValue(item) }}</td>
            <td class="seo-table__text">{{ provenanceSourceText(item) }}</td>
          </tr>
        </template>
        <tr v-if="result" class="seo-table__result">
          <th scope="row" class="seo-table__text">
            {{ topic }}<span class="seo-table__sub">{{ result.period }}（{{ result.basis }}）</span>
          </th>
          <td class="seo-table__num">{{ result.value }}</td>
          <td class="seo-table__text">由以上數字計算</td>
        </tr>
      </tbody>
    </SharedTable>
    <p v-if="provenance.methodologyNote" class="stock-answer">{{ provenance.methodologyNote }}</p>
    <p v-if="note" class="stock-answer">{{ note }}</p>
    <slot />
  </StockQuestionSection>
</template>

<style scoped>
/* 真的 <button>，不是看起來可以按的 div——它會跳到財報三表的那一列，是一個動作不是一個連結。
   樣式照搬徽章頁原本那一條（2026-10-01 抽成共用元件時一起搬過來），`font: inherit` 讓它跟同一格
   的純文字列對齊：同一欄裡有的列可跳、有的不可跳，字體一變就看起來像兩種資料。 */
.stock-provenance__link {
  padding: 0;
  border: none;
  background: transparent;
  font: inherit;
  text-align: inherit;
  color: var(--el-color-primary-dark-2);
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
</style>
