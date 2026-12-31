<!-- 上一個、下一個地方 -->
<script setup lang="ts">
import { queue } from '~/utils/estate/found.ts'
import { step } from '~/utils/estate/go.ts'
import { ui } from '~/utils/estate/store.ts'
import type { Row } from '~/utils/estate/types.ts'

const { t } = defineProps<{ t: Row }>()
const at = computed(() => {
  void ui.tick
  const l = queue()
  return { i: l.indexOf(t), last: l.length - 1 }
})
</script>

<template>
  <button type="button" class="step" aria-label="上一個地方" :disabled="at.i <= 0" @click="step(-1)" /><button
    type="button"
    class="step"
    aria-label="下一個地方"
    :disabled="at.i >= at.last"
    @click="step(1)"
  />
</template>
