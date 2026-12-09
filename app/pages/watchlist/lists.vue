<script setup lang="ts">
// 清單管理（2026-10-19，使用者：「觀察清單是否可以比照持股那邊的設計辦理」）：新增、改名、排序、刪除觀察清單，同持股的帳戶管理
//（操作與刪除的復原都在 SharedCollectionManager）。切換在側欄最下面，只有兩組以上時才出現——一組的人要新增第二組，入口就是這一頁。
// 刪除一組＝連同裡面的股票一起刪（業務中台），提示寫明。
useSeoMeta({ title: '清單管理', robots: 'noindex, nofollow' })

const currentUser = useCurrentUser()
// 登入過的瀏覽器先畫清單管理的結構、列是骨架，沒登入過直接畫訪客卡（useMemberGate，同持股頁的外殼，2026-10-20）。清單是登入時由
// app.vue 的 useWatchlistSync 讀進來的：讀到之前是骨架（不然會先閃「還沒有任何清單」）。synced 在開始讀時就是 true，讀完要再看 sync-pending
const { resolving, member } = useMemberGate()
const synced = useState('watchlist-synced-from-server', () => false)
const syncPending = useState('watchlist-sync-pending', () => false)
const loading = computed(() => resolving.value || (!!currentUser.value && (!synced.value || syncPending.value)))
const { watchlists, createWatchlist, renameWatchlist, hideWatchlist, deleteWatchlist, reorderWatchlists } = useStocks()
// 組數由側欄（WatchlistNav）記
const listCountHint = useLayoutHint('watchlist-lists', 1)
// 從檔案匯入（2026-12-09，WatchlistImportDialog）：第一次打開才建立對話框，關著的 el-dialog 在伺服器也會畫遮罩、跟其他對話框的順序對不上
const importOpen = ref(false)
const importEverOpened = ref(false)
function openImport() {
  importEverOpened.value = true
  importOpen.value = true
}
</script>

<template>
  <div class="app-page watchlist-lists-page">
    <h1 class="app-page__title app-page__title--app">清單管理</h1>
    <p class="watchlist-lists-page__subtitle">每一組清單各自加股票、寫備註；顯示的欄位所有清單共用一套。在側欄切換要看哪一組</p>

    <WatchlistNav />

    <SharedLoginPrompt v-if="!member" class="watchlist-lists-page__guest" title="登入後管理你的觀察清單" text="清單存在你的帳號裡，換電腦或手機都在。" />

    <template v-else>
      <SharedCollectionManager
        :items="watchlists"
        :skeleton-rows="loading ? listCountHint : 0"
        list-title="你的清單"
        empty-text="第一次加入股票時，會自動建立「我的觀察清單」。"
        add-title="新增清單"
        name-label="清單名稱"
        placeholder="例如：存股名單"
        :delete-message="(name: string) => `已刪除「${name}」和裡面的股票`"
        :delete-label="(name: string) => `刪除「${name}」和裡面的股票`"
        :create="createWatchlist"
        :rename="renameWatchlist"
        :hide="hideWatchlist"
        :remove="deleteWatchlist"
        :reorder="reorderWatchlists"
        undo-scope="watchlist"
      />
      <div class="watchlist-lists-page__import">
        <el-button size="large" :disabled="loading" @click="openImport">從檔案匯入</el-button>
      </div>
      <WatchlistImportDialog v-if="importEverOpened" v-model="importOpen" />
    </template>
  </div>
</template>

<style scoped>
.watchlist-lists-page__subtitle {
  margin: 8px 0 0;
  color: var(--el-text-color-secondary);
}

/* 從檔案匯入：在清單管理下面，跟上面的卡片隔開 */
.watchlist-lists-page__import {
  margin-top: 16px;
}

/* 同持股頁的訪客卡（HoldingsPageShell） */
.watchlist-lists-page__guest {
  margin-top: 24px;
}
</style>
