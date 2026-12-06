<script setup lang="ts" generic="T extends { key: string; children: T[] }">
// 全站共用的樹（2026-12-07，使用者看集團股設計稿時：「沒有樹狀圖元件可用嗎? 可以設計樹狀圖元件嗎? 這樣就可以遞迴渲染」）。
// 巢狀清單（ul／li）：有子節點就在底下再畫一層自己；接線是 CSS，每個節點一個轉角，同一層後面還有節點就直線接下去，最後一個收尾。
// 節點長什麼樣由用的地方用 slot 畫（集團股：BusinessGroupTree）。讀屏器本來就會念巢狀清單的層級，裡面的連結照常用 Tab 走。
// 不用 Element Plus 的 el-tree：那是給選取、展開用的，每個節點是可聚焦的 treeitem，節點裡放連結時鍵盤與讀屏器會打架。
// 先不做收合（集團最多 4 層、22 家），之後用在更大的樹再加
withDefaults(defineProps<{ nodes: T[]; depth?: number }>(), { depth: 0 })
defineSlots<{ default(props: { node: T }): unknown }>()
</script>

<template>
  <ul class="shared-tree" :class="{ 'shared-tree--root': depth === 0 }">
    <li v-for="node in nodes" :key="node.key" class="shared-tree__item">
      <slot :node="node" />
      <SharedTree v-if="node.children.length" :nodes="node.children" :depth="depth + 1">
        <template #default="{ node: child }">
          <slot :node="child" />
        </template>
      </SharedTree>
    </li>
  </ul>
</template>

<style scoped>
/* 一層縮排：手機 14px（375 寬第 4 層還剩 290px 給文字），樹本身寬 600px 起 20px（電腦的卡片）。量的是樹自己的寬，不是視窗 */
.shared-tree {
  --tree-indent: 14px;
  --tree-gap: 18px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.shared-tree--root {
  container-type: inline-size;
}

@container (min-width: 600px) {
  .shared-tree {
    --tree-indent: 20px;
    --tree-gap: 22px;
  }
}

.shared-tree .shared-tree {
  padding-left: var(--tree-indent);
}

.shared-tree__item {
  position: relative;
  padding: 7px 0 7px var(--tree-gap);
}

/* 轉角：從上一層接到這一個節點第一行的中間 */
.shared-tree__item::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: calc(var(--tree-gap) - 6px);
  height: calc(7px + 0.75em);
  border-bottom: 1px solid var(--app-surface-border);
  border-left: 1px solid var(--app-surface-border);
  border-bottom-left-radius: 6px;
}

/* 同一層後面還有節點：直線接下去 */
.shared-tree__item::after {
  content: '';
  position: absolute;
  top: calc(7px + 0.75em);
  bottom: 0;
  left: 0;
  border-left: 1px solid var(--app-surface-border);
}

.shared-tree__item:last-child::after {
  display: none;
}
</style>
