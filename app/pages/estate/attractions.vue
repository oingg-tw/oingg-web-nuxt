<script setup lang="ts">
definePageMeta({ layout: 'estate' })
const { data, error } = await useFetch('/api/estate/visits', { key: 'estate-visits' })
if (error.value) throw createError(error.value)
</script>

<template>
  <EstateAttractionsPage v-if="data" site="estate" :data="data" />
</template>
