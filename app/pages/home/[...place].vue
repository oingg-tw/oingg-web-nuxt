<script setup lang="ts">
import { WAYS } from '~/utils/estate/ways'

// 安盈選家：/home 看全台，/home/縣市/鄉鎮 直接打開那一區。換一區是同一頁，不重新掛（key，跟 go.ts 的 PAGE 一樣）
definePageMeta({ layout: 'estate', key: 'estate-map', middleware: 'estate-map' })
const at = [useRoute().params.place ?? []].flat().join('/')
const w = WAYS.home
const { data, error } = at ? await useFetch('/api/estate/place', { key: `estate-place-${at}`, query: { at } }) : { data: ref(), error: ref() }
if (error.value) throw createError({ ...error.value, fatal: true })
const place = data.value
const name = place && `${place.county}${place.town}`
useHubPageSeo({
  title: place ? `${name}，選哪個社區？` : w.title,
  description: place
    ? `${name}三年內成交過的 ${place.communities.toLocaleString('en-US')} 個社區，地圖上標著每坪多少。拉總價、坪數、屋齡、走到捷運或學校幾分鐘、離嫌惡設施多遠，符合的社區就亮起來，點開看每一筆成交。`
    : w.desc,
  path: at ? `/home/${at}` : '/home',
  breadcrumbs: place
    ? [
        { label: '首頁', to: '/home' },
        { label: name!, to: `/home/${at}` }
      ]
    : []
})
</script>

<template>
  <EstateMapPage way="home" :first="place && `${place.town}，選哪個社區？`" />
</template>
