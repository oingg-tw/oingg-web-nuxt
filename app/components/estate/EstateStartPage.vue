<!-- 安盈收租、安盈轉租的首頁：兩張小地圖就是兩個入口，下面是兩頁文字。doors 是伺服器算好的（server/api/estate/doors.get.ts：外框、四階的顏色） -->
<script setup lang="ts">
import type { Site } from '~/utils/estate/types.ts'

defineProps<{
  site: Site
  h1: [string, string]
  lead: string
  land: string
  edge: string
  doors: { path: string; name: string; what: string; cuts: number[]; steps: string[] }[]
}>()
const NOTES = ['行情：2025 年 9 月～2026 年 8 月，內政部實價登錄']
</script>

<template>
  <EstatePaperPage :site="site" look="start" :notes="NOTES">
    <section class="band">
      <div>
        <h1>{{ h1[0] }}<br />{{ h1[1] }}</h1>
        <p class="lead">{{ lead }}</p>
      </div>
      <div class="gates">
        <svg hidden>
          <defs>
            <path id="land" class="nil" :d="land" />
            <path id="edge" class="edge" :d="edge" />
          </defs>
        </svg>
        <NuxtLink v-for="door in doors" :key="door.path" :to="door.path">
          <svg viewBox="86 10 262 482" aria-hidden="true">
            <use href="#land" />
            <path v-for="(d, i) in door.steps" :key="i" :class="`k${i}`" :d="d" />
            <use href="#edge" />
          </svg>
          <b>{{ door.name }}</b><small>{{ door.what }}</small>
          <span class="cuts" aria-hidden="true">
            <template v-for="(cut, i) in [...door.cuts, '']" :key="i"><i :class="`k${i}`" />{{ cut }}</template>
          </span>
        </NuxtLink>
      </div>
    </section>
    <ul class="reads">
      <li>
        <NuxtLink :to="`/${site}/rules`"><b>日租和月租怎麼分？</b><span>哪一種要登記、沒登記罰多少，都附法條。</span></NuxtLink>
      </li>
      <li>
        <NuxtLink :to="`/${site}/attractions`"><b>觀光客都去哪裡？</b><span>外國客最喜歡哪些景點，台灣人常去哪些地方。</span></NuxtLink>
      </li>
    </ul>
  </EstatePaperPage>
</template>

<!-- 底圖兩張共用一份（<use>）：裡面看不到外層的條件，所以寫在這裡，不放 estate.css（postcss-site-scope.mjs 會加外層） -->
<style scoped>
.nil {
  fill: #41382c;
  stroke: var(--band-bg);
  stroke-width: 0.5;
  vector-effect: non-scaling-stroke;
}
.edge {
  fill: none;
  stroke: #17130e;
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
</style>
