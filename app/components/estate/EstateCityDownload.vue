<!-- 清單最上面那一條：下載整個城市。下載好就不見了，有新的一期才再出現 -->
<script setup lang="ts">
import { area, heft, mb, take } from '~/utils/estate/cities.ts'
import { leasing } from '~/utils/estate/homes.ts'
import { inside, ui } from '~/utils/estate/store.ts'

const bar = computed(() => {
  void ui.tick
  const place = ui.place?.town
  const c = ui.storable && inside() && !leasing() ? ui.county.find((x) => x.c === place!.c) : undefined
  if (!c?.v) return null
  const a = area(place!)
  const job = ui.jobs.get(a)
  const on = !!job?.stop
  const all = heft(c.c)
  if (ui.have.get(a) === c.v && !job) return null
  return {
    c: c.c,
    on,
    stop: () => job?.stop?.abort(),
    part: `${job ? (job.kb / all) * 100 : 0}%`,
    text: on
      ? `正在下載${c.c}`
      : job
        ? job.why
          ? `${job.why}，再按一次`
          : `繼續下載${c.c}`
        : ui.have.has(a)
          ? `${c.c}有新資料，更新`
          : `下載整個${c.c}`,
    size: job ? `${mb(job.kb)}／${mb(all)} MB` : `${mb(all)} MB`
  }
})
</script>

<template>
  <div v-if="bar" class="fetch" :style="{ '--p': bar.part }">
    <button type="button" class="take" :disabled="bar.on" @click="take(bar.c)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14" /></svg><span>{{ bar.text }}</span>
      <small>{{ bar.size }}</small>
    </button>
    <button type="button" class="x" aria-label="停止下載" :hidden="!bar.on" @click="bar.stop">×</button>
  </div>
</template>
