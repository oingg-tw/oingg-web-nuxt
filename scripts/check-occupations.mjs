// 職業薪水頁（/macro/occupations）：每種職業的網址與俗名不重複、切給一頁的資料、樓層與房間的面積、搜尋。數字是編的，只看邏輯。
// 有新一年的資料時加上來源的職業名稱清單（一行一個），會列出還沒取名的：node scripts/check-occupations.mjs 名稱.txt
// Run: node scripts/check-occupations.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { groupThousands, minusSign } from '../shared/utils/number-format.ts'
import { searchKey } from '../app/utils/search-text.ts'
import { industryNameOf, OCCUPATION_NAMES, occupationNameOf } from '../server/utils/occupation-names.ts'

Object.assign(globalThis, { groupThousands, minusSign, searchKey, industryNameOf, occupationNameOf, swrCache: () => ({}), defineCachedFunction: read => read, TTL_STATIC: 0 })
const { occupationPageOf } = await import('../server/utils/occupations.ts')
const { average, changeText, changeWords, fitName, neighbours, payChangeChart, payFloors, peopleText, pinAt, rooms, searchOccupations, shareBelow } = await import('../app/utils/occupation-chart.ts')

// 網址公開後不能改、不能撞；俗名撞了，搜尋與標題就分不出是哪一種
const named = Object.values(OCCUPATION_NAMES)
for (const [slug] of named) assert.match(slug, /^[a-z]+(-[a-z]+)*$/, slug)
for (const pick of [([slug]) => slug, ([, name]) => name.replace('|', '')]) assert.equal(new Set(named.map(pick)).size, named.length, '網址或俗名重複')
assert.equal(occupationNameOf('不動產經紀人(含房屋仲介)')[0], 'real-estate-agent')
assert.equal(occupationNameOf('組裝(現場)人員')[0], 'assembler')
const list = process.argv[2]
if (list && existsSync(list)) console.log('還沒取名的職業：', readFileSync(list, 'utf8').split(/\r?\n/).filter(name => name && !occupationNameOf(name)))

const industry = (code, averageAnnualSalaryNtd, employeeCount = 5000) => ({ standardIndustryCode: code, standardIndustryName: code, employeeCount, averageAnnualSalaryNtd })
const occupation = (occupationName, averageAnnualSalaryNtd, employeeCount, averageAnnualSalaryChange2yPct = 5, industries = []) => ({ occupationName, employeeCount, averageAnnualSalaryNtd, averageAnnualSalaryChange2yPct, industries })
const five = ['Q860000000', 'A', 'B', 'C', 'D'].map((code, index) => industry(code, 9e5 - index * 1e5))
const source = {
  salaryYear: 2024, comparisonSalaryYear: 2022,
  occupations: [
    occupation('護理人員(含護理長)', 775000, 180000, 9, [...five, industry('few', 2e6, 999), industry('none', null)]),
    occupation('航空駕駛員(含機長)', 3931000, 3787, null),
    occupation('廢棄物收集工及回收資源分類工', 389000, 20000, -2.1),
    occupation('獸醫師', 700000, 400), occupation('律師', 1500000, 50), occupation('沒看過的職業', 500000, 9000), occupation('總務', null, 5000)
  ]
}
const page = occupationPageOf(source, null)
// 不到 100 人、還沒取名、沒有薪水的不列；由薪水高到低
assert.deepEqual(page.occupations.map(row => row.slug), ['pilot', 'nurse', 'veterinarian', 'waste-collector'])
assert.deepEqual([page.slug, page.payYear, page.comparedYear, page.industries.length], [null, 2024, 2022, 0])
// 行業：不到 1,000 人的、沒有薪水的不列；五種以上才拿來比換一行差多少
assert.deepEqual(page.ranges.map(({ slug, low, high }) => [slug, low.pay, high.name]), [['nurse', 5e5, '醫院、診所']])
const nurse = occupationPageOf(source, 'nurse')
assert.deepEqual([nurse.slug, nurse.ranges.length, nurse.industries.map(row => row.pay)], ['nurse', 0, [9e5, 8e5, 7e5, 6e5, 5e5]])
for (const slug of ['nope', 'lawyer', '']) assert.equal(occupationPageOf(source, slug), null, slug)

