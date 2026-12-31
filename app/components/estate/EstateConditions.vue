<!-- 條件：有幾筆、一排條件，和打開的那一個。電腦在地圖上面一條，手機在最底下那一張 -->
<script setup lang="ts">
import { tell } from '~/utils/estate/found.ts'
import { clear, enter, goBack, stretch, swipe } from '~/utils/estate/go.ts'
import { $, focus, free, jam, phone, sel, ui } from '~/utils/estate/store.ts'
import { FOLD, LAST, face, isLit, isSet, items, lacks, leaveGroup, press, rank, shut, type Tile } from '~/utils/estate/tiles.ts'
import { on, state } from '~/utils/estate/ways.ts'

const small = computed(phone)
const ready = computed(() => ui.ready && !(ui.arriving && !ui.towns.length)) // 直接打開某一區的：那一區讀好才知道有哪些條件
const all = computed(() => (ready.value ? items() : []))
const group = computed(() => (small.value ? all.value.find((x) => x.items && x.id === state.block.group) : undefined))
// 電腦排不下的收進「更多」（folded）
const folded = ref<string[]>([])
const lay = (l: string[]) => {
  const more = all.value.filter((x) => l.includes(x.id))
  const rest = all.value.filter((x) => !l.includes(x.id))
  const at = rest.filter((x) => rank(x) < LAST).length
  return more.length ? [...rest.slice(0, at), { id: 'more', name: '更多', items: more }, ...rest.slice(at)] : all.value
}
const laid = computed<Tile[]>(() => group.value?.items ?? (small.value ? all.value : lay(folded.value)))
const line = computed(() => (small.value ? 0 : laid.value.findIndex((x) => rank(x) >= LAST)))
const now = computed(() => laid.value.find((x) => x.id === state.tile))
const told = computed(() => (ui.towns.length ? tell() : null))
const hidden = computed(() => {
  void ui.tick
  return small.value && !!sel()
})
const pulled = computed(() => ui.where === 'list')
// 換了做法、換了一區，打開的那一個可能沒有了，或收進「更多」了
watch([all, laid], () => {
  if (!ready.value) return
  if (state.block.group && !group.value) state.block.group = ''
  if (state.tile && !now.value) state.tile = folded.value.includes(state.tile) ? 'more' : ''
  if (!now.value || !(ui.road && 'r' in ui.road ? jam() : 'renew' in on())) ui.road = null
})

// 排不排得下，用一排一樣寬、看不見的（gauge）試：選好的最後才收；正開著「更多」的時候先不動，不然剛選的那一格會從手底下不見，收起來才排回外面
const tiles = useTemplateRef('tiles')
const gauge = useTemplateRef('gauge')
const trial = ref<string[] | null>(null)
const wide = ref(0)
const dragging = ref(false)
let turn = 0
async function fold() {
  if (small.value || !ready.value) {
    if (folded.value.length) folded.value = []
    return
  } // 手機不收；換一個新的空陣列會讓整排多畫一次
  const mine = ++turn
  const stay = state.tile === 'more' ? folded.value : []
  const out = (id: string) => +(isSet(all.value.find((x) => x.id === id)!) && !stay.includes(id))
  const l: string[] = []
  trial.value = []
  await nextTick()
  for (const id of FOLD.filter((id) => all.value.some((x) => x.id === id)).sort((a, b) => out(a) - out(b))) {
    if (mine !== turn || !gauge.value) return
    if (gauge.value.scrollWidth <= gauge.value.clientWidth) break
    l.push(id)
    trial.value = [...l]
    await nextTick()
  }
  if (mine === turn) {
    folded.value = l
    trial.value = null
  }
}
watch(
  () => [small.value, wide.value, dragging.value, state.tile === 'more', all.value.map((x) => `${x.id}${x.name}${JSON.stringify(face(x))}`).join()],
  () => {
    if (!dragging.value) fold()
  },
  { flush: 'post' }
)

