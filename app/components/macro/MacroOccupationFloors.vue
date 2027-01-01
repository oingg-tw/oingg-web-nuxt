<script setup lang="ts">
import type { OccupationEntry } from '#shared/types/occupation'

// 職業薪水頁的樓層圖（2027-01-01）：一層是一種薪水，每個房間是一種職業、大小是人數；點一層走進去看那一層的每一種。me 是選好的職業，實心主色加一支小旗子，
// 其他房間變淡。伺服器先畫每一層的寬度，房間要等量到寬度才切，高度一開始就定了，不會推動下面
const props = defineProps<{ occupations: OccupationEntry[]; me: OccupationEntry | null }>()

const PX = 14
const floors = computed(() => payFloors(props.occupations))
const opened = ref<number | null>(null)
watch(() => props.me, () => { opened.value = null })

const root = ref<HTMLElement>()
const size = ref({ width: 0, height: 0, rem: 1 })
let observer: ResizeObserver | undefined
function measure() {
  const track = root.value?.querySelector<HTMLElement>('[data-track]')
  if (track) size.value = { width: track.clientWidth, height: track.clientHeight, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 }
}
onMounted(() => {
  observer = new ResizeObserver(measure)
  observer.observe(root.value!)
})
onUnmounted(() => observer?.disconnect())
const px = computed(() => PX * size.value.rem)

const titleOf = (row: OccupationEntry) => `${row.source}：一年 ${payText(row.pay)} 萬元，${peopleText(row.people)}`
const boxOf = (room: Room, grow = 0) => ({ left: `${room.x + 0.75 - grow}px`, top: `${room.y + 0.75 - grow}px`, width: `${Math.max(1, room.w - 1.5 + grow * 2)}px`, height: `${Math.max(1, room.h - 1.5 + grow * 2)}px` })

// 整棟樓：太窄的層，房間裡寫不下的名字列在右邊
const building = computed(() => floors.value.map((floor) => {
  const { width, height } = size.value
  if (!width) return { floor, rooms: [], rest: '', pin: null }
  const own = floor.width * width
  const drawn = rooms(floor.rows, own, height).map((room) => {
    const mine = room.row === props.me
    return { room, mine, grow: mine ? Math.max(0, 14 - Math.min(room.w, room.h)) / 2 : 0, lines: fitName(room.row.name, room.w, room.h, px.value) ?? fitName(room.row.name, room.w, room.h, px.value * 0.86), small: !fitName(room.row.name, room.w, room.h, px.value) }
  })
  let rest = ''
  if (floor.width < 0.5) {
    for (const { room, lines, mine } of drawn) {
      const next = lines || mine ? rest : [rest, flatName(room.row.name)].filter(Boolean).join('、')
      if (textWidth(next, px.value * 0.86) <= (width - own) / 2 - 14) rest = next
    }
  }
  const mine = drawn.find(({ mine: found }) => found)?.room
  return { floor, rooms: drawn, rest, pin: mine ? pinOf(mine, (width - own) / 2, width) : null }
}))
const pinLabel = computed(() => (props.me ? `我・${flatName(props.me.name)} ${payText(props.me.pay)} 萬` : ''))
function pinOf(room: Room, offset: number, width: number) {
  const w = textWidth(pinLabel.value, px.value) + 20
  const x = offset + room.x + room.w / 2
  return { x, y: room.y + Math.min(0, (room.h - 14) / 2), left: Math.min(width - w - 1, Math.max(1, x - w / 2)), w }
}

// 走進一層
const inside = computed(() => {
  const floor = opened.value === null ? null : floors.value[opened.value]!
  if (!floor) return null
  const drawn = rooms(floor.rows, size.value.width, size.value.height).map((room) => {
    const lines = fitName(room.row.name, room.w, room.h, px.value)
    return { room, mine: room.row === props.me, lines, pay: !!lines && room.h > (lines.length + 1) * px.value * 1.4 }
  })
  return { floor, rooms: drawn, small: size.value.width ? drawn.filter(({ lines }) => !lines).map(({ room }) => room.row) : [] }
})

async function open(index: number | null) {
  const from = opened.value
  opened.value = index
  await nextTick()
  measure()
  root.value?.querySelector<HTMLElement>(index === null ? `[data-floor="${from}"]` : '[data-back]')?.focus()
}
</script>

