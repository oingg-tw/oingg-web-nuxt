<!-- 手機選到一個地方：底下那一張換成它的名字、四個數字、上一個下一個，往上拉看細節 -->
<script setup lang="ts">
import { cols, nth, queue } from '~/utils/estate/found.ts'
import { enter, enterPlace, pick, step, swipe } from '~/utils/estate/go.ts'
import { conds, leasing } from '~/utils/estate/homes.ts'
import { called, inside, isHome, mapped, passes, sel, ui, used } from '~/utils/estate/store.ts'
import type { Home, Town } from '~/utils/estate/types.ts'
import { TYPES } from '~/utils/estate/ways.ts'
import { why } from '~/utils/estate/why.ts'

const { t } = defineProps<{ t?: Town | Home }>()
const into = computed(() => (t && !isHome(t) && !inside() && mapped(t) ? t : null))
const home = computed(() => (t && isHome(t) ? t : null))
const place = computed(() => {
  void ui.tick
  const l = queue()
  return t && nth(t, l, l.indexOf(t))
})
const kind = computed(() => {
  void ui.tick
  const g = home.value
  return g ? `・${TYPES[g.k]}${leasing() ? '' : `・${g.now.length} 筆`}` : ''
})
const facts = computed(() => {
  void ui.tick
  if (!t) return []
  const c = conds()
  return cols(4).map((k) => {
    const o = c[k]!
    const v = o.get(t)
    return {
      k,
      name: o.short ?? o.name(),
      value: v === null ? '－' : o.cell(v),
      unit: v === null ? '' : o.unit,
      no: used(k) && !(v !== null && passes(k, v))
    }
  })
})
const none = computed(() => {
  void ui.tick
  return t && !isHome(t) && (/hatch|reg/.test(t.none) || (!inside() && facts.value.every((f) => f.value === '－'))) ? why(t) : ''
})
const box = useTemplateRef('box')
onMounted(() =>
  swipe(box.value!, (to) => {
    if (to === 'up') enter('area')
    else if (to === 'down') pick(null)
    else if (sel()) step(to === 'left' ? 1 : -1)
  })
)
</script>

<template>
  <section ref="box" class="spot" :class="{ two: into }" aria-label="選到的地方" :hidden="!t">
    <template v-if="t">
      <header>
        <div class="who">
          <h2 tabindex="-1">{{ called(t) }}</h2>
          <small>
            <span class="nth">{{ place }}</span>{{ kind }}</small>
        </div>
        <EstateStepper :t="t" /><button type="button" class="x" aria-label="關閉" @click="pick(null)">×</button>
      </header>
      <div class="facts">
        <p v-if="none" class="why">{{ none }}</p>
        <template v-else>
          <p v-for="f in facts" :key="f.k" :class="{ no: f.no }">
            <span>{{ f.name }}<span v-if="f.no" class="vh">（不符合）</span></span>
            <b
              >{{ f.value }}<small v-if="f.unit">{{ f.unit }}</small>
            </b>
          </p>
        </template>
      </div>
      <div class="acts">
        <button type="button" class="more-of" :class="{ plain: into }" @click="enter('area')">
          <template v-if="home">
            <span class="few">看更多 ›</span><span>{{ leasing() ? '每一份租約、附近、嫌惡設施' : '附近、嫌惡設施、每一筆成交' }} ›</span>
          </template>
          <template v-else>{{ into ? '看更多' : '看更多 ›' }}</template>
        </button>
        <button v-if="into" type="button" class="more-of into" :disabled="!!ui.coming" @click="enterPlace(into)">
          <EstateEnterText :t="into" />
        </button>
      </div>
    </template>
  </section>
</template>
