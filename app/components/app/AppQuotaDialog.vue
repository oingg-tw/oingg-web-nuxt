<script setup lang="ts">
// 額度用完的彈窗（2026-10-24 從右下角一行提示改來）。全站一個，showQuotaReached（quota-notice.ts）打開。兩種（2026-12-22）：
//   - 我的篩選、欄位組合：每個帳號都一樣多，付費也不會變多，只說刪掉用不到的再存，不提方案
//   - 觀察清單、持股帳戶：付費方案只差這幾項能存多少，放比較表（數字來自業務中台）。現在不收費、也還不能買，不催升級、不寫價格
// 觸發的地方都不在別的彈窗裡（篩選的新增對話框、指標挑選器都先關掉自己才送出），不會疊兩層
const notice = useQuotaNotice()
// 關的時候 notice 先清掉，標題留著這一則，淡出時字才不會變
const shown = ref(notice.value)
watch(notice, (value) => {
  if (value) shown.value = value
})
const row = computed(() => QUOTA_ROWS.find(item => item.resource === shown.value?.resource) ?? null)
const paid = computed(() => !!row.value && !row.value.same)
const { quotaOf } = useEntitlement()
// 「我的篩選（普通股、特別股、ETF 合計）」：標題只寫括號前，合計哪幾種寫在內文
const name = computed(() => row.value?.label.split('（')[0] ?? '')
const limitText = computed(() => {
  const limit = row.value ? quotaOf(row.value.resource) : null
  const scope = row.value?.label.match(/（(.+)）/)?.[1]
  return typeof limit === 'number' ? `${scope ? `${scope}，` : ''}最多 ${limit} ${row.value!.unit}。` : ''
})
const open = computed({
  get: () => notice.value !== null,
  set: (value: boolean) => {
    if (!value) notice.value = null
  }
})

function seePlans() {
  open.value = false
  void navigateTo('/account/plan')
}
</script>

<template>
  <!-- ClientOnly：只會在瀏覽器裡打開；伺服器也畫關著的 el-dialog 的話 z-index 對不上（同 AppLoadFailureDialog） -->
  <ClientOnly>
    <el-dialog v-model="open" class="quota-dialog" width="min(520px, calc(100vw - 32px))" append-to-body aria-describedby="quota-dialog-lead">
      <!-- titleId：el-dialog 的 aria-labelledby 指向它 -->
      <template #header="{ titleId }">
        <h2 :id="titleId" class="quota-dialog__title">{{ shown?.detail ?? (paid ? `${name}已達免費版的上限` : `${name}存滿了`) }}</h2>
      </template>
      <p id="quota-dialog-lead" class="quota-dialog__lead">{{ limitText }}刪掉用不到的，就能再加新的。</p>
      <template v-if="paid">
        <SharedPlanCompare :highlight="shown?.resource" />
        <p class="quota-dialog__note">目前不收費，{{ PAID_PLAN_NAME }}還沒有開放。</p>
      </template>
      <template #footer>
        <el-button v-if="paid" @click="seePlans">看方案</el-button>
        <el-button type="primary" @click="open = false">知道了</el-button>
      </template>
    </el-dialog>
  </ClientOnly>
</template>

<style scoped>
.quota-dialog__title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}

.quota-dialog__lead {
  margin: 0 0 16px;
  line-height: 1.7;
}

.quota-dialog__note {
  margin: 16px 0 0;
  color: var(--el-text-color-regular);
  line-height: 1.7;
}
</style>
