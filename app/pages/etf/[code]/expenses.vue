<script setup lang="ts">
import type { FactItem } from '~/components/shared/SharedFactList.vue'
import type { EtfFeeYear } from '#shared/types/screener-detail'

// ETF 面向：費用（2026-10-18）。歷年總費用率的折線＋逐年的表，加上各項費率的拆解，可以選哪一年（2027-01-01）。近 12 個月是估算（analysis-ts 803f6cd9：月底淨資產
// 平均當分母，官方用每日平均；上游要求標「估算」），未滿 12 個月的已換算成一年
const etfData = await useEtf()
const { code, data, values, num, shortName, monthlyGap } = etfData

// 新的年份在上面；上游的陣列由舊到新
const history = computed(() => (Array.isArray(values.value.feeHistory) ? [...values.value.feeHistory as EtfFeeYear[]].reverse() : []))
const years = computed(() => history.value.flatMap(entry => (entry.expenseRatio === null ? [] : [{ year: String(entry.year), value: entry.expenseRatio }])))

const trailing = computed(() => num('trailing12MonthExpenseRatioPct'))
const trailingNote = computed(() => {
  if (trailing.value === null) return undefined
  const months = num('trailing12MonthExpenseRatioMonths')
  return months !== null && months < 12 ? `估算；只有 ${months} 個月，已換算成一年` : '估算'
})

// 各項費用不是契約費率，是那一個完整年度的實際比率（SITCA 全年報表，2026-10-21）；預設最新一年
const feeYears = computed(() => history.value.filter(entry => ETF_FEE_FIELDS.some(item => entry[item.field] !== null)))
const pickedYear = ref<number | null>(null)
const fee = computed(() => feeYears.value.find(entry => entry.year === pickedYear.value) ?? feeYears.value[0])
const fees = computed<FactItem[]>(() => [
  ...ETF_FEE_FIELDS.flatMap(item => (fee.value?.[item.field] == null ? [] : [{ label: item.label, value: etfPct(fee.value[item.field]), note: 'note' in item ? item.note : undefined }])),
  // 近 12 個月估算是用公會的逐月費用算的、先藏（SITCA_ONLY_ETF_FIELDS，2026-11-23）：伺服器不送，沒有值就不列；整張卡空了不畫
  ...(trailing.value === null ? [] : [{ label: '近 12 個月總費用率', value: etfPct(trailing.value), note: trailingNote.value }])
])

const answer = computed(() => {
  const latest = years.value[0]
  if (!latest && monthlyGap.value) return `目前沒有總費用率的資料：${monthlyGap.value}。`
  if (!latest) return `${shortName.value}（${code.value}）還沒有完整年度的總費用率${trailing.value === null ? '' : `；近 12 個月估算 ${etfPct(trailing.value)}`}。`
  const parts = [`${shortName.value}（${code.value}）${latest.year} 年總費用率 ${etfPct(latest.value)}`]
  if (trailing.value !== null) parts.push(`近 12 個月估算 ${etfPct(trailing.value)}`)
  const management = feeYears.value[0]
  if (management?.managementFeeRate != null) parts.push(`${management.year} 年經理費 ${etfPct(management.managementFeeRate)}`)
  return `${parts.join('，')}；總費用率從淨值裡每天扣，不另外收。`
})
</script>

<template>
  <EtfPage :etf-data="etfData" facet="expenses" :description="!years.length && monthlyGap ? `${shortName}（${code}）${answer}` : answer">
    <StockQuestionSection id="etf-expenses" :question="`${shortName}（${code}）一年被收多少費用？`" :answer="answer">
      <EtfFacetChart v-if="data" :data="data" facet="expenses" />
      <SharedTable v-if="years.length" :label="`${shortName}歷年總費用率`" :caption="`${shortName} ${code} 歷年總費用率（新的在上）`">
        <thead>
          <tr>
            <th scope="col">年度</th>
            <th scope="col" class="seo-table__num">總費用率</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in years" :key="row.year">
            <th scope="row">{{ row.year }} 年</th>
            <td class="seo-table__num">{{ etfPct(row.value) }}</td>
          </tr>
        </tbody>
      </SharedTable>
      <SharedChartCard v-if="fees.length">
        <template v-if="fee" #header>
          <label class="etf-fee-year">
            <span>各項費用</span>
            <select v-if="feeYears.length > 1" class="app-select" :value="fee.year" @change="event => { pickedYear = Number((event.target as HTMLSelectElement).value) }">
              <option v-for="entry in feeYears" :key="entry.year" :value="entry.year">{{ entry.year }} 年</option>
            </select>
            <span v-else>{{ fee.year }} 年</span>
          </label>
        </template>
        <SharedFactList :items="fees" :label="fee ? `${shortName} ${fee.year} 年各項費用` : `${shortName}各項費用`" />
      </SharedChartCard>
      <p v-if="fee" class="hub-answer">各項費用是那一年全年的實際比率，不是契約費率。總費用率含交易成本、並扣掉 ETF 申購買回交易費，所以可能比經理費加保管費還低。</p>
    </StockQuestionSection>
  </EtfPage>
</template>

<style scoped>
.etf-fee-year {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  font-weight: 600;
}
</style>
