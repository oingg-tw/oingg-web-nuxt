<script setup lang="ts">
// ETF 面向：規模與受益人數（2026-10-18 第二批）。每月的規模柱＋受益人數線，法定下市門檻是虛線；表列每月的規模、受益人數、淨申購贖回、
// 定期定額。基金月報 2024-01 起。「規模低於法定下市門檻」照基本資料的寫法，只陳述事實
const etfData = await useEtf()
const { code, data, etf, num, shortName, monthlyGap } = etfData

const months = computed(() => [...(data.value?.monthly ?? [])].reverse())
const monthText = (yearMonth: string) => `${yearMonth.slice(0, 4)} 年 ${Number(yearMonth.slice(5))} 月`
const people = (value: number | null) => (value === null ? '－' : `${groupThousands(value)} 人`)
const accounts = (value: number | null | undefined) => (value === null || value === undefined ? '－' : `${groupThousands(value)} 戶`)
const money = (value: number | null | undefined) => (value === null || value === undefined ? '－' : formatMoney(value))
// 有值才畫的欄：篩選結果的定期定額戶數、市占率格子連到這一頁（2026-12-14，使用者「集保戶數格子的連結也順便修掉」時一起補，原本這一頁沒有這兩個數字）
const hasDca = computed(() => months.value.some(row => typeof row.dcaAmount === 'number'))
const hasDcaAccounts = computed(() => months.value.some(row => typeof row.dcaAccountCount === 'number'))
const hasShare = computed(() => months.value.some(row => typeof row.marketShareRate === 'number'))
// 受益權單位數（2026-11-23，數據中台 numberOfUnitsIssued）：一億以上寫億、以下寫萬
// 業務中台還沒轉這一欄時整欄都是空的：有值才畫
const hasUnits = computed(() => months.value.some(row => typeof row.numberOfUnitsIssued === 'number'))
const units = (value: number | null | undefined) => (value === null || value === undefined ? '－' : value >= 1e8 ? `${formatSignificantDigits(value / 1e8, 4)} 億` : `${formatSignificantDigits(value / 1e4, 4)} 萬`)

const answer = computed(() => {
  const latest = months.value[0]
  const first = months.value.at(-1)
  if (!latest || !first) return monthlyGap.value && `目前沒有規模與受益人數的資料：${monthlyGap.value}。`
  const parts = [`${monthText(latest.yearMonth)}規模 ${money(latest.aum)}、受益人數 ${people(latest.holders)}`]
  if (first !== latest && first.aum !== null && latest.aum !== null) parts.push(`${monthText(first.yearMonth)}是 ${money(first.aum)}、${people(first.holders)}`)
  const below = latest.belowStatutoryThreshold === true && latest.statutoryAumThreshold !== null
  return `${parts.join('；')}${below ? `。規模低於法定下市門檻 ${money(latest.statutoryAumThreshold)}` : ''}。`
})
const tableItems = computed(() => ['規模', '受益人數', ...(hasUnits.value ? ['受益權單位數'] : []), '淨申購', ...(hasDca.value ? ['定期定額金額'] : []), ...(hasDcaAccounts.value ? ['定期定額戶數'] : []), ...(hasShare.value ? ['市占率'] : [])])

// 集保戶數（2026-12-14）：篩選結果的集保戶數格子連到這一段（#etf-custody）。月份是集保自己的；逐月表 2026-08 起（12-15，使用者
// 「要，請數據中台補集保戶數逐月資料」），每個月多一列
const custodyMonths = computed(() => etfCustodyMonths(data.value?.monthly ?? null, { yearMonth: etfFieldMonth('custodyAccountCount', etf.value), count: num('custodyAccountCount') }))
const custodyAnswer = computed(() => {
  const latest = custodyMonths.value[0]
  const first = custodyMonths.value.at(-1)
  if (!latest || !first) return null
  // 月增率跟表格同一個算法；月資料只有一個月時才用上游的，而且要是同一個月（兩份快取的新舊可能差一期：00878 的 11 月戶數配到 10 月的 2.02%）
  const rate = latest.change ?? (latest.yearMonth === etfFieldMonth('custodyAccountCountMonthlyChangeRate', etf.value) ? num('custodyAccountCountMonthlyChangeRate') : null)
  const pct = rate === null ? null : Math.abs(rate).toFixed(2)
  const change = rate === null ? '' : pct === '0.00' ? '，跟上個月持平' : `，比上個月${rate > 0 ? '增加' : '減少'} ${pct}%`
  const since = custodyMonths.value.length > 2 ? `；${monthText(first.yearMonth)}是 ${accounts(first.count)}` : ''
  return `${monthText(latest.yearMonth)}的集保戶數是 ${accounts(latest.count)}${change}${since}。`
})
</script>

