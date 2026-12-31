<!-- 坪數看權狀還是室內：拉好的數字留著，換一種看差多少 -->
<script setup lang="ts">
import { conds, inner } from '~/utils/estate/homes.ts'
import { used } from '~/utils/estate/store.ts'
import type { Picker } from '~/utils/estate/tiles.ts'
import { on, state } from '~/utils/estate/ways.ts'

const { tight } = defineProps<{ tight?: boolean }>()
function set(v: string) {
  const was = used('size') && on().size!
  state.block.inner = !!v
  delete on().size
  if (was) on().size = Math.min(was, conds().size!.range[1])
}
const x = computed<Picker>(() => ({
  id: 'inner',
  name: '哪一種坪數',
  list: [
    ['', tight ? '權狀' : '權狀坪數'],
    ['1', tight ? '室內' : '室內坪數']
  ],
  now: inner() ? '1' : '',
  set
}))
</script>

<template><EstateConditionOptions :x="x" /></template>
