<script setup lang="ts">
import type { HoldingDividendEvent } from '~/composables/holdings/holdings-model'

// 持股的配息月曆（2026-10-19，使用者：「holdings/dividends 要先呈現配息月曆，下半部才會是表格」）。每一筆配息在月曆上標兩天：
// 除權息日與發放日（現金的「發放」、配股的「配股發放」）。用字寫出來，不只靠顏色。除權息日不分除息、除權、除權息，標籤的顏色也同股東月曆
//（2026-12-03 方案 A，使用者：「持股配息日程也比照，這樣uiux才可以跨頁面一致」）：拿到什麼寫在對話框，「現金 5 元＋每張配股 25 股」。
// 點有事件的那一天，對話框列出當天的事件、配發、股數與應收。
//
// ponytail: 月格的寫法（el-calendar＋自己畫的標頭＋按鈕格＋手機只放筆數）跟全市場的 DashboardDividendCalendarCard 各寫一份。那一個自己抓全市場資料、
// 有篩選與資料起點的提示，跟這裡共用的只有月格；第三個月曆出現時再抽元件。
interface CalendarEvent extends HoldingDividendEvent {
  key: string
  name: string
  link: string
  perShareText: string
  sharesText: string
  amountText: string
}
const props = defineProps<{
  events: CalendarEvent[]
  // 業務中台判斷狀態用的台北日期：月曆從這個月開始（不用瀏覽器的時間，跟表格的「已發放／待發放」同一天）
  asOf: string
}>()

const month = ref(new Date(`${props.asOf}T00:00:00`))
// 標頭自己畫（2026-11-08，同全市場的配息月曆）：月份旁邊寫今天是哪一天；今天也是 asOf
function shiftMonth(months: number) {
  month.value = new Date(month.value.getFullYear(), month.value.getMonth() + months, 1)
}

interface DayItem { key: string; kind: 'ex' | 'pay'; label: string; event: CalendarEvent }
const itemsByDay = computed(() => {
  const map: Record<string, DayItem[]> = {}
  for (const event of props.events) {
    ;(map[event.exDate] ??= []).push({ key: `${event.key}-ex`, kind: 'ex', label: '除權息', event })
    if (event.paymentDate && event.exType !== '權') (map[event.paymentDate] ??= []).push({ key: `${event.key}-pay`, kind: 'pay', label: '發放', event })
    // 配股的發放日（2026-10-20 起才有）：權息的現金與配股可能不同天，各自一筆
    if (event.stockDividendDistributionDate) (map[event.stockDividendDistributionDate] ??= []).push({ key: `${event.key}-stock`, kind: 'pay', label: '配股發放', event })
  }
  return map
})
const itemsFor = (day: string) => itemsByDay.value[day] ?? []
const dayLabel = (day: string) => `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`

const detailDay = ref<string | null>(null)
const detailVisible = ref(false)
function openDetail(day: string) {
  detailDay.value = day
  detailVisible.value = true
}
</script>

