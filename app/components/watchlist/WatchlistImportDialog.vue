<script setup lang="ts">
// 觀察清單從檔案匯入（2026-12-09，使用者：「觀察清單 希望可以做匯入功能 自動抓檔案的證券代碼」，選了建一組新清單、CSV 和文字檔）：
// 選檔 → 找出代號（securityCodesIn，只認全市場的代號）→ 看找到哪些、改清單名稱 → 建一組新清單（useStocks 的 importToWatchlist，
// 業務中台整批建、額度整批算，放不下就整批不建並跳額度視窗）。檔案只在瀏覽器裡讀，送出的只有代號。
// destroy-on-close：檔案欄位跟著清空，關掉再選同一個檔案 change 才會觸發（同持股匯入）
const visible = defineModel<boolean>({ required: true })
const companyIndex = useCompanyIndex()
const companies = companyIndex.data
const { importToWatchlist } = useStocks()
const { open: openLogin } = useLoginDialog()

const busy = ref(false)
const error = ref('')
const listName = ref('')
const found = ref<{ codes: string[], unknown: string[] } | null>(null)
const names = computed(() => new Map((companies.value ?? []).map(entry => [entry.code.toUpperCase(), entry.name])))
const importable = computed(() => found.value?.codes.slice(0, WATCHLIST_IMPORT_MAX) ?? [])
// 前 8 檔寫代號與名稱，其餘寫「等 N 檔」：清單建好就看得到全部
const preview = computed(() => {
  const shown = importable.value.slice(0, 8).map(code => `${code} ${names.value.get(code) ?? ''}`.trim())
  return `${shown.join('、')}${importable.value.length > shown.length ? ` 等 ${importable.value.length} 檔` : ''}`
})
const unknownText = computed(() => {
  const list = found.value?.unknown ?? []
  return `${list.slice(0, 8).join('、')}${list.length > 8 ? ` 等 ${list.length} 個` : ''}`
})

async function onFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  found.value = null
  error.value = ''
  if (!file) return
  if (file.size > WATCHLIST_IMPORT_MAX_BYTES) {
    error.value = '檔案太大，請只留代號那一欄再試一次'
    return
  }
  busy.value = true
  // 全市場的代號是對話框打開時才開始讀（useCompanyIndex，瀏覽器才抓）：檔案選得比它快就等它讀完，refresh 跟進行中的那一次共用（dedupe defer）
  if (!names.value.size) await companyIndex.refresh()
  const bytes = new Uint8Array(await file.arrayBuffer())
  busy.value = false
  if (!names.value.size) {
    error.value = '股票清單暫時讀不到，請稍後再試'
    return
  }
  const result = securityCodesIn(decodeTextFile(bytes), new Set(names.value.keys()))
  found.value = result
  if (!result.codes.length) error.value = '這個檔案裡找不到上市櫃的證券代碼'
  listName.value = listNameFromFile(file.name)
}

async function create() {
  if (busy.value || !importable.value.length || !listName.value.trim()) return
  busy.value = true
  const result = await importToWatchlist(listName.value.trim(), importable.value)
  busy.value = false
  if (result === 'signed-out') {
    openLogin('登入後就能把這份清單存進你的觀察清單。')
    return
  }
  if (!result) return
  visible.value = false
  ElMessage.success(`已建立觀察清單「${result.list.name}」，共 ${result.added} 檔${result.skipped.length ? `（${result.skipped.join('、')} 已下市或查不到，沒有加入）` : ''}`)
  await navigateTo({ path: '/watchlist', query: { list: result.list.id } })
}

function reset() {
  found.value = null
  error.value = ''
  listName.value = ''
}
</script>

<template>
  <el-dialog v-model="visible" title="從檔案匯入觀察清單" width="min(560px, calc(100vw - 32px))" append-to-body destroy-on-close @closed="reset">
    <div class="watchlist-import">
      <p class="watchlist-import__text">選一個 CSV 或文字檔，網站會找出裡面的證券代碼，建成一組新的觀察清單。檔案只在你的瀏覽器裡讀，不會上傳。</p>
      <label class="watchlist-import__field">
        <span class="watchlist-import__label">檔案</span>
        <input type="file" accept=".csv,.txt,text/csv,text/plain" :disabled="busy" @change="onFile">
      </label>
      <el-alert v-if="error" type="error" :closable="false" show-icon :title="error" />
      <dl v-if="found && (importable.length || found.unknown.length)" class="watchlist-import__facts">
        <div v-if="importable.length">
          <dt>找到</dt>
          <dd>{{ found.codes.length }} 檔<template v-if="found.codes.length > WATCHLIST_IMPORT_MAX">，一次最多 {{ WATCHLIST_IMPORT_MAX }} 檔，只匯入前 {{ WATCHLIST_IMPORT_MAX }} 檔</template>：{{ preview }}</dd>
        </div>
        <div v-if="found.unknown.length">
          <dt>對不到</dt>
          <dd>{{ unknownText }}（不會匯入）</dd>
        </div>
      </dl>
      <label v-if="importable.length" class="watchlist-import__field">
        <span class="watchlist-import__label">清單名稱</span>
        <el-input v-model="listName" placeholder="例如：存股名單" maxlength="20" show-word-limit />
      </label>
    </div>
    <template #footer>
      <el-button size="large" @click="visible = false">取消</el-button>
      <el-button type="primary" size="large" :disabled="!importable.length || !listName.trim()" :loading="busy" @click="create">
        {{ importable.length ? `建立清單（${importable.length} 檔）` : '建立清單' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.watchlist-import {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.watchlist-import__text {
  margin: 0;
}

.watchlist-import__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.watchlist-import__label {
  font-weight: 600;
}

/* 觸控目標至少 44px，同持股匯入的檔案欄位 */
.watchlist-import__field input[type='file'] {
  min-height: 44px;
}

.watchlist-import__facts {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
}

.watchlist-import__facts > div {
  display: grid;
  grid-template-columns: 4em minmax(0, 1fr);
  gap: 8px;
}

.watchlist-import__facts dt {
  color: var(--el-text-color-secondary);
}

.watchlist-import__facts dd {
  margin: 0;
  overflow-wrap: anywhere;
}
</style>
