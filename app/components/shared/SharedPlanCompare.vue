<script setup lang="ts">
// 免費版與付費方案能存多少（2026-10-06「完善付費方案」；2026-10-24 從個人資料頁抽出來，額度彈窗 AppQuotaDialog 也用）。數字來自
// 業務中台 GET /billing/plans，不在前端寫死。表格一開始就畫：讀到之前數字是同大小的骨架，讀不到寫「－」，數字到的時候表格不長高也不消失。
// highlight：額度彈窗把卡住的那一列標出來
defineProps<{ highlight?: QuotaResource }>()

interface PlanQuotas { tier: 'FREE' | 'PRO'; quotas: QuotaCounts<number | null> }
const TIERS = ['FREE', 'PRO'] as const
// 個人資料頁與彈窗共用一份、讀到就不再讀。undefined ＝ 讀取中；null ＝ 讀不到（下次掛上再試）
const plans = useState<PlanQuotas[] | null | undefined>('billing-plans', () => undefined)
onMounted(async () => {
  if (plans.value) return
  // 列舉值：業務中台 2026-11-24 起輸出小寫（詞彙統一），網站裡一律用大寫（佈景的 cookie、比對都是大寫），在這裡換；送出照舊大寫，上游兩種都收
  plans.value = await apiFetch<{ plans: PlanQuotas[] }>('/billing/plans').then(response => response.plans.map(plan => ({ ...plan, tier: plan.tier.toUpperCase() as PlanQuotas['tier'] }))).catch(() => null)
})
const limitOf = (tier: PlanQuotas['tier'], row: (typeof QUOTA_ROWS)[number]) =>
  quotaLimitText(plans.value?.find(plan => plan.tier === tier)?.quotas[QUOTA_COUNT_KEY[row.resource]], row.unit)
// 兩個方案一樣多的（我的篩選、欄位組合，業務中台 2026-12-23 起都是 50）合成一格：賣的不是更多組條件
const same = (row: (typeof QUOTA_ROWS)[number]) => !!plans.value && limitOf('FREE', row) === limitOf('PRO', row)
</script>

<template>
  <SharedTable :label="`免費版與${PAID_PLAN_NAME}的差別`" :ssr="false" table-class="plan-compare">
    <thead>
      <tr>
        <th scope="col">項目</th>
        <th scope="col">免費版</th>
        <th scope="col">{{ PAID_PLAN_NAME }}</th>
      </tr>
    </thead>
    <tbody>
      <!-- 法規底線（投信投顧法）：付費只能差在能追蹤、儲存多少，分析與資料兩邊一樣——寫在最前面 -->
      <tr>
        <th scope="row">個股資料、篩選結果、資料來源</th>
        <td colspan="2">兩個方案完全相同</td>
      </tr>
      <!-- 2026-11-22 投信投顧法自檢（使用者交下的研究報告建議付費賣點旁註明，使用者選「現在就加」） -->
      <tr>
        <th scope="row">個人化投資建議</th>
        <td colspan="2">兩個方案都不提供</td>
      </tr>
      <tr v-for="row in QUOTA_ROWS" :key="row.resource" :class="{ 'plan-compare__hit': row.resource === highlight }">
        <th scope="row">{{ row.label }}</th>
        <td v-if="same(row)" colspan="2">{{ limitOf('FREE', row) }}，兩個方案一樣</td>
        <td v-for="tier in TIERS" v-else :key="tier">
          <!-- --flow：範例字透明，只借它的寬度（原本 --inline 會把「10 次」這種假額度露出來，2026-11-08） -->
          <span v-if="plans === undefined" class="app-skeleton app-skeleton--flow" aria-hidden="true">10 {{ row.unit }}</span>
          <template v-else>{{ limitOf(tier, row) }}</template>
        </td>
      </tr>
    </tbody>
  </SharedTable>
</template>

<style scoped>
.plan-compare tbody th {
  white-space: normal;
}

/* 卡住的那一列：粗體、淡主色底（彈窗標題已經用字說了是哪一項）。第一欄有全站表格自己的不透明底（main.css 的
   .seo-table tbody th:first-child，左右捲時蓋住後面的格子），要比它多一層才蓋得過 */
.plan-compare .plan-compare__hit > * {
  font-weight: 600;
  background: var(--el-color-primary-light-9);
}
</style>