<template>
  <div class="holdings-dividend-calendar">
    <el-calendar v-model="month" :class="{ 'app-calendar--weekdays': !hasWeekendDate(Object.keys(itemsByDay)) }">
      <template #header="{ date }">
        <span class="app-calendar-title">
          <span class="el-calendar__title">{{ date }}</span>
          <span class="app-calendar-today">今天 {{ shortDayLabel(asOf) }}</span>
        </span>
        <div class="el-calendar__button-group">
          <el-button-group>
            <el-button size="small" @click="shiftMonth(-1)">上個月</el-button>
            <el-button size="small" @click="month = new Date(`${asOf}T00:00:00`)">今天</el-button>
            <el-button size="small" @click="shiftMonth(1)">下個月</el-button>
          </el-button-group>
        </div>
      </template>
      <!-- 有事件的格子是按鈕（點了看明細），沒有的是 div。名稱寫出日期與每一件事，螢幕閱讀器不必打開對話框。名稱就是格子裡的字，只在頭尾補上
           讀屏器才聽得到的月份與每一件事（2.5.3：看得到的字要依序在名稱裡；原本 aria-label「12 月 1 日：…」沒有看得到的「01」與「+1」，
           axe 報 label-content-name-mismatch，2026-12-06 同股東月曆一起量到），所以筆數排在名稱後面，768px 起是視覺隱藏、不是不顯示。
           手機只放筆數：375px 的格子約 45px 寬，名稱放不下；768px 起才顯示名稱。今天與過去的日子用 main.css 的 .app-calendar-day 那一組 -->
      <template #date-cell="{ data }">
        <component
          :is="itemsFor(data.day).length ? 'button' : 'div'"
          :type="itemsFor(data.day).length ? 'button' : undefined"
          class="holdings-dividend-calendar__cell"
          :class="{
            'holdings-dividend-calendar__cell--events': itemsFor(data.day).length,
            'app-calendar-day--today': data.day === asOf,
            'app-calendar-day--past': data.day < asOf
          }"
          @click="itemsFor(data.day).length && openDetail(data.day)"
        >
          <span class="app-calendar-day__head">
            <span v-if="itemsFor(data.day).length" class="visually-hidden">{{ `${Number(data.day.slice(5, 7))} 月 ` }}</span>
            <span class="holdings-dividend-calendar__day app-calendar-day__num">{{ data.day.split('-').pop() }}</span>
            <span v-if="data.day === asOf" class="app-calendar-day__today">今天</span>
          </span>
          <template v-if="itemsFor(data.day).length">
            <span class="holdings-dividend-calendar__chips">
              <el-tag
                v-for="item in itemsFor(data.day).slice(0, 2)"
                :key="item.key"
                size="small"
                :type="item.kind === 'pay' ? 'primary' : 'info'"
                :effect="item.kind === 'pay' ? 'dark' : 'light'"
                class="holdings-dividend-calendar__chip"
              >
                {{ item.event.name }} {{ item.label }}
              </el-tag>
              <span v-if="itemsFor(data.day).length > 2" class="holdings-dividend-calendar__more">+{{ itemsFor(data.day).length - 2 }}</span>
            </span>
            <span class="holdings-dividend-calendar__count">{{ itemsFor(data.day).length }} 筆<span class="visually-hidden">：{{ itemsFor(data.day).map(item => `${item.event.name}${item.label}`).join('、') }}</span></span>
          </template>
        </component>
      </template>
    </el-calendar>

    <el-dialog v-model="detailVisible" :title="detailDay ? dayLabel(detailDay) : ''" width="min(420px, calc(100vw - 32px))" append-to-body>
      <ul class="holdings-dividend-calendar__detail">
        <li v-for="item in detailDay ? itemsFor(detailDay) : []" :key="item.key" class="holdings-dividend-calendar__detail-row">
          <div class="holdings-dividend-calendar__detail-head">
            <NuxtLink :to="item.event.link" class="holdings-dividend-calendar__detail-link">{{ item.event.name }}</NuxtLink>
            <el-tag size="small" :type="item.kind === 'pay' ? 'primary' : 'info'" :effect="item.kind === 'pay' ? 'dark' : 'light'">{{ item.label }}</el-tag>
          </div>
          <p class="holdings-dividend-calendar__detail-text">
            {{ item.event.perShareText }}・持有 {{ item.event.sharesText }}・應收 {{ item.event.amountText }}
          </p>
        </li>
      </ul>
    </el-dialog>
  </div>
</template>

<style scoped>
.holdings-dividend-calendar__cell {
  height: 100%;
  min-height: 64px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  cursor: default;
}

/* 按鈕重設：外觀跟 div 版一樣，只多了可聚焦與游標 */
.holdings-dividend-calendar__cell--events {
  width: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.holdings-dividend-calendar__day,
.holdings-dividend-calendar__count,
.holdings-dividend-calendar__more {
  font-size: 1rem;
}

.holdings-dividend-calendar__count,
.holdings-dividend-calendar__more {
  color: var(--el-text-color-secondary);
}

/* 手機只放筆數，768px 起換成名稱 */
.holdings-dividend-calendar__chips {
  display: none;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

@media (min-width: 768px) {
  /* 看不到但讀屏器念得到（同 .visually-hidden）：按鈕的名稱靠它說共幾筆、每一件事 */
  .holdings-dividend-calendar__count {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .holdings-dividend-calendar__chips {
    display: flex;
  }
}

/* 名稱太長就截斷，完整的在 aria-label 與對話框 */
.holdings-dividend-calendar__chip {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.holdings-dividend-calendar__detail {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.holdings-dividend-calendar__detail-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.holdings-dividend-calendar__detail-link {
  font-weight: 600;
}

.holdings-dividend-calendar__detail-text {
  margin: 4px 0 0;
  color: var(--el-text-color-regular);
}

/* 格子高度：日號＋兩個名稱（同全市場月曆的最小高度做法） */
.holdings-dividend-calendar :deep(.el-calendar-table .el-calendar-day) {
  height: auto;
  min-height: 96px;
  padding: 6px;
}
</style>
