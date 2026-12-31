<!-- 細節裡換成另一種做法的按鈕；sum 是直接打開「算一算」 -->
<script setup lang="ts">
import { change } from '~/utils/estate/go.ts'
import { focus } from '~/utils/estate/store.ts'
import type { Way } from '~/utils/estate/types.ts'
import { state } from '~/utils/estate/ways.ts'

const { to, sum } = defineProps<{ to: Way; act: string; name: string; says: string; sum?: boolean }>()
function go() {
  if (sum) state.tab = 'sum'
  change(to)
  focus('.card h2')
}
</script>

<template>
  <button type="button" class="swap" @click="go">
    <span>
      <small>{{ name }}</small>{{ says }}</span>
    <b>{{ act }} ›</b>
  </button>
</template>
