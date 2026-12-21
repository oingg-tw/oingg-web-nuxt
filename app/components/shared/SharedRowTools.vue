<script setup lang="ts">
// 選到那一列的工具列：上移、下移、複製、刪除一排放在選到那一列的正下方，整張清單只有這一排（2026-12-22，使用者：「控制項要顯示在被focus的選項正下方，
// 照樣才直觀」「避免彈窗又下拉，視圖層級會太複雜」）。原本每列各一排按鈕，五列就是二十顆，比內容還搶眼。用在管理我的篩選／顯示欄位、個股的自選指標。
// 選哪一列、按完焦點放哪裡由呼叫端決定（按鈕帶 data-action）；不用 role="toolbar"：那要方向鍵在鈕之間移動（APG），這裡照一般的 Tab
export interface RowTool {
  key: string
  text: string
  icon: Component
  // 念出來的全名，帶著是哪一列（把「高股息」上移）
  name: string
  disabled?: boolean
}
defineProps<{ label: string; tools: RowTool[] }>()
const emit = defineEmits<{ use: [key: string] }>()
</script>

<template>
  <!-- click.stop：列自己點了會選到；按了「複製」之後選到的是副本，傳到列上又會選回原本那一列 -->
  <div class="row-tools" role="group" :aria-label="label" @click.stop>
    <el-button v-for="tool in tools" :key="tool.key" :icon="tool.icon" :data-action="tool.key" :disabled="tool.disabled" :aria-label="tool.name" @click="emit('use', tool.key)">{{ tool.text }}</el-button>
  </div>
</template>

<style scoped>
/* 一樣寬排一排。圖示加兩個字一顆要 3em＋14px（圖示 1em、間距 6px、左右內距 8px），四顆加三個間距是 12em＋80px：字級 100% 要 17rem，
   110%、120% 要 16.5、16.2rem。320 的手機剛好 17rem，再窄就只寫字，手機優先：不支援容器查詢的瀏覽器也是只寫字 */
.row-tools {
  container-type: inline-size;
  display: flex;
  flex-basis: 100%;
  gap: 8px;
  max-width: 36rem;
  padding-bottom: 4px;
  /* 剛搬過來的 0.3 秒不收點擊：選下面那一列時它往上移一排，這排剛好落在指標底下，點兩下選字的第二下會按到「上移」或「刪除」。
     時間寫在 delay：全站的減少動態只縮短 duration */
  animation: row-tools-arrive 1ms 0.3s backwards;
}

@keyframes row-tools-arrive {
  from {
    pointer-events: none;
  }
}

.row-tools .el-button {
  flex: 1 1 0;
  min-width: 0;
  margin: 0;
  padding-inline: 4px;
}

.row-tools .el-button :deep(.el-icon) {
  display: none;
}

.row-tools .el-button :deep(.el-icon + span) {
  margin-left: 0;
}

@container (min-width: 17rem) {
  .row-tools .el-button :deep(.el-icon) {
    display: inline-flex;
  }

  .row-tools .el-button :deep(.el-icon + span) {
    margin-left: 6px;
  }
}
</style>
