<script setup lang="ts">
// 今日摘要的側欄（2026-12-07，使用者選「本頁目錄加資料時間」；起因是他 12-06 在管理站說的「今日摘要 左邊側邊欄有夠空虛的」）：
// 上面是這一頁四塊，點了跳過去，右邊寫幾件；下面是資料到哪一刻、下一個交易日。只有電腦版：手機的四塊本來就一欄排下去，不加底部條。
// 件數跟卡片上的重複，使用者選的時候知道（選項就寫了）
defineProps<{
  items: { id: string; label: string; count: string | null }[]
  notes: string[]
}>()
const notesId = useId()
</script>

<template>
  <AppNavRail>
    <nav aria-label="今日摘要">
      <ul class="rail-list">
        <li v-for="item in items" :key="item.id">
          <a :href="`#${item.id}`" class="rail-item">{{ item.label }}<span v-if="item.count" class="rail-count">{{ item.count }}</span></a>
        </li>
      </ul>
    </nav>
    <div v-if="notes.length" class="today-nav__notes">
      <p :id="notesId" class="rail-heading">資料時間</p>
      <ul class="today-nav__note-list" :aria-labelledby="notesId">
        <li v-for="line in notes" :key="line">{{ line }}</li>
      </ul>
    </div>
  </AppNavRail>
</template>

<style scoped>
.today-nav__note-list {
  margin: 0;
  padding: 4px 20px 16px;
  list-style: none;
  font-size: 0.875rem;
  line-height: 1.7;
  color: var(--el-text-color-secondary);
}
</style>
