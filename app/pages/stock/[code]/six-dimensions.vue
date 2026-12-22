<script setup lang="ts">
import type { RadarBreakdown } from '~/utils/six-dimensions'

// 六面向（2026-11-27，使用者：「設計一個個股 卡片 / 頁面 應用到雷達圖。跟數據中台核對計算方式。」；設計圖
// https://claude.ai/artifact/FWP3mJfa44md4csrM31MAb）：一家公司在成長動能、價格趨勢、體質改善、財務安全、股東回饋、估值倍數六件事上（2026-12-04 拿掉
// 價值比率、12-10 加估值倍數），各排在上市櫃公司的哪個位置。第一段是雷達圖加六列的表，第二段把每個面向的組成指標攤開（這家公司的數字與它的百分位），
// 讀者看得出數字怎麼來。
// 合規（使用者同日）：畫這個不算評等，「因為我沒給買進賣出持有與價位建議」。所以文字只寫位置，不寫強弱好壞、不寫回測報酬；
// 總分 2026-12-01 起有（使用者要的，見 six-dimensions.ts 的 profileTotal；之前「不出總分」是使用者在數據中台的決定），12-05 中午拿掉、同日晚上放回。
// 數字全部是數據中台算好的（radar-breakdown），算法見 app/utils/six-dimensions.ts 開頭
const route = useRoute()
const code = computed(() => String(route.params.code))

// 畫面上叫「個股輪廓」（2026-11-29，使用者：「六面向名稱有點爛，請改改」，選「個股輪廓」）：雷達圖的形狀就是這檔股票在六個面向上的輪廓。
// 網址、程式裡的名字（six-dimensions）照舊，舊連結不會壞
const TOPIC = '個股輪廓'

const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)
// 六面向與型錄（組成指標的名稱、單位、選項）一起等到了才換頁：頁面沒有讀取中的樣子，資料晚到不會把版面往下推
const [{ data, error, refresh }, { data: filterSchema }] = await Promise.all([
  useFetch<RadarBreakdown>(() => `/api/cached/stocks/${code.value}/radar-breakdown`, { key: () => `stock-six-dimensions-${code.value}`, watch: [code] }),
  useFilterSchema()
])
// 404（興櫃、不在母體）是沒有資料，不是讀不到。讀不到的時候畫面不說「目前沒有」，交給全站的讀取失敗提示（它會自動重讀）：
// 數據中台改了面向的定義、那一批還沒重算完時會回 503（經業務中台是 502，2026-11-27 起；之前是把舊的值配上新的組成名稱）
const failure = computed(() => (error.value && error.value.statusCode !== 404 ? error.value : null))
watchLoadFailure(() => `stock-six-dimensions:${code.value}`, () => failure.value, refresh)

const axes = computed(() => sixDimensionAxes(data.value))
const hasAny = computed(() => axes.value.some(axis => axis.value !== null))
const asOf = computed(() => data.value?.asOf ?? null)
const emerging = computed(() => profile.value?.market === 'rotc')
const total = computed(() => profileTotal(data.value))
// 上游還沒帶總分那一格的快照（舊的）不畫總分那一列，不寫成「有面向算不出來」
const hasTotal = computed(() => !!data.value?.total)

const answer = computed(() => {
  if (emerging.value) return '個股輪廓只算上市櫃公司，興櫃公司不在比較範圍裡。'
  if (failure.value) return ''
  if (!data.value) return `目前沒有${stockShortName.value}的個股輪廓資料。`
  // 六個都算不出來：原因每個面向不一定一樣（產業不適用、歷史不夠長、不到一半有值），寫在下面的表
  return sixDimensionsAnswer(axes.value, asOf.value, total.value.value) ?? `${stockShortName.value}的${PROFILE_AXES_TEXT}目前都算不出來，各自的原因在下面的表。`
})

