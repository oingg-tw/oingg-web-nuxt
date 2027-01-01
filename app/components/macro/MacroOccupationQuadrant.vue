<script setup lang="ts">
import type { OccupationEntry } from '#shared/types/occupation'

// 職業薪水頁的「薪水 × 加薪」（2027-01-01）：右上角那一塊是兩個都比平均高。圓的大小是人數，me 是實心主色加小旗子。整張圖給讀屏器一句話，
// 每一種的數字在總表；點一個圓到那一種職業。寬度量到才畫，框的高度一開始就定了
const props = defineProps<{ occupations: OccupationEntry[]; me: OccupationEntry | null; label: string }>()

const root = ref<HTMLElement>()
const size = ref({ width: 0, height: 0, rem: 1 })
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    size.value = { width: entry!.contentRect.width, height: entry!.contentRect.height, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 }
  })
  observer.observe(root.value!)
})
onUnmounted(() => observer?.disconnect())

const px = computed(() => 14 * size.value.rem)
const chart = computed(() => (size.value.width ? payChangeChart(props.occupations, props.me, size.value.width, size.value.height, px.value, size.value.width < 560) : null))
const pin = computed(() => {
  const dot = chart.value?.dots.find(({ row }) => row === props.me)
  if (!dot) return null
  const text = `我・${flatName(dot.row.name)} ${changeText(dot.row.change!)}`
  return { dot, text, ...pinAt(dot.x, dot.y, dot.r, text, size.value.width, px.value) }
})
const titleOf = (row: OccupationEntry) => `${row.source}：一年 ${payText(row.pay)} 萬元，兩年 ${changeText(row.change!)}，${peopleText(row.people)}`
</script>

<template>
  <div ref="root" class="occupation-quadrant">
    <svg v-if="chart" class="app-keep-colors" :width="size.width" :height="size.height" role="img" :aria-label="label">
      <rect :x="chart.meanX" :y="chart.top" :width="chart.right - chart.meanX" :height="chart.meanY - chart.top" class="occupation-quadrant__both" />
      <g v-for="{ tick, at } in chart.changeTicks" :key="tick">
        <path :d="`M${chart.left} ${at}H${chart.right}`" class="occupation-quadrant__grid" />
        <text :x="chart.left - 7" :y="at + px * 0.35" text-anchor="end">{{ tick }}</text>
      </g>
      <text v-for="{ tick, at } in chart.payTicks" :key="tick" :x="at" :y="size.height - px * 0.6" text-anchor="middle">{{ tick }}</text>
      <path :d="`M${chart.meanX} ${chart.top}V${chart.bottom}M${chart.left} ${chart.meanY}H${chart.right}`" class="occupation-quadrant__mean" />
      <text x="0" :y="px * 0.85">兩年加了幾 %</text>
      <text :x="size.width" :y="size.height - px * 0.6" text-anchor="end">萬元</text>
      <text :x="chart.right - 8" :y="chart.top + px * 1.2" text-anchor="end" class="occupation-quadrant__corner">薪水高、加得多</text>
      <g v-for="dot in chart.dots.filter(item => item.row !== me)" :key="dot.row.slug" class="occupation-quadrant__dot" @click="navigateTo(`/macro/occupations/${dot.row.slug}`)">
        <title>{{ titleOf(dot.row) }}</title>
        <circle :cx="dot.x" :cy="dot.y" :r="dot.r" />
        <text v-for="(line, index) in dot.lines" :key="line" :x="dot.x" :y="dot.y + (index - (dot.lines!.length - 1) / 2) * px * 1.2 + px * 0.36" text-anchor="middle">{{ line }}</text>
      </g>
      <template v-for="dot in chart.dots" :key="`${dot.row.slug}-label`">
        <text v-if="dot.label" :x="dot.label.x" :y="dot.label.y" class="occupation-quadrant__name">{{ flatName(dot.row.name) }}</text>
      </template>
      <g v-if="pin" class="occupation-quadrant__me">
        <circle :cx="pin.dot.x" :cy="pin.dot.y" :r="pin.dot.r" />
        <path :d="`M${pin.dot.x} ${pin.up ? pin.y + pin.h : pin.y}V${pin.dot.y + (pin.up ? -pin.dot.r : pin.dot.r)}`" />
        <rect :x="pin.x" :y="pin.y" :width="pin.w" :height="pin.h" :rx="pin.h / 2" />
        <text :x="pin.x + pin.w / 2" :y="pin.y + pin.h / 2 + px * 0.36" text-anchor="middle">{{ pin.text }}</text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.occupation-quadrant {
  height: 31rem;
}

@media (min-width: 768px) {
  .occupation-quadrant {
    height: 29rem;
  }
}

.occupation-quadrant svg {
  display: block;
}

.occupation-quadrant text {
  font-size: 0.875rem;
  fill: var(--el-text-color-regular);
}

.occupation-quadrant__both {
  fill: var(--el-color-primary-light-9);
}

.occupation-quadrant__grid {
  stroke: var(--app-divider);
}

.occupation-quadrant__mean {
  stroke: var(--el-border-color);
  stroke-dasharray: 4 4;
}

.occupation-quadrant .occupation-quadrant__corner {
  font-weight: 600;
  fill: var(--el-color-primary-dark-2);
}

.occupation-quadrant__dot {
  cursor: pointer;

  circle {
    fill: var(--el-color-primary-light-7);
    stroke: var(--el-color-primary);
  }

  text {
    fill: var(--el-text-color-primary);
  }

  &:hover circle {
    stroke-width: 2.5;
  }
}

.occupation-quadrant .occupation-quadrant__name {
  fill: var(--el-text-color-primary);
  paint-order: stroke;
  stroke: var(--app-card-bg);
  stroke-width: 3px;
  stroke-linejoin: round;
  pointer-events: none;
}

.occupation-quadrant__me {
  pointer-events: none;

  circle {
    fill: var(--el-color-primary);
    stroke: var(--el-text-color-primary);
    stroke-width: 2;
  }

  path {
    stroke: var(--el-text-color-primary);
    stroke-width: 2;
  }

  rect {
    fill: var(--el-text-color-primary);
  }
}

.occupation-quadrant .occupation-quadrant__me text {
  font-weight: 600;
  fill: var(--el-bg-color);
}
</style>
