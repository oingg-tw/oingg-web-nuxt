<script setup lang="ts">
import { ArrowRight } from '@element-plus/icons-vue'

// 側欄的連結清單（2026-12-15）：SharedSectionNav、RankNav、LearnNav 的「目錄」面板與釘選側欄各掛一份（兩份都要在伺服器的 HTML 裡，理由在
// SharedSectionNav）。原本三個檔各寫兩份，標記改一次要改六處。可以拖曳排序的那一種在 StockPageNavList。有 items 的節點在底下再畫一層自己：
//   - 一般的是組標題：它不算一列，清單用 aria-labelledby 指向它（2026-12-06，使用者選「讀屏器不念兩次」）
//   - collapsible 在原地展開，整列是按鈕，這一頁所在的那一組一開始就開著。收起來用 v-show，連結照樣在 HTML 裡（check-click-depth 走連結
//     證明每一頁都到得了）
// 樣子在 main.css 的 .rail-*
export interface NavNode {
  label: string
  to?: string
  // 上面加一條分隔線
  divided?: boolean
  // 這一頁在它底下、不是它自己（自己那一頁由 NuxtLink 標 aria-current="page"）。collapsible 的只在收起來時標：打開時由裡面那一列自己標，
  // 不標兩個（2026-12-06，對照使用者給的側欄設計文件，使用者選「排行分類顯示目前位置」）
  current?: boolean
  items?: NavNode[]
  collapsible?: boolean
  // collapsible 那一列右邊的數量
  count?: number
}
const props = defineProps<{ nodes: NavNode[]; nested?: boolean }>()
const id = useId()
const open = ref(new Set(props.nodes.filter(node => node.collapsible && node.current).map(node => node.label)))
function toggle(label: string) {
  if (!open.value.delete(label)) open.value.add(label)
}
</script>

<template>
  <ul :class="nested ? 'rail-sublist' : 'rail-list'">
    <li v-for="(node, index) in nodes" :key="node.to ?? node.label" :class="{ 'rail-divided': node.divided }">
      <!-- 物件綁定而不是 :aria-current="… : undefined"：undefined 也會蓋掉路由在完全符合那一列設的 aria-current="page" -->
      <NuxtLink v-if="node.to" :to="node.to" class="rail-item" v-bind="node.current ? { 'aria-current': 'true' as const } : {}">{{ node.label }}</NuxtLink>
      <button v-else-if="node.collapsible" type="button" class="rail-item rail-toggle" :aria-expanded="open.has(node.label)" :aria-controls="`${id}-${index}`" :aria-current="node.current && !open.has(node.label) ? 'true' : undefined" @click="toggle(node.label)">
        <el-icon class="rail-chevron" aria-hidden="true"><ArrowRight /></el-icon><span class="rail-toggle__name">{{ node.label }}</span><span v-if="node.count" class="rail-count">{{ node.count }}</span>
      </button>
      <p v-else :id="`${id}-${index}`" class="rail-heading">{{ node.label }}</p>
      <SharedNavList v-if="node.items" v-show="!node.collapsible || open.has(node.label)" :id="node.collapsible ? `${id}-${index}` : undefined" :aria-labelledby="node.collapsible ? undefined : `${id}-${index}`" :nodes="node.items" nested />
    </li>
  </ul>
</template>
