<script setup lang="ts">
import { Search } from '@element-plus/icons-vue'
import type { BusinessGroup, BusinessGroups } from '~/utils/business-group'

// 集團股（全市場，2026-12-07，使用者選「兩塊都做」；設計 https://claude.ai/artifact/KyoyhPk8xGi8nHmtbdJh4H）：一張卡片、一群一列，
// 收起來寫名稱、家數、集團頭與前幾家；點開是那一群的樹（BusinessGroupTree）。搜尋一家公司：全站同一個比對器，只留它所在的那幾群並打開、
// 標出那一家。基本資料頁連過來帶 #c-代號（group.key 會跟著集團頭換，不當網址）：水合後打開那一群、捲到那一家
const { data, error, refresh } = await useFetch<BusinessGroups>('/api/cached/stocks/business-groups', { key: 'business-groups' })
watchLoadFailure('business-groups', () => error.value, refresh)

const groups = computed(() => data.value?.entries ?? [])
const answer = computed(() => businessGroupsAnswer(data.value) ?? '')
// 合計市值（使用者選「合計市值」排集團，2026-12-07）：上游已照它排；收盤日寫在答句一次，跟它不同的那一群才在列上寫日期。業務中台還沒轉的時候，列上只寫家數、頁尾不講算法
const largest = computed(() => largestBusinessGroup(groups.value))
const guide = computed(() => (largest.value ? [...BUSINESS_GROUP_GUIDE, BUSINESS_GROUP_MARKET_CAP_NOTE] : BUSINESS_GROUP_GUIDE))

const query = ref('')
const searching = computed(() => !!query.value.trim())
const companies = computed(() => groups.value.flatMap(group => group.members.map(member => ({ code: member.symbol, name: member.name ?? member.symbol }))))
const matched = computed(() => new Set(searching.value ? searchStocks(companies.value, query.value).map(company => company.code) : []))
const shown = computed(() => (searching.value ? groups.value.filter(group => group.members.some(member => matched.value.has(member.symbol))) : groups.value))
const searchStatus = computed(() => (searching.value ? (shown.value.length ? `找到 ${shown.value.length} 個集團` : `找不到「${query.value.trim()}」所在的集團`) : ''))

// 連過來的那一家（同現增與抽籤頁的 #ci-代號：伺服器拿不到 hash，等水合完才標；站內換頁走 pushState，所以讀路由）
const hasHydrated = useHasHydrated()
const route = useRoute()
const target = computed(() => (hasHydrated.value ? /^#c-(\d{4})$/.exec(route.hash)?.[1] ?? null : null))
const marked = computed(() => (searching.value ? matched.value : new Set(target.value ? [target.value] : [])))

// 打開的那幾群：使用者自己點的，加上搜到的、連過來的那一群（換搜尋字時重算，關掉再打開都照原生的 details）
const open = ref(new Set<string>())
watch([shown, target], async ([list, code]) => {
  const next = new Set(searching.value ? list.map(group => group.key) : [])
  const linked = code ? groups.value.find(group => group.members.some(member => member.symbol === code)) : null
  if (linked) next.add(linked.key)
  open.value = next
  if (linked && !searching.value) {
    await nextTick()
    document.getElementById(`c-${code}`)?.scrollIntoView({ block: 'start' })
  }
})
function onToggle(group: BusinessGroup, event: Event) {
  const isOpen = (event.target as HTMLDetailsElement).open
  if (isOpen === open.value.has(group.key)) return
  const next = new Set(open.value)
  if (isOpen) next.add(group.key)
  else next.delete(group.key)
  open.value = next
}

const breadcrumbs = [
  { label: '首頁', to: '/' },
  { label: '集團股', to: '/business-groups' }
]
useHubPageSeo({
  title: '台股集團股：上市櫃公司各屬於哪個集團',
  description: () => clampDescription(`${answer.value}每個集團列出集團頭與成員，各自寫出財報附註裡的依據，可以搜尋一家公司在哪個集團。`),
  path: '/business-groups',
  breadcrumbs
})
</script>

<template>
  <div class="app-page app-page--compact">
    <h1 class="app-page__title">集團股</h1>
    <StockBreadcrumb :items="breadcrumbs" />

    <section class="stock-page-section" aria-labelledby="business-groups-heading">
      <h2 id="business-groups-heading" class="stock-page-section__title">上市櫃公司各屬於哪個集團？</h2>
      <p class="hub-answer">{{ answer }}</p>
      <el-input
        v-if="groups.length"
        v-model="query"
        :prefix-icon="Search"
        clearable
        placeholder="輸入代號或名稱"
        aria-label="找一家公司在哪個集團，輸入代號或名稱"
        class="business-groups-page__search"
      />
      <p role="status" class="business-groups-page__status" :class="{ 'visually-hidden': !searchStatus }">{{ searchStatus }}</p>
      <div v-if="shown.length" class="app-card business-groups-page__list">
        <details
          v-for="group in shown"
          :key="group.key"
          class="app-disclosure app-disclosure--wrap business-groups-page__group"
          :open="open.has(group.key)"
          @toggle="onToggle(group, $event)"
        >
          <summary>
            <span class="business-groups-page__name">{{ group.name }}</span>
            <span class="business-groups-page__count">{{ businessGroupSize(group, largest?.marketCapDate ?? null) }}</span>
            <span class="business-groups-page__preview">{{ businessGroupPreview(group) }}</span>
          </summary>
          <BusinessGroupTree :nodes="businessGroupTree(group, marked)" class="business-groups-page__tree" />
        </details>
      </div>
      <p class="hub-answer hub-sources">資料來源：公開資訊觀測站財務報告附註（子公司、被投資公司與關係人），集團由本站串接。</p>
    </section>

    <StockMetricGuide id-prefix="business-groups" topic="集團" definition-question="集團怎麼判斷的？" :definition="guide" />
  </div>
</template>

<style scoped>
.business-groups-page__search {
  max-width: 420px;
}

.business-groups-page__status {
  margin: 0;
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);
}

.business-groups-page__list {
  padding: 0 var(--el-card-padding, 20px);
}

.business-groups-page__group + .business-groups-page__group {
  border-top: 1px solid var(--app-divider);
}

.business-groups-page__group > summary {
  column-gap: 8px;
  padding-top: 12px;
  padding-bottom: 12px;
}

/* 家數與合計市值一起折行，不拆開 */
.business-groups-page__count {
  white-space: nowrap;
  font-size: 0.875rem;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

/* 第二行：集團頭與前幾家，一行放不下就以「…」收尾 */
.business-groups-page__preview {
  flex-basis: 100%;
  min-width: 0;
  overflow: hidden;
  font-size: 0.875rem;
  font-weight: 400;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.business-groups-page__tree {
  padding: 0 0 12px 4px;
}
</style>
