<!-- 一格條件上的字：名字，設了的寫上數字。一組的（附近、分租……）沒有圖示：代號會跟設施的重複，sub 是分租也是變電所。bare：數字寫在底下了，這裡不寫兩次 -->
<script setup lang="ts">
import { face, type Tile } from '~/utils/estate/tiles.ts'

const { x, bare } = defineProps<{ x: Tile, bare?: boolean }>()
const says = computed(() => (bare ? {} : face(x)))
</script>

<template>
  <span :class="{ vh: says.alone }"><EstateMark v-if="!x.items" :of="x.id" />{{ x.name }}</span>{{ ' ' }}<b v-if="says.any" class="vh">不限</b><b v-else-if="says.text">{{ says.text }}</b>
</template>
