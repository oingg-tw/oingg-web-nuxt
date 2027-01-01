<script setup lang="ts">
// ETF 面向：價格走勢（2027-01-01，使用者：「ETF個別頁面 沒有價格歷史?」）。收盤價與含息還原價兩條線，加上每年的年底、最高、最低收盤價
const [etfData, { page, error }] = await Promise.all([useEtf(), useEtfPrice()])
const { code, shortName } = etfData

const answer = computed(() => (page.value ? etfPriceAnswer(page.value) : error.value ? null : '目前沒有它的每日收盤價。'))
// 這一年還沒過完（或中途下市）的那一列寫到哪一天
const partial = (date: string) => (date.slice(5) < '12-25' ? `到 ${Number(date.slice(5, 7))}/${Number(date.slice(8))}` : null)
</script>

<template>
  <EtfPage :etf-data="etfData" facet="price" :description="answer && `${shortName}（${code}）${answer}`">
    <StockQuestionSection id="etf-price" :question="`${shortName}（${code}）的價格怎麼走？`" :answer="answer">
      <template v-if="page">
        <EtfPriceChart :page="page" />
        <SharedTable :label="`${shortName}每年的收盤價`" :caption="`${shortName} ${code} 每年的年底、最高與最低收盤價（新的在上）`">
          <thead>
            <tr>
              <th scope="col">年度</th>
              <th scope="col" class="seo-table__num">年底（元）</th>
              <th scope="col" class="seo-table__num">最高（元）</th>
              <th scope="col" class="seo-table__num">最低（元）</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in page.years" :key="row.year">
              <th scope="row">{{ row.year }} 年<span v-if="partial(row.lastDate)" class="seo-table__sub">{{ partial(row.lastDate) }}</span></th>
              <td class="seo-table__num">{{ etfPriceText(row.close) }}</td>
              <td class="seo-table__num">{{ etfPriceText(row.high) }}</td>
              <td class="seo-table__num">{{ etfPriceText(row.low) }}</td>
            </tr>
          </tbody>
        </SharedTable>
        <p class="hub-answer">都是收盤價，分割以前的已經換算成現在的單位。<template v-if="page.weeks.total">含息還原價再把領過的配息扣掉：兩條線在最近一天相接，越往前差越多，差距來自這段時間的配息。</template></p>
      </template>
    </StockQuestionSection>
  </EtfPage>
</template>
