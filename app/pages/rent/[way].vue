<script setup lang="ts">
import type { Way } from '~/utils/estate/types'
import { WAYS } from '~/utils/estate/ways'

// 安盈收租的六張地圖：/rent/buy、/rent/buy-day……換做法是同一頁，不重新掛（key，跟 go.ts 的 PAGE 一樣）。?at=縣市/鄉鎮 是打開哪一區，瀏覽器自己讀
definePageMeta({
  layout: 'estate',
  key: 'estate-map',
  middleware: 'estate-map',
  validate: ({ params }) => Object.values(WAYS).some((w) => w.path === `/rent/${params.way}`)
})
const { path } = useRoute()
const [way, w] = Object.entries(WAYS).find(([, o]) => o.path === path)! as [Way, (typeof WAYS)[Way]]
useHubPageSeo({
  title: w.title,
  description: w.desc,
  path,
  breadcrumbs: [
    { label: '首頁', to: '/rent' },
    { label: w.title, to: path }
  ]
})
</script>

<template>
  <EstateMapPage :way="way" />
</template>
