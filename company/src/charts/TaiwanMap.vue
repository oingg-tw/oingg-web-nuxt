<!-- 安盈選家：每個鄉鎮市區買一間房要幾年的所得。它最大，存成自己的檔（taiwan.svg），不放進 HTML -->
<script setup>
import { taiwan } from '../map.js'
</script>

<template>
  <svg xmlns="http://www.w3.org/2000/svg" :viewBox="taiwan.view">
    <g stroke="#fff" stroke-width=".7" stroke-linejoin="round"><path v-for="{ color, d } in taiwan.areas" :key="color" :fill="color" :d="d" /></g>
    <path fill="none" stroke="#9d927f" stroke-linejoin="round" :d="taiwan.borders" />
  </svg>
</template>