// 第二段：每個面向的組成指標。名稱、單位、選項（均線排列）照型錄；有好幾種期別的才寫期別（只有一種的寫了也沒有資訊）。
// 型錄還不認得的指標不畫那一列（明細比型錄早到的那段時間會這樣，2026-11-27 本機就是）：畫面不印欄位代號。
// 改讀別支的（估值倍數，企業價值 ≤ 0 時，2026-12-10）數字是那一支的，名稱、單位與連結也照它
const categories = computed(() => filterSchema.value?.categories ?? [])
const cellPath = useMetricCellPath(categories)
const groups = computed(() => axes.value.map(axis => ({
  axis,
  scope: sixDimensionScopeText(axis),
  rows: axis.components.flatMap((component) => {
    const fieldId = component.substituteFieldId ?? component.fieldId
    const found = locateFieldInSchema(categories.value, fieldId)
    if (!found) return []
    return [{
      key: component.fieldId,
      name: metricDisplayName(found.metric),
      period: found.metric.fields.length > 1 ? formatPeriodLabel(found.field.period) : null,
      to: cellPath(code.value, fieldId),
      value: component.value === null ? nullReasonShortText(component.nullReason) : formatScreenerValue(component.value, found.metric.unit, fieldId, found.metric.options),
      // 整數，跟圖、答句、上面面向那張表一樣（2026-11-29 電腦版方案 1）。null 是沒用在排名
      percentile: component.percentile === null ? '－' : percentileLabel(component.percentile),
      lowerIsHigher: component.order === 'asc'
    }]
  })
})))
// 每個面向有幾個指標照資料寫（不是照畫出來的列數：型錄晚到時少畫的那幾列還是算）。不適用的面向沒有組成（sixDimensionAxes），不算進來：
// 金融保險業只剩成長動能、價格趨勢、股東回饋，寫「3 到 4 個」
const componentsAnswer = computed(() => {
  const counts = axes.value.map(axis => axis.components.length).filter(Boolean)
  const [min, max] = [Math.min(...counts), Math.max(...counts)]
  const count = !counts.length ? '幾' : min === max ? ` ${min} ` : ` ${min} 到 ${max} `
  return `每個面向由${count}個指標組成。下表是${stockShortName.value}這些指標的數字，以及每個數字在比較對象裡的位置。`
})
// 段落最後一句：哪些指標是數字越低、百分位越高（照 order），每個面向跟誰比（照 scope）。都從資料來，組成改了這一句跟著改
const closingNote = computed(() => {
  const lowerIsHigher = [...new Set(groups.value.flatMap(group => group.rows.filter(row => row.lowerIsHigher).map(row => row.name)))]
  return `${lowerIsHigher.length ? `${lowerIsHigher.join('、')}是數字越低、百分位越高。` : ''}${sixDimensionScopeNote(axes.value)}`
})
// 面向的名稱只寫在 six-dimensions.ts（2026-11-27「價值」改叫「價值型」時，這一頁還有兩句各抄了一份）；跟著實際畫的軸走，面向增減了也對
const axisNames = computed(() => axes.value.map(axis => axis.label).join('、'))
const description = computed(() => clampDescription(`${stockShortName.value}（${code.value}）的個股輪廓：整體與${axisNames.value}各自在上市櫃公司裡的百分位，以及每個面向由哪些指標組成。`))

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  // 標題至多 32 字（check-stock-pages）：面向的名稱寫在 description，標題只寫這一頁有什麼
  titleKeywords: '個股輪廓雷達圖與組成指標',
  pathSuffix: '/six-dimensions',
  stock,
  description,
  sectorCode: computed(() => profile.value?.sectorCode ?? null),
  noindex: computed(() => !hasAny.value)
})

