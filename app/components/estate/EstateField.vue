<!-- 試算的一格：名稱、小字說明、輸入框和單位。of 是還沒填的時候用的數字，沒有就是空的，看得到例子（ph） -->
<script setup lang="ts">
const typed = defineModel<string | undefined>()
const { id, of } = defineProps<{ id: string; name: string; hint?: string; unit: string; ph: string; of?: number | null }>()
const shown = computed(() => typed.value ?? of?.toLocaleString('en-US', { maximumFractionDigits: 2 }) ?? '')
</script>

<template>
  <div class="field">
    <label :for="`f-${id}`"
      >{{ name }}<small v-if="hint">{{ hint }}</small>
    </label>
    <div class="box">
      <input
        :id="`f-${id}`"
        inputmode="decimal"
        autocomplete="off"
        :placeholder="ph"
        :value="shown"
        @input="typed = ($event.target as HTMLInputElement).value"
      /><span>{{ unit }}</span>
    </div>
  </div>
</template>
