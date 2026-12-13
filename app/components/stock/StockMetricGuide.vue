<script setup lang="ts">
// 個股頁的「通則區」：X是什麼（2026-10-12，使用者：「我現在另外需要抓出來統一的是 "指標定義" "怎麼看"，這邊要讓
// 頁尾的連結有意義」；選了「統一元件，用 props 傳遞差異」「放在該頁面的頁尾之前」「關係頁一起做」）。
//
// 每一頁的順序都是：這家公司自己的數字 → 這個元件（任何公司都適用的通則）→ StockPageFooter。通則緊接在頁尾前面，頁尾的
// 「相關頁面」就是讀完之後的下一步。
//
// 只有定義一段（標題可覆寫，例如「這些新聞怎麼來的？」）。原本還有「X變大或變小代表什麼？」「X要跟誰比、什麼時候會看錯？」兩段與
// 判定方式、文獻出處：個股頁 2026-10-12 起不放（「把教學、說明與指標頁面分開」），12-06 舊新手專區淘汰後沒有地方顯示，12-13 刪掉
// （使用者選刪掉，連同 metric-copy.ts 的那三段文案）。
//
// 文字一律是純文字 props；`**粗體**` 是唯一的標記（現金循環、填息的散文要標關鍵詞），不用 v-html。
defineProps<{
  // 段落 id：`${idPrefix}-definition`，不跟頁面自己的段落 id 撞
  idPrefix: string
  topic: string
  definitionQuestion?: string
  definition: string[]
}>()

// `**粗體**` → <strong>，其餘是純文字節點
const Rich = (rich: { text: string }) => rich.text.split('**').map((value, index) => (index % 2 ? h('strong', value) : value))
</script>

<template>
  <StockQuestionSection v-if="definition.length" :id="`${idPrefix}-definition`" :question="definitionQuestion ?? `${topic}是什麼？`">
    <p v-for="paragraph in definition" :key="paragraph" class="stock-answer">
      <Rich :text="paragraph" />
    </p>
  </StockQuestionSection>
</template>

<style scoped>
.stock-answer + .stock-answer {
  margin-top: 12px;
}
</style>
