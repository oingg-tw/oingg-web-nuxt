<script setup lang="ts">
// 配息從哪來的互動拆解外框（2026-10-12 從 /learn/dividend-source/{code} 抽出來）：類比那一句加上 StockDividendSegmentLine。
// 新手專區舊首頁才有的「這一步可以往下看」（stepLinks）在 2026-12-04 首頁改版後沒人用，拿掉了。
//
// 卡片在 StockDividendSegmentLine 裡（2026-09-26「公司這一年賣了多少 希望放在卡片中，這樣用戶才會知道底下的上下一步跟圖表一組的」；
// 2026-10-22 起卡片只放標題、圖與上一步／下一步，說明在卡片下面）。類比那一句在卡片外（2026-09-29「有點冗長，希望放在卡片外面不要占用
// 說明的空間」）：它是整張圖的前提、不隨步驟變。
const props = defineProps<{
  segment: {
    fiscalYear: number | null
    revenuePerShare: number | null
    grossProfit: number | null
    operatingIncome: number | null
    eps: number | null
    dividendPerShare: number | null
    operatingExpense: number | null
    otherOperatingIncome: number | null
    researchExpense: number | null
  }
}>()

// 換一家公司時拆解元件重掛，回到第一步
const segmentKey = computed(() => `${props.segment.fiscalYear}-${props.segment.revenuePerShare}-${props.segment.dividendPerShare}`)
</script>

<template>
  <div class="learn-dividend-chain">
    <p class="learn-dividend-chain__analogy">說明以咖啡廳類比；圖上與文字裡的每個數字，都是這家公司自己的財報數字。</p>
    <StockDividendSegmentLine :key="segmentKey" v-bind="segment" />
  </div>
</template>

<style scoped>
.learn-dividend-chain__analogy {
  margin: 0 0 8px;
  font-size: 1rem;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
