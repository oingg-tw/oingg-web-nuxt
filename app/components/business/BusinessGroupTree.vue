<script setup lang="ts">
import type { BusinessGroupNode } from '~/utils/business-group'

// 集團股的樹（2026-12-07）：每一家一行名稱連結、代號、標籤，下一行灰字寫它為什麼在這個集團（數據中台的依據句子）。
// 這一家：名稱加粗＋實心主色的「這一家」（使用者看設計稿：「標示為 這一家的識別感到困惑 因為背景跟頁面背景一樣」，所以不鋪底色；
// 實心主色同全站選中的 chip）。樹的樣子在 SharedTree
defineProps<{ nodes: BusinessGroupNode[] }>()
</script>

<template>
  <SharedTree :nodes="nodes">
    <template #default="{ node }">
      <div class="business-tree__line" :id="`c-${node.symbol}`">
        <NuxtLink :to="securityPath(node.symbol)" class="hub-inline-link business-tree__name" :class="{ 'business-tree__name--current': node.current }">{{ node.name }}</NuxtLink>
        <span class="business-tree__code">{{ node.symbol }}</span>
        <span v-for="tag in node.tags" :key="tag" class="business-tree__tag">{{ tag }}</span>
        <span v-if="node.current" class="business-tree__tag business-tree__tag--current">這一家</span>
      </div>
      <p v-if="node.evidence" class="business-tree__evidence">{{ node.evidence }}</p>
      <p v-if="node.note" class="business-tree__evidence">{{ node.note }}</p>
    </template>
  </SharedTree>
</template>

<style scoped>
.business-tree__line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  scroll-margin-top: calc(var(--app-header-height) + var(--app-banner-height, 0px) + 16px);
}

.business-tree__name--current {
  font-weight: 700;
}

.business-tree__code {
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);
}

/* 同重大訊息的負面事件標籤 */
.business-tree__tag {
  padding: 0 6px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  font-size: 0.875rem;
  color: var(--el-text-color-regular);
}

.business-tree__tag--current {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary);
  color: var(--el-bg-color);
}

.business-tree__evidence {
  margin: 2px 0 0;
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
