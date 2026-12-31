<!-- 一列一個數字：名稱、數字，底下小字是怎麼來的（\n 換行） -->
<script setup lang="ts">
import type { Fact } from '~/utils/estate/types.ts'

const { rows } = defineProps<{ rows: Fact[] }>()
// 數字不跟單位分開，只在標點後面、乘號前面折
const note = (s: string) => s.replaceAll(' ', '\u00A0').replace('\u00A0×', ' ×').split('\n')
</script>

<template>
  <dl>
    <template v-for="[name, value, more] in rows" :key="name">
      <dt>{{ name }}</dt>
      <dd>
        {{ value
        }}<small v-if="more">
          <template v-for="(s, i) in note(more)" :key="i"><br v-if="i" />{{ s }}</template>
        </small>
      </dd>
    </template>
  </dl>
</template>
