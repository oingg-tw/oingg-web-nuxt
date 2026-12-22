// 近N年照日曆往回算（app/utils/lookback-window.ts 的 periodIndex／calendarIndexes／calendarWindowStart，2026-11-24）：半年報的年份一年兩點，
// 照期數切會多出好幾年；讀不出期別的 key 退回照期數切。最後一段是 useChartPeriod：資料還沒到就選「自訂區間…」，到了要打開
// Run: node scripts/check-lookback-window.mjs
import assert from 'node:assert/strict'
import { computed, nextTick, ref, toValue, watch } from 'vue'
import * as lookback from '../app/utils/lookback-window.ts'

const { calendarIndexes, calendarWindowStart, fitLookbackWindow, insufficientLookbackYears, periodIndex } = lookback

assert.equal(periodIndex('2024Q1', 4), 2024 * 4)
assert.equal(periodIndex('2024 Q4', 4), 2024 * 4 + 3)
assert.equal(periodIndex('2024-03', 12), 2024 * 12 + 2)
assert.equal(periodIndex('2024', 1), 2024)
assert.equal(periodIndex('2024', 4), null, '季圖裡讀不出季')
assert.equal(periodIndex('2024-03-15', 52) - periodIndex('2024-03-01', 52), 2, '週資料照日曆：隔兩週差 2，中間少一週也一樣')
assert.equal(periodIndex('2024-03', 52), null)

// 6498 的淨值組成：2018Q4～2023Q2 只有 Q2、Q4，之後每季
const keys = []
for (let year = 2018; year <= 2026; year++) {
  for (const quarter of [1, 2, 3, 4]) {
    const key = `${year} Q${quarter}`
    if (key < '2018 Q4' || key > '2026 Q3') continue
    if (key < '2023 Q3' && quarter % 2 === 1) continue
    keys.push(key)
  }
}
const indexes = calendarIndexes(keys, 4)
assert.equal(keys.length, 23)
// 跨度 32 季＝8 年：照日曆算近5年填得滿（照期數只有 23 期，近5年也是灰的）；近10年要 40 季，選了收斂成近5年
const span = indexes.at(-1) - indexes[0] + 1
assert.equal(span, 32)
assert.deepEqual(insufficientLookbackYears(span, 4), [10])
assert.equal(fitLookbackWindow('近10年', span, 4), '近5年')
assert.equal(fitLookbackWindow('近10年', 40, 4), '近10年', '40 季剛好是近10年')
// 年度資料：三期縮成近3年；只有兩期不縮成近1年（一根柱子畫不成圖），兩期都畫；自己選近1年照舊
assert.equal(fitLookbackWindow('近5年', 3, 1), '近3年')
assert.equal(fitLookbackWindow('近5年', 2, 1), null)
assert.equal(fitLookbackWindow('近1年', 2, 1), '近1年')
// 近5年從 2021 Q4 開始（照期數的最後 20 期是從 2020 Q2）；近3年從 2023 Q4
assert.equal(keys[calendarWindowStart(indexes, '近5年', 4)], '2021 Q4')
assert.equal(keys[calendarWindowStart(indexes, '近3年', 4)], '2023 Q4')
assert.equal(calendarWindowStart(indexes, null, 4), 0)
// 每季都有的公司跟照期數一樣：近5年＝最後 20 期
const quarterly = Array.from({ length: 40 }, (_, i) => `${2016 + Math.floor((i + 3) / 4)}Q${((i + 3) % 4) + 1}`)
assert.equal(quarterly.length - calendarWindowStart(calendarIndexes(quarterly, 4), '近5年', 4), 20)
// 有一期讀不出來就整串退回照期數
assert.equal(calendarIndexes(['2024Q1', '其他'], 4), null)
assert.equal(calendarIndexes([], 4), null)

// useChartPeriod 的 ref、computed 與上面那些函式在網站裡是自動匯入的
Object.assign(globalThis, { computed, ref, toValue, watch }, lookback)
const { useChartPeriod } = await import('../app/composables/stock/useChartPeriod.ts')
const all = ref([])
const { period } = useChartPeriod({ all, keyOf: key => key })
period.start()
assert.equal(period.active.value, false, '還沒有期別，沒有東西可以選')
all.value = quarterly
await nextTick()
assert.equal(period.active.value, true, '期別到了就打開')
assert.deepEqual(period.range.value, [20, 39], '兩端是正在看的近5年')
period.setWindow('近3年')
all.value = []
await nextTick()
period.start()
period.setWindow('近1年')
all.value = quarterly
await nextTick()
assert.equal(period.active.value, false, '等資料的時候改選近N年，就不再打開自訂')
console.log('PASS: lookback window')
