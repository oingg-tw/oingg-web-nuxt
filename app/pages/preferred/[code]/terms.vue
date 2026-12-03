<script setup lang="ts">
import type { FactItem } from '~/components/shared/SharedFactList.vue'
import type { IssuerCreditRating } from '#shared/types/screener-detail'

// 特別股個別頁：權利條款（2026-10-18 從個別頁的第二段拆成自己一個面向）。上游 null 是「未知」不是「沒有」
// shortcut: 權利資料停在 2026-09-13（公開觀測站因法律風險退役 t47sb12，使用者 11-12 決定維持），之後發行的特別股這頁每一欄都是「－」；
// 2026-11-12 的 28 檔都在那之前發行。出現第一檔之後發行的時，答案要改成說明沒有這份資料
const preferred = await usePreferredStock()
const { code, entry, shortName } = preferred

const answer = computed(() => {
  const stockEntry = entry.value
  if (!stockEntry) return null
  const terms = [
    stockEntry.cumulativeDividend === null ? null : stockEntry.cumulativeDividend ? '累積型（當年沒發的股息之後補發）' : '非累積型（當年沒發的股息不補發）',
    stockEntry.participatingExcessDividend === null ? null : stockEntry.participatingExcessDividend ? '參加型' : '非參加型',
    stockEntry.convertible ? '可以轉換成普通股' : null,
    stockEntry.redeemable ? '發行公司可以依條款收回' : null
  ].filter((term): term is string => term !== null)
  return terms.length ? `${shortName.value}（${code.value}）是${terms.join('、')}。` : null
})

// 評等寫上公布年份（2026-12-03，使用者選 A）；說明那一行的日期只寫月日，年份不寫兩次。沒有長短期評等的照舊寫完整日期
function ratingFact(rating: IssuerCreditRating): FactItem {
  const value = [ratingValue(rating.longTermRating) && `長期 ${rating.longTermRating}`, ratingValue(rating.shortTermRating) && `短期 ${rating.shortTermRating}`].filter(Boolean).join('、')
  return {
    label: `發行公司信用評等（${ratingAgencyShort(rating.ratingAgency)}）`,
    value: value ? `${value}（${ratingYear(rating)} 年）` : '－',
    note: [ratingValue(rating.outlook) && `展望 ${rating.outlook}`, `${value ? monthDay(rating.announcementDate) : rating.announcementDate} 公布`, rating.ratingAgency].filter(Boolean).join('，')
  }
}
// 最新一筆公布超過一年就說發行公司之後沒有再申報。台北的今天放 useState，瀏覽器接手時用伺服器那一天（同 /market/alerts）
const today = useState('taipei-today', () => holdingsTaipeiDate())
const staleYear = computed(() => (entry.value ? staleRatingYear(entry.value.issuerCreditRatings, today.value) : null))
// 原文在哪一年的清單；清單要讀者自己找發行公司的代號（特別股代號去掉最後的英文字母，2881A → 2881）
const sources = computed(() => ratingSources(entry.value?.issuerCreditRatings ?? []))
const issuerCode = computed(() => code.value.replace(/[a-z]+$/i, ''))

const facts = computed<FactItem[]>(() => {
  const stockEntry = entry.value
  if (!stockEntry) return []
  return [
    { label: '股息累積性', value: preferredYesNo(stockEntry.cumulativeDividend, '累積型', '非累積型') },
    { label: '股息參與權', value: preferredYesNo(stockEntry.participatingExcessDividend, '參加型', '非參加型'), note: stockEntry.participatingExcessDividend ? '可以再參加普通股的盈餘分配' : undefined },
    { label: '清算優先權', value: preferredYesNo(stockEntry.liquidationPreference, '優先於普通股', '無') },
    { label: '表決權', value: preferredYesNo(stockEntry.votingRights, '有', '無') },
    { label: '可轉換普通股', value: preferredYesNo(stockEntry.convertible, '可以', '不可以'), note: stockEntry.convertible && stockEntry.conversionStartDate ? `${stockEntry.conversionStartDate} 起` : undefined },
    { label: '公司可收回', value: preferredYesNo(stockEntry.redeemable, '可以', '不可以') },
    { label: '發行日', value: stockEntry.issueDate ?? '－' },
    { label: '上市日', value: stockEntry.listingDate ?? '－' },
    { label: '市場', value: MARKET_TEXT[stockEntry.market]?.name ?? '－' },
    // 發行公司的信用評等（2026-10-31）：每家機構一列，MOPS 原文
    ...(stockEntry.issuerCreditRatings.length
      ? stockEntry.issuerCreditRatings.map(ratingFact)
      : [{ label: '發行公司信用評等', value: '公開資訊觀測站沒有申報紀錄' }])
  ]
})
</script>

<template>
  <PreferredStockPage :preferred="preferred" topic="權利條款" :description="answer">
    <StockQuestionSection id="preferred-terms" :question="`${shortName}（${code}）有哪些權利與條款？`" :answer="answer">
      <SharedChartCard><SharedFactList :items="facts" :label="`${shortName}的權利與條款`" /></SharedChartCard>
      <p v-if="entry?.issuerCreditRatings.length" class="hub-answer"><template v-if="staleYear">公開資訊觀測站上，發行公司最後一次申報信評是 {{ staleYear }} 年，之後沒有再申報。</template>信用評等是發行公司向公開資訊觀測站申報的各家機構評等原文，是發行公司的，不是這檔特別股本身的評等，也不是本站的評等。</p>
      <p v-if="sources.length" class="hub-answer">
        原文在公開資訊觀測站<template v-for="(source, index) in sources" :key="source.href">{{ index ? '、' : '' }}<a :href="source.href" target="_blank" rel="noopener noreferrer" class="hub-inline-link">{{ source.year }} 年的信評清單（另開新視窗）</a></template>，{{ sources.length > 1 ? '每份清單' : '清單' }}是那一年所有公司的評等公布紀錄，請找公司代號 {{ issuerCode }}。
      </p>
    </StockQuestionSection>
  </PreferredStockPage>
</template>