// 打開的那一格要看得到；電腦打開的那一塊對齊那一格
const box = useTemplateRef('box')
function seek() {
  const row = tiles.value
  const chip = $(`#t-${state.tile}`)
  const edge = group.value ? 68 : 16
  if (!row || !chip?.offsetWidth) return
  if (chip.offsetLeft < row.scrollLeft + edge || chip.offsetLeft + chip.offsetWidth > row.scrollLeft + row.clientWidth - 20)
    row.scrollLeft = chip.offsetLeft - edge
}
function align() {
  const drop = box.value?.querySelector<HTMLElement>('.drop')
  const chip = $(`#t-${state.tile}`)
  if (drop)
    drop.style.left = small.value || !chip ? '' : `${Math.max(12, Math.min(box.value!.clientWidth - drop.offsetWidth - 12, chip.offsetLeft - 4))}px`
}
watch([() => state.tile, laid, hidden], seek, { flush: 'post' })
watch([() => state.tile, folded, wide, all], align, { flush: 'post' })
onMounted(() => {
  const size = new ResizeObserver(([e]) => {
    wide.value = e!.contentRect.width
  })
  size.observe(tiles.value!)
  onBeforeUnmount(() => size.disconnect())
  swipe(box.value!, (to) => {
    if (to === 'up') {
      if (!pulled.value) {
        if (ui.hits.length) enter('list')
      } else if (!ui.tall) stretch(true)
    } else if (to === 'down') {
      if (ui.tall) stretch(false)
      else if (pulled.value) goBack()
      else if (state.tile) shut()
    }
  })
})
function wipe() {
  clear()
  nextTick(() => focus($('.tiles .tile')))
}
</script>

<template>
  <section
    ref="box"
    class="tune"
    :class="{ open: now, riding: ui.road }"
    aria-label="條件"
    :hidden="hidden"
    @input="dragging = ($event.target as HTMLInputElement).type === 'range'"
    @change="dragging = false"
    @pointerup="dragging = false"
  >
    <div class="sum">
      <p v-if="told">
        <b>{{ told.head }}</b>
        <span>{{ told.tail }}</span>
      </p>
      <p v-else-if="ui.failed">資料沒有載入，請重新整理這一頁</p>
      <p v-else><b>資料載入中</b></p>
      <button type="button" class="wipe" :hidden="!ui.towns.length || free()" @click="wipe">清掉</button>
      <button type="button" class="go" :aria-expanded="pulled" :disabled="!ui.hits.length && !pulled" @click="pulled ? goBack() : enter('list')">
        {{ pulled ? '收起' : '清單' }}
      </button>
    </div>
    <div ref="tiles" class="tiles">
      <button v-if="group" type="button" class="tile out" aria-label="回到全部的條件" @click="leaveGroup" />
      <template v-for="(x, i) in laid" :key="x.id">
        <hr v-if="i && i === line" />
        <button
          :id="`t-${x.id}`"
          type="button"
          class="tile"
          :class="{ on: isSet(x), lit: !isSet(x) && isLit(x), none: lacks(x) }"
          :aria-pressed="x.risk || x.price ? isLit(x) : undefined"
          :aria-expanded="x.risk || x.price ? undefined : x.id === state.tile"
          @click="press(x)"
        >
          <EstateConditionFace :x="x" :bare="small && x.id === state.tile" />
        </button>
      </template>
    </div>
    <div v-if="trial" ref="gauge" class="tiles gauge" :style="{ width: `${tiles?.offsetWidth}px` }" inert>
      <template v-for="(x, i) in lay(trial)" :key="x.id">
        <hr v-if="i && rank(x) >= LAST && rank(lay(trial)[i - 1]!) < LAST" />
        <span class="tile" :class="{ on: isSet(x) }"><EstateConditionFace :x="x" /></span>
      </template>
    </div>
    <EstateConditionPanel :x="now" :amount="told?.amount ?? ''" />
  </section>
</template>
