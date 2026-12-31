<!-- 最上面那一排大字：[名稱, 數字, 單位] -->
<script setup lang="ts">
defineProps<{ list: [name: string, value: string | number, unit: string][] }>()
</script>

<template>
  <div class="facts">
    <p v-for="[name, value, unit] in list" :key="name">
      <span>{{ name }}</span>
      <b
        >{{ value }}<small v-if="unit">{{ unit }}</small>
      </b>
    </p>
  </div>
</template>