const footer = computed(() => ({
  sources: ['公開資訊觀測站、臺灣證券交易所、證券櫃檯買賣中心的公開資料（百分位由本站計算）'],
  freshness: asOf.value ? `資料日期 ${asOf.value}` : null,
  disclaimer: '百分位是統計上的位置，不代表本站對此個股之評等或投資建議。'
}))
const guide = computed(() => [
  `個股輪廓把一家公司放進全部上市櫃公司裡，看它在${PROFILE_AXES_TEXT}上各排在哪裡：${axisNames.value}。每個面向取幾個指標，各自換成百分位之後平均，再換成全體的百分位。`,
  // 估值倍數的方向跟名稱相反（2026-12-10，使用者選這個名稱時知道），句子照數據中台型錄說明的第一句。企業價值 ≤ 0 時（2026-12-21 新組成起，數據中台）：
  // 企業價值營收比照舊改讀股價營收比（明細帶 substituteFieldId）；營業現金流那一項換成「在最高 1/5 連續 6 個月」，改用股價營業現金流比排是在指標裡面做的，明細不帶
  '估值倍數是倍數越低、百分位越高（百分位高代表倍數低，跟名稱的方向相反）。企業價值是 0 或負數的公司，企業價值營收比改用股價營收比；「企業價值對營業現金流比在最高 1/5 連續 6 個月」那一項，改用股價營業現金流比來排。',
  // 各面向等權（2026-12-08，使用者：「個股輪廓已經可以按照個別指標去篩選了 所以可以把 個股輪廓總分改回為每軸權重鈞等了」；數據中台
  // formulaVersion 3。12-04～12-07 是迴歸係數）；12-10 加估值倍數後六個各占 1/6（formulaVersion 6）
  `百分位是位置：0 是最低、100 是最高，同分的公司排在同一個位置。整體百分位是${PROFILE_AXES_TEXT}平均（各占 1/${SIX_DIMENSIONS.length}）之後，再換成在全體裡的百分位；${PROFILE_AXES_TEXT}都有值才算，所以金融保險業與用異業合併格式申報的公司沒有這一格。`,
  '一個面向的組成指標不到一半有值（剛掛牌、歷史資料還不夠長的也算）時，這個面向算不出來，圖上那一個軸不連線。金融保險業，以及用異業合併格式申報財報的公司，只看其中幾個面向：圖上只畫這幾個，其餘在表格寫「不適用」。興櫃公司不在比較範圍裡。',
  '百分位只跟同一天的上市櫃公司相比，不代表股價之後的漲跌。'
])
</script>