<template>
  <EtfPage :etf-data="etfData" facet="size" :description="answer && `${shortName}（${code}）${answer}`">
    <StockQuestionSection id="etf-size" :question="`${shortName}（${code}）規模多大？受益人數有沒有變？`" :answer="answer">
      <EtfFacetChart v-if="data" :data="data" facet="size" />
      <SharedTable v-if="months.length" :label="`${shortName}每月規模與受益人數`" :caption="`${shortName} ${code} 每月${tableItems.join('、')}（投信投顧公會基金月報，新的在上）`">
        <thead>
          <tr>
            <th scope="col">月份</th>
            <th scope="col" class="seo-table__num">規模</th>
            <th scope="col" class="seo-table__num">受益人數</th>
            <th v-if="hasUnits" scope="col" class="seo-table__num">受益權單位數</th>
            <th scope="col" class="seo-table__num">淨申購（申購 − 贖回）</th>
            <th v-if="hasDca" scope="col" class="seo-table__num">定期定額金額</th>
            <th v-if="hasDcaAccounts" scope="col" class="seo-table__num">定期定額戶數</th>
            <th v-if="hasShare" scope="col" class="seo-table__num">市占率</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in months" :key="row.yearMonth">
            <th scope="row">{{ row.yearMonth }}</th>
            <td class="seo-table__num">{{ money(row.aum) }}</td>
            <td class="seo-table__num">{{ people(row.holders) }}</td>
            <td v-if="hasUnits" class="seo-table__num">{{ units(row.numberOfUnitsIssued) }}</td>
            <td class="seo-table__num">{{ money(row.netFlow) }}</td>
            <td v-if="hasDca" class="seo-table__num">{{ money(row.dcaAmount) }}</td>
            <td v-if="hasDcaAccounts" class="seo-table__num">{{ accounts(row.dcaAccountCount) }}</td>
            <td v-if="hasShare" class="seo-table__num">{{ row.marketShareRate === null ? '－' : `${row.marketShareRate.toFixed(2)}%` }}</td>
          </tr>
        </tbody>
      </SharedTable>
      <p v-if="months.length" class="hub-answer">規模跌破法定門檻、而且一段時間沒有回升，ETF 可能依規定下市清算（以發行投信的公告為準）。基金月報的資料從 2024 年 1 月起。</p>
    </StockQuestionSection>
    <StockQuestionSection v-if="custodyAnswer" id="etf-custody" :question="`${shortName}（${code}）的集保戶數有多少？`" :answer="custodyAnswer">
      <SharedTable v-if="custodyMonths.length > 1" :label="`${shortName}每月集保戶數`" :caption="`${shortName} ${code} 每月集保戶數（臺灣集中保管結算所，新的在上）`">
        <thead>
          <tr>
            <th scope="col">月份</th>
            <th scope="col" class="seo-table__num">集保戶數</th>
            <th scope="col" class="seo-table__num">比上個月</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in custodyMonths" :key="row.yearMonth">
            <th scope="row">{{ row.yearMonth }}</th>
            <td class="seo-table__num">{{ accounts(row.count) }}</td>
            <td class="seo-table__num">{{ row.change === null ? '－' : fixedSignedRateText(row.change) }}</td>
          </tr>
        </tbody>
      </SharedTable>
      <p class="hub-answer">集保戶數是臺灣集中保管結算所每月公布、透過集保持有這檔 ETF 的戶數，跟受益人數的算法不同，通常略少。逐月資料從 2026 年 8 月起。</p>
    </StockQuestionSection>
  </EtfPage>
</template>