const rows = page.occupations
const [pilot, me, vet] = rows
assert.equal(shareBelow(rows, me), 10)
assert.equal(shareBelow(rows, pilot), 98)
// 沒有變動率的不進平均
assert.equal(average(rows, row => row.change).toFixed(1), '7.9')
assert.deepEqual([changeText(9), changeText(-2.1), changeWords(9), changeWords(-2.1), peopleText(3787), peopleText(180000), peopleText(27000)], ['+9.0%', '−2.1%', '加了 9.0%', '少了 2.1%', '3,787 人', '18 萬人', '2.7 萬人'])

// 每一種職業都在一層裡，最寬的那層是 1
const floors = payFloors(rows)
assert.equal(floors.flatMap(floor => floor.rows).length, rows.length)
assert.deepEqual([floors[0].rows[0].slug, floors[4].rows[0].slug, floors[4].width], ['pilot', 'nurse', 1])
// 房間的面積照人數，不出界、不重疊
const many = Array.from({ length: 40 }, (_, index) => ({ ...me, slug: `r${index}`, people: 1000 * (index + 1) }))
const boxes = rooms([...many].reverse(), 640, 58)
const perPerson = 640 * 58 / many.reduce((sum, row) => sum + row.people, 0)
for (const [index, { row, x, y, w, h }] of boxes.entries()) {
  assert.ok(Math.abs(w * h - row.people * perPerson) < 0.01 && x >= -0.01 && y >= -0.01 && x + w <= 640.01 && y + h <= 58.01, row.slug)
  for (const other of boxes.slice(index + 1)) assert.ok(x + w <= other.x + 0.01 || other.x + other.w <= x + 0.01 || y + h <= other.y + 0.01 || other.y + other.h <= y + 0.01, `${row.slug} 壓到 ${other.row.slug}`)
}
assert.deepEqual([fitName('會計|助理', 60, 20, 14), fitName('會計|助理', 34, 40, 14), fitName('會計|助理', 34, 30, 14), fitName('廚師', 20, 40, 14)], [['會計助理'], ['會計', '助理'], null, null])

// 上下各幾種：我一定在，人數少的其他職業不列；到頂、到底要說
assert.deepEqual(neighbours(rows, me), { rows: [pilot, me, rows[3]], top: true, bottom: true })
assert.ok(neighbours(rows, vet).rows.includes(vet))
const line = Array.from({ length: 30 }, (_, index) => ({ ...me, slug: `n${index}`, pay: 3e6 - index * 1e4 }))
const middle = neighbours(line, line[15])
assert.deepEqual([middle.rows.length, middle.rows.indexOf(line[15]), middle.top, middle.bottom, neighbours(line, line[1]).rows.length], [9, 4, false, false, 9])

// 薪水 × 加薪：沒有變動率的不畫（選了它也一樣），點都在框裡；小旗子不超出左右
const chart = payChangeChart(rows, me, 360, 480, 14, true)
assert.deepEqual(chart.dots.map(({ row }) => row.slug), ['nurse'])
assert.equal(payChangeChart(rows, pilot, 360, 480, 14, true).dots.some(({ row }) => row === pilot), false)
for (const { x, y } of payChangeChart(line, line[0], 900, 460, 14, false).dots) assert.ok(x >= chart.left && x <= 894 && y >= 20 && y <= 460)
for (const x of [2, 180, 358]) { const pin = pinAt(x, 100, 10, '我・護理師 +9.0%', 360, 14); assert.ok(pin.x >= 0 && pin.x + pin.w <= 360) }

// 搜尋：俗名、原文、其他說法都對得到，名稱開頭的在前
assert.deepEqual(['護士', '護理', '機長', '廢棄物', '獸醫', ' ', '太空人'].map(text => searchOccupations(rows, text).map(row => row.slug)), [['nurse'], ['nurse'], ['pilot'], ['waste-collector'], ['veterinarian'], [], []])
console.log('check-occupations: ok')