<template>
  <StockPageShell
    class="stock-six-dimensions-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="TOPIC"
    :breadcrumbs="breadcrumbs"
    :footer="footer"
  >
    <StockQuestionSection id="stock-six-dimensions" :question="`${stockShortName}在${PROFILE_AXES_TEXT}各排在哪裡？`" :answer="answer">
      <div v-if="data" class="stock-six-dimensions-page__overview">
        <div class="stock-six-dimensions-page__overview-grid">
          <SharedChartCard v-if="hasAny">
            <SharedChartLegend :groups="SIX_DIMENSIONS_LEGEND" />
            <StockSixDimensionsRadar :axes="axes" :label="sixDimensionsAriaLabel(stockShortName, axes)" />
          </SharedChartCard>
          <!-- 位置的表頭是 0／50／100 的刻度，對齊底下的橫條；「位置」只給報讀 -->
          <SharedTable :label="`${stockShortName}${PROFILE_AXES_TEXT}的百分位${asOf ? `（${asOf}）` : ''}`" table-class="stock-six-dimensions-page__axes" :scrollable="false">
            <thead>
              <tr>
                <th scope="col">面向</th>
                <th scope="col" class="seo-table__num">百分位</th>
                <th scope="col" class="stock-six-dimensions-page__position"><span class="visually-hidden">位置</span><span class="stock-six-dimensions-page__scale" aria-hidden="true"><span>0</span><span>50</span><span>100</span></span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="axis in axes" :key="axis.code">
                <th scope="row">{{ axis.label }}</th>
                <td class="seo-table__num">{{ percentileLabel(axis.value, axis.nullReason) }}</td>
                <td class="stock-six-dimensions-page__position">
                  <span v-if="axis.value !== null" class="stock-six-dimensions-page__track app-data-mark" aria-hidden="true"><span :style="{ width: `${axis.value}%` }" /></span>
                  <template v-else>{{ sixDimensionNullText(axis.nullReason) }}</template>
                </td>
              </tr>
              <!-- 整體（2026-12-01 起，12-08 前叫總分）：各面向平均後再排一次的百分位。放在最後一列、字加粗，同全站表格的合計列 -->
              <tr v-if="hasTotal" class="stock-six-dimensions-page__total">
                <th scope="row">整體</th>
                <td class="seo-table__num">{{ percentileLabel(total.value, total.nullReason) }}</td>
                <td class="stock-six-dimensions-page__position">
                  <span v-if="total.value !== null" class="stock-six-dimensions-page__track app-data-mark" aria-hidden="true"><span :style="{ width: `${total.value}%` }" /></span>
                  <template v-else>{{ profileTotalNullText(total.nullReason) }}</template>
                </td>
              </tr>
            </tbody>
          </SharedTable>
        </div>
      </div>
    </StockQuestionSection>
    <StockQuestionSection
      v-if="data"
      id="stock-six-dimensions-components"
      class="stock-six-dimensions-page__components-section"
      question="每個面向看的是哪些數字？"
      :answer="componentsAnswer"
    >
      <SharedTable :label="`${PROFILE_AXES_TEXT}的組成指標、${stockShortName}的數字與百分位`" table-class="stock-six-dimensions-page__components">
        <thead>
          <tr>
            <th scope="col">指標</th>
            <th scope="col" class="seo-table__num">數字</th>
            <th scope="col" class="seo-table__num">百分位</th>
          </tr>
        </thead>
        <tbody v-for="{ axis, scope, rows } in groups" :key="axis.code">
          <tr class="seo-table__group">
            <th colspan="3" scope="rowgroup">
              {{ axis.label }}<template v-if="scope">（{{ scope }}）</template>
              <span class="stock-six-dimensions-page__group-value">{{ axis.value === null ? `${sixDimensionMissingLabel(axis.nullReason)}${sixDimensionNullText(axis.nullReason) ? `：${sixDimensionNullText(axis.nullReason)}` : ''}` : percentileLabel(axis.value) }}</span>
            </th>
          </tr>
          <tr v-for="row in rows" :key="row.key">
            <th scope="row" class="stock-six-dimensions-page__name">
              <NuxtLink v-if="row.to" :to="row.to" class="seo-table__link">{{ row.name }}</NuxtLink><template v-else>{{ row.name }}</template><template v-if="row.period">（{{ row.period }}）</template>
            </th>
            <td class="seo-table__num">{{ row.value }}</td>
            <td class="seo-table__num">{{ row.percentile }}</td>
          </tr>
        </tbody>
      </SharedTable>
      <p v-if="closingNote" class="hub-answer">{{ closingNote }}</p>
    </StockQuestionSection>
    <template #guide>
      <StockMetricGuide id-prefix="stock-six-dimensions" :topic="TOPIC" definition-question="個股輪廓是什麼？" :definition="guide" />
    </template>
  </StockPageShell>
</template>

<style scoped>
/* 雷達圖與面向的表：窄的時候上下疊（手機的基本樣子），這一塊寬到 720px 以上才並排。720 是全站表格換版面的那個數字，
   一半 352px 放得下圖（軸名 64＋圖 208＋軸名 64，加卡片內距）與三欄的表 */
.stock-six-dimensions-page__overview {
  container-type: inline-size;
}

/* minmax(0, 1fr)：格子可以比表格的最小寬度窄（表格在自己的卡片裡捲），不然表格會把整塊連同雷達圖撐出畫面 */
.stock-six-dimensions-page__overview-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
}

