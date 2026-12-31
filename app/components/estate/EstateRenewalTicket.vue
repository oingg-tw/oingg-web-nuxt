<!-- 點開的一個都更案：哪一塊地、哪一年核定、要蓋多少 -->
<script setup lang="ts">
import { shut } from '~/utils/estate/tiles.ts'
import type { Renewal } from '~/utils/estate/types.ts'
import { int } from '~/utils/estate/ways.ts'

const { plan } = defineProps<{ plan: Renewal }>()
const facts = computed(() =>
  [
    ['戶數', plan.u && `${int(plan.u)} 戶`],
    ['樓層', plan.f?.replaceAll('層/', '・').replace(/層(?=.)/g, '').replace(/地[上下]/g, '$& ').replace('層', ' 層')], // 「地上32層/地下3層」寫成一行，手機的地圖才留得到六成五
    ['車位', plan.c && `${int(plan.c)} 個`]
  ].filter(([, v]) => v)
)
const [year, month] = plan.d.split('-')
</script>

<template>
  <div class="road plan">
    <header>
      <p>
        <b tabindex="-1">{{ plan.n.replaceAll(' ', '\u00a0') }}</b>
        <span>{{ year }} 年 {{ +month! }} 月核定・拆掉重建</span>
      </p>
      <button type="button" class="x" aria-label="關閉" @click="shut">×</button>
    </header>
    <dl v-if="facts.length">
      <div v-for="[name, v] in facts" :key="name!">
        <dt>{{ name }}</dt>
        <dd>{{ v }}</dd>
      </div>
    </dl>
    <p class="small">
      <span>{{ facts.length ? '' : '還沒有戶數和樓層的資料。' }}核定不等於已經動工。</span>
      <EstateOutLink v-if="plan.l" :to="`https://twur.nlma.gov.tw/zh/urban/rebuild/view/${plan.l}`">看原案 ›</EstateOutLink>
    </p>
  </div>
</template>
