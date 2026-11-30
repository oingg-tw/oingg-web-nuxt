<script setup lang="ts">
import type { MaterialAnnouncementsResponse } from '#shared/types/material-announcements'

// 指標速覽的「重大訊息」卡片（2026-11-30，使用者：「重大訊息 也可以讓他釘選在速覽 用scroll控制高度就好」）：能釘、不在預設。清單就是
// 重大訊息頁那一張（SharedAnnouncementList：日期分組、負面事件的標籤、每則點開是全文），最近 30 則全列，在固定高度的內容區裡上下捲：
// 內容區跟圖表卡的骨架一樣高，桌機兩欄時不把同一列撐高，載入、沒有公告、點開全文都不會跳。沒有公告時照那一頁的話
const props = defineProps<{
  announcements: MaterialAnnouncementsResponse | null
  loading: boolean
  shortName: string
  // 伺服器算的台北日期（useState 'taipei-today'），今天／昨天跟重大訊息頁一致
  today: string
}>()
defineSlots<{ header: () => unknown }>()

const groups = computed(() => announcementGroups(props.announcements?.entries ?? [], props.today))
const emptyText = computed(() => (props.announcements?.dataSince === null
  ? `目前沒有${props.shortName}重大訊息的資料來源，這裡不列。`
  : `${props.shortName}從 ${props.announcements?.dataSince} 起還沒有重大訊息。`))
</script>

<template>
  <SharedChartCard>
    <template #header><slot name="header" /></template>
    <div v-if="announcements" class="announcements-card">
      <SharedAnnouncementList bare :groups="groups" :title="`${shortName}的重大訊息`" :empty-text="emptyText" />
    </div>
    <div v-else-if="loading" class="announcements-card__skeleton app-skeleton" aria-hidden="true" />
  </SharedChartCard>
</template>

<style scoped>
/* 捲動區佔滿卡片的內容區（抵掉上下 12、左右的內距），清單的日期色帶貼齊卡片兩邊、像表格卡片。內容區高度同近期新聞：窄的時候
   44＋8＋320，520 起 32＋8＋320，再加上下內距 24；指標速覽給這張卡片的佔位預設照這兩個數字（pages/stock/[code]/index.vue 的
   BODY_DEFAULTS），改這裡要一起改 */
.announcements-card {
  height: calc(44px + 8px + 320px + 24px);
  margin: -12px calc(-1 * var(--el-card-padding, 20px));
  overflow-y: auto;
}

.announcements-card__skeleton {
  height: calc(44px + 8px + 320px);
}

@container (min-width: 520px) {
  .announcements-card {
    height: calc(32px + 8px + 320px + 24px);
  }

  .announcements-card__skeleton {
    height: calc(32px + 8px + 320px);
  }
}
</style>
