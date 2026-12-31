<script setup lang="ts">
import { wayAt } from '~/utils/estate/ways'

// 安盈收租的三張地圖：/estate/buy、/estate/buy-day、/estate/buy-month。換做法是同一頁，不重新掛（key，跟 go.ts 的 PAGE 一樣）。?at=縣市/鄉鎮 是打開哪一區，瀏覽器自己讀
definePageMeta({ layout: 'estate', key: 'estate-map', middleware: 'estate-map', validate: ({ path }) => !!wayAt(path) })
const way = wayAt(useRoute().path)!
</script>

<template>
  <EstateMapPage :way="way" />
</template>
