<!-- 點開的一段國道：平日、週六、週日各幾點塞 -->
<script setup lang="ts">
import { exit, forecast } from '~/utils/estate/store.ts'
import { shut } from '~/utils/estate/tiles.ts'
import type { Road } from '~/utils/estate/types.ts'

const { road } = defineProps<{ road: Road }>()
const days = computed(() => {
  const { am, pm, sat, sun } = road.t
  return (
    [
      ['平日', [am, pm]],
      ['週六', [sat]],
      ['週日', [sun]]
    ] as const
  ).map(([name, l]) => ({ name, hours: l.filter(Boolean).flatMap((s) => s!.split('、')) }))
})
</script>

<template>
  <div class="road">
    <header>
      <p>
        <b tabindex="-1">國道{{ road.r }}號{{ road.h ? '高架' : '' }}{{ road.w }}，{{ road.m ? exit(road) : `${road.a}到${road.b}` }}</b>
        <span>{{ road.q ? '出口回堵・' : '' }}{{ forecast() }}</span>
      </p>
      <button type="button" class="x" aria-label="關閉" @click="shut">×</button>
    </header>
    <dl>
      <div v-for="{ name, hours } in days" :key="name">
        <dt>{{ name }}</dt>
        <dd>
          <template v-for="(h, i) in hours" :key="h"><br v-if="i" />{{ h }}</template>
          <i v-if="!hours.length">沒列</i>
        </dd>
      </div>
    </dl>
  </div>
</template>