<template>
  <div ref="root" class="occupation-floors">
    <template v-if="inside">
      <button type="button" class="occupation-floors__back" data-back @click="open(null)">‹ 看整棟樓</button>
      <p class="hub-answer">{{ inside.floor.label }}：{{ inside.floor.rows.length }} 種職業，每 100 個上班族有 {{ inside.floor.share }} 個。</p>
      <div data-track class="occupation-floors__inside" :class="`occupation-floors__tone--${opened}`">
        <NuxtLink v-for="{ room, mine, lines, pay } in inside.rooms" :key="room.row.slug" :to="`/macro/occupations/${room.row.slug}`" class="occupation-floors__room app-data-mark" :class="{ 'occupation-floors__room--mine': mine }" :style="boxOf(room)" :title="titleOf(room.row)" :aria-label="lines ? undefined : `${flatName(room.row.name)} ${payText(room.row.pay)} 萬元`" :tabindex="lines ? undefined : -1">
          <span v-for="line in lines" :key="line">{{ line }}</span>
          <span v-if="pay">{{ payText(room.row.pay) }} 萬</span>
        </NuxtLink>
      </div>
      <template v-if="inside.small.length">
        <p class="hub-answer">人數比較少的 {{ inside.small.length }} 種（萬元）：</p>
        <ul class="hub-chip-list">
          <li v-for="row in inside.small" :key="row.slug"><NuxtLink :to="`/macro/occupations/${row.slug}`" class="hub-chip" :aria-current="row === me ? 'page' : undefined">{{ flatName(row.name) }} {{ payText(row.pay) }}</NuxtLink></li>
        </ul>
      </template>
    </template>
    <template v-else>
      <button v-for="({ floor, rooms: drawn, rest, pin }, index) in building" :key="floor.label" type="button" class="occupation-floors__floor" :data-floor="index" @click="open(index)">
        <span class="occupation-floors__text"><b>{{ floor.label }}</b> <span>每 100 人有 {{ floor.share }} 人 <span aria-hidden="true">›</span></span><span class="visually-hidden">，打開這一層</span></span>
        <span data-track class="occupation-floors__track" aria-hidden="true">
          <span class="occupation-floors__body" :class="[me ? 'occupation-floors__tone--quiet' : `occupation-floors__tone--${index}`, { 'occupation-floors__body--empty': !drawn.length }]" :style="{ left: `${(1 - floor.width) * 50}%`, width: `${floor.width * 100}%` }">
            <span v-for="{ room, mine, grow, lines, small } in drawn" :key="room.row.slug" class="occupation-floors__room app-data-mark" :class="{ 'occupation-floors__room--mine': mine, 'occupation-floors__room--small': small }" :style="boxOf(room, grow)" :title="titleOf(room.row)"><span v-for="line in mine ? null : lines" :key="line">{{ line }}</span></span>
          </span>
          <span v-if="rest" class="occupation-floors__rest" :style="{ left: `calc(${(1 + floor.width) * 50}% + 10px)` }">{{ rest }}</span>
          <span v-if="pin" class="occupation-floors__pin app-keep-colors" :style="{ left: `${pin.left}px`, bottom: `calc(100% - ${pin.y - 9}px)`, '--at': `${pin.x - pin.left}px` }">{{ pinLabel }}</span>
        </span>
      </button>
    </template>
  </div>
</template>

<style scoped>
/* 窄的時候文字在樓層上面，640 起放左邊一欄。樓層的高度固定，伺服器那一版跟切好房間以後一樣高 */
.occupation-floors {
  display: grid;
  gap: 8px;
  container-type: inline-size;
}

.occupation-floors__floor {
  display: grid;
  gap: 4px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--el-text-color-primary);
  font: inherit;
  text-align: center;
  cursor: pointer;
}

.occupation-floors__text {
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--el-text-color-regular);

  b {
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}

.occupation-floors__floor:hover .occupation-floors__text {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.occupation-floors__floor:focus-visible,
.occupation-floors__back:focus-visible,
.occupation-floors__room:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.occupation-floors__track {
  position: relative;
  display: block;
  height: 3.75rem;
}

@container (min-width: 640px) {
  .occupation-floors__floor {
    grid-template-columns: 10.5rem minmax(0, 1fr);
    align-items: center;
    text-align: start;
  }

  .occupation-floors__text > :not(.visually-hidden) {
    display: block;
  }

  .occupation-floors__text b {
    font-size: 1rem;
  }
}

.occupation-floors__body {
  position: absolute;
  inset-block: 0;
}

.occupation-floors__room {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 3px;
  background: var(--room);
  color: var(--ink);
  font-size: 0.875rem;
  line-height: 1.2;
  white-space: nowrap;
  text-decoration: none;
}

.occupation-floors__room--small {
  font-size: 0.75rem;
}

.occupation-floors__body--empty {
  border-radius: 3px;
  background: var(--room);
}

/* 越高的樓層顏色越深（深色主題越亮）。字的顏色照底色選，七種主題色都過 4.5:1；--ink 在第三層兩種主題都用深色字 */
.occupation-floors__tone--0 { --room: var(--el-color-primary-dark-2); --ink: var(--app-on-primary, #fff); }
.occupation-floors__tone--1 { --room: var(--el-color-primary); --ink: var(--app-on-primary, #fff); }
.occupation-floors__tone--2 { --room: var(--el-color-primary-light-3); --ink: #1a1a1a; }
.occupation-floors__tone--3 { --room: var(--el-color-primary-light-5); --ink: #1a1a1a; }
:global(html.dark .occupation-floors__tone--3) { --ink: #fff; }
.occupation-floors__tone--4 { --room: var(--el-color-primary-light-7); --ink: var(--el-text-color-primary); }
.occupation-floors__tone--5,
.occupation-floors__tone--quiet { --room: var(--el-color-primary-light-8); --ink: var(--el-text-color-primary); }
.occupation-floors__tone--6 { --room: var(--el-color-primary-light-9); --ink: var(--el-text-color-primary); }

.occupation-floors__room--mine {
  z-index: 1;
  background: var(--el-color-primary);
  color: var(--app-on-primary, #fff);
  box-shadow: 0 0 0 2px var(--el-text-color-primary);
}

.occupation-floors__rest {
  position: absolute;
  inset-block: 0;
  display: flex;
  align-items: center;
  font-size: 0.75rem;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

/* 小旗子：指著我那一間，桿子在 --at */
.occupation-floors__pin {
  position: absolute;
  z-index: 2;
  padding: 0 10px;
  border-radius: 13px;
  background: var(--el-text-color-primary);
  color: var(--el-bg-color);
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.625rem;
  white-space: nowrap;
  pointer-events: none;
}

.occupation-floors__pin::after {
  content: '';
  position: absolute;
  top: 100%;
  left: var(--at);
  height: 9px;
  border-left: 2px solid var(--el-text-color-primary);
}

.occupation-floors__back {
  justify-self: start;
  min-height: var(--app-control-height);
  padding: 0;
  border: 0;
  background: none;
  color: var(--el-color-primary-dark-2);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.occupation-floors__inside {
  position: relative;
  height: 24rem;
}
</style>