/* 電腦版方案 1（2026-11-29，使用者：「six-dimensions 在六個面向各排在哪裡 在電腦版也可以設計下嗎? 也是看起來歪歪的」，選「方案1等高」；
   設計圖 https://claude.ai/artifact/TeSqpyrgKn1qbbMqVQjqwJ）：原本對半分、各自照內容高，圖 418、表 302，表的下緣懸空。改成左窄右寬、
   兩張一樣高（表格的列平均撐開）。圖卡至少 384px：扣掉內距 352，軸名才放得回圖的兩旁 */
@container (min-width: 720px) {
  .stock-six-dimensions-page__overview-grid {
    grid-template-columns: minmax(384px, 5fr) minmax(0, 7fr);
  }

  /* 圖卡自己帶 16px 的下邊距（SharedChartCard），並排時會算進這一列，表格卡片就比圖卡高 16px */
  .stock-six-dimensions-page__overview-grid > .shared-chart-card {
    margin-bottom: 0;
  }

  :deep(.stock-six-dimensions-page__axes) {
    height: 100%;
  }
}

/* 位置的表頭：0、50、100 三格，50 正對橫條中間那條虛線（中間一格置中，兩旁等寬） */
.stock-six-dimensions-page__scale {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  font-size: 0.75rem;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.stock-six-dimensions-page__scale > :last-child {
  text-align: right;
}

/* 位置那一欄的橫條：0 到 100，中間一條虛線是 50。只是輔助，數字在前一欄；寬度跟著欄（原本最寬 180px，對半分的時候看不太出差別） */
.stock-six-dimensions-page__track {
  position: relative;
  display: block;
  min-width: 4rem;
  height: 10px;
  border-radius: 5px;
  background: var(--app-track-bg);
}

.stock-six-dimensions-page__track > span {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: 5px;
  background: var(--el-color-primary);
}

.stock-six-dimensions-page__track::after {
  content: '';
  position: absolute;
  left: 50%;
  top: -4px;
  bottom: -4px;
  border-left: 2px dashed var(--el-text-color-secondary);
}

.stock-six-dimensions-page__total > * {
  font-weight: 600;
}

/* 算不出來的原因寫在位置那一欄與分組列，句子可以折行（表格的格子預設不折）；這一欄吃掉剩下的寬度，面向與百分位照內容寬 */
.stock-six-dimensions-page__position {
  width: 100%;
  white-space: normal;
}

:deep(.stock-six-dimensions-page__components) .seo-table__group > th {
  white-space: normal;
}

/* 沒有組成列的面向（不適用的三個）分組列是那一段唯一的一列，全站「最後一列不畫底線」會把它的線拿掉，三個連在一起就分不開。
   最後一個面向除外：卡片的框就是底 */
:deep(.stock-six-dimensions-page__components) tbody:not(:last-child) > .seo-table__group > th {
  border-bottom: 1px solid var(--app-divider);
}

.stock-six-dimensions-page__group-value {
  margin-left: 8px;
  font-variant-numeric: tabular-nums;
}

/* 指標欄吃掉剩下的寬度、可以折行，數字欄照內容寬 */
:deep(.stock-six-dimensions-page__components) .stock-six-dimensions-page__name {
  width: 100%;
  white-space: normal;
}

/* 組成指標比它的面向縮兩個字，看得出哪些指標在哪個面向底下（2026-11-30，使用者：「電腦板上面可以用文字內推的方式 用來表示段落區分嗎?」）。
   段落寬到 720px（全站表格換版面的那個數字）才縮：手機上名稱已經折成兩三行，再縮會更長。景氣循環度的表縮一樣多 */
.stock-six-dimensions-page__components-section {
  container-type: inline-size;
}

@container (min-width: 720px) {
  :deep(.stock-six-dimensions-page__components) .stock-six-dimensions-page__name {
    padding-left: calc(16px + 2em);
  }
}
</style>
