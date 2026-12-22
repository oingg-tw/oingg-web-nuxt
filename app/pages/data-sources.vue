<script setup lang="ts">
import type { DataSource } from '~/utils/data-sources'

// 資料來源與授權（2026-11-12 使用者選「資料來源頁＋頁尾連結」，2026-12-23 數據中台的 GET /data-sources 到了才做）：政府資料開放授權條款要求
// 標示提供機關、年份、資料集名稱與條款連結。清單整份照上游，分組在 app/utils/data-sources.ts
const { data, error, refresh } = await useFetch<{ sources: DataSource[] }>('/api/cached/data-sources', { key: 'data-sources' })
watchLoadFailure('data-sources', () => error.value, refresh)
const sources = computed(() => data.value?.sources ?? [])
const groups = computed(() => dataSourceGroups(sources.value))
// 條款要寫的年份：資料一直在更新，寫今年
const year = useState('data-sources-year', () => new Date(Date.now() + 8 * 60 * 60_000).getUTCFullYear())

useSeoMeta({
  title: '資料來源與授權',
  description: '安盈選股的數字來自哪些機關與單位：逐項列出證交所、櫃買中心、公開資訊觀測站、集保結算所、中央銀行、主計總處等單位的資料名稱，以及政府開放資料的授權條款。'
})
</script>

<template>
  <div class="app-page app-document">
    <h1 class="app-page__title app-page__title--app">資料來源與授權</h1>
    <p v-if="sources.length">
      本站的數字整理自 {{ groups.length }} 個來源公開的 {{ sources.length }} 項資料。名稱照原本的寫法，有連結的會另開新視窗，可以回去查原始資料。
    </p>
    <p>
      寫明是開放資料的，依<a href="https://data.gov.tw/license" target="_blank" rel="noopener noreferrer" class="hub-inline-link">政府資料開放授權條款第 1 版<span class="visually-hidden">（另開新視窗）</span></a>提供，任何人遵守條款就可以使用。
    </p>

    <section v-for="(group, index) in groups" :key="group.provider" class="app-document__section" :aria-labelledby="`data-source-${index}`">
      <h2 :id="`data-source-${index}`" class="app-page__h2">{{ group.provider }}</h2>
      <template v-for="entry in group.open" :key="entry.attribution">
        <p>{{ year }} 年由{{ entry.attribution }}提供的開放資料 {{ entry.items.length }} 項：</p>
        <ul class="data-sources-page__list">
          <li v-for="item in entry.items" :key="item.datasetName">
            <a v-if="item.datasetUrl" :href="item.datasetUrl" target="_blank" rel="noopener noreferrer" class="hub-inline-link">{{ item.datasetName }}<span class="visually-hidden">（另開新視窗）</span></a>
            <template v-else>{{ item.datasetName }}</template>
          </li>
        </ul>
      </template>
      <template v-if="group.others.length">
        <p>{{ group.open.length ? '其他公開的資料' : '公開的資料' }} {{ group.others.length }} 項：</p>
        <ul class="data-sources-page__list">
          <li v-for="item in group.others" :key="item.datasetName">
            <a v-if="item.datasetUrl" :href="item.datasetUrl" target="_blank" rel="noopener noreferrer" class="hub-inline-link">{{ item.datasetName }}<span class="visually-hidden">（另開新視窗）</span></a>
            <template v-else>{{ item.datasetName }}</template>
          </li>
        </ul>
      </template>
    </section>
  </div>
</template>

<style scoped>
/* 寬螢幕分成幾欄，150 項不用一路往下捲；一欄至少放得下大多數名稱 */
.data-sources-page__list {
  columns: 24rem;
  column-gap: 32px;
}

.data-sources-page__list li {
  break-inside: avoid;
}
</style>
