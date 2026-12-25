<script setup lang="ts">
// 每股盈餘頁的「有沒有賺到沒算進每股盈餘的錢？」：每一季的每股盈餘上面疊著賣股票的利益（shared/utils/disposal-gain.ts）。
// 近四季不小的公司才有這一段，由伺服器判斷（metric.get.ts）
const props = defineProps<{ code: string; shortName: string; rows: DisposalGainRow[]; slug: string }>()

const { period, shown } = useChartPeriod({ all: computed(() => props.rows), keyOf: row => `${row.fiscalYear}Q${row.fiscalQuarter}`, perYear: 4 })
const layers = computed(() => [
  { name: '每股盈餘', values: shown.value.map(row => row.eps) },
  { name: '賣股票的利益（不算在盈餘裡）', values: shown.value.map(row => row.gain) }
])
</script>

<template>
  <StockQuestionSection id="stock-disposal-gain" :question="`${shortName}有沒有賺到沒算進每股盈餘的錢？`" :answer="disposalGainAnswer(rows)">
    <SharedChartCard :period="period">
      <StockStackedBarChart
        :categories="shown.map(row => row.label)"
        :layers="layers"
        unit="元"
        total-name="合計"
        :value-formatter="value => minusSign(value.toFixed(2))"
        :tooltip-header="index => shown[index]?.label ?? ''"
        :tooltip-note="index => periodNotesText([shown[index]])"
      />
    </SharedChartCard>
    <p class="stock-answer">
      公司可以把長期持有的股票另外分類，賣掉的損益依會計準則不進損益表。圖上的合計是兩者相加，不是財報上的數字。<NuxtLink :to="`/stock/${code}/${slug}`" class="hub-inline-link">每股處分股票利益怎麼算的</NuxtLink>
    </p>
  </StockQuestionSection>
</template>
