// app/utils/stock-news.ts：近期新聞依台北日期分組（今天／昨天）、台北時刻，24 小時內的「N 分鐘前／N 小時前」。
// Run: node scripts/check-stock-news.mjs
import assert from 'node:assert/strict'
import { stockNewsAgo, stockNewsGroups, announcementGroups, negativeEventLabel, NEGATIVE_EVENT_LABELS, taipeiMinute } from '../app/utils/stock-news.ts'
import { shortDayLabel } from '../app/utils/dividend-event.ts'

// 網站裡是自動匯入的
Object.assign(globalThis, { shortDayLabel })

const article = (publishedAt, title = publishedAt) => ({ title, source: '三立新聞網', link: `https://example.com/${title}`, publishedAt })
const groups = stockNewsGroups([
  article('2026-11-12T16:30:00Z'), // 台北 11-13 00:30：過了台北午夜就是隔天
  article('2026-11-12T08:48:00.000Z'), // 合約的格式：UTC、帶毫秒
  article('2026-11-12T01:05:00+08:00'),
  article('not a date'),
  article('2026-11-11T12:41:00Z'),
  article('2026-11-10T10:03:00Z')
], '2026-11-13')
assert.deepEqual(groups.map(group => [group.day, group.prefix, group.items.map(item => item.time)]), [
  ['2026-11-13', '今天', ['00:30']],
  ['2026-11-12', '昨天', ['16:48', '01:05']],
  ['2026-11-11', '', ['20:41']],
  ['2026-11-10', '', ['18:03']]
], '依台北日期分組，讀不懂的時間那則不列')

const now = Date.parse('2026-11-12T09:30:00Z')
assert.equal(stockNewsAgo('2026-11-12T08:48:00Z', now), '（42 分鐘前）')
assert.equal(stockNewsAgo('2026-11-12T09:29:40Z', now), '（1 分鐘前）', '不到 1 分鐘算 1 分鐘')
assert.equal(stockNewsAgo('2026-11-12T03:05:00Z', now), '（6 小時前）')
assert.equal(stockNewsAgo('2026-11-11T09:31:00Z', now), '（23 小時前）')
assert.equal(stockNewsAgo('2026-11-11T09:30:00Z', now), '', '滿 24 小時只寫時刻')
assert.equal(stockNewsAgo('2026-11-12T09:35:00Z', now), '', '未來的時間不寫')
assert.equal(stockNewsAgo('not a date', now), '')
// 重大訊息（2026-11-21）：依發言日期分組，今天／昨天，時刻取時：分，沒有時刻寫空的
const announced = announcementGroups([
  { market: 'sii', announcementDate: '2026-11-12', announcementTime: '21:01:11', announcedAt: '2026-11-12T13:01:11.000Z', factDate: null, generatedDate: null, subject: 'a', clauseNo: 51, description: '' },
  { market: 'sii', announcementDate: '2026-11-11', announcementTime: '16:09:03', announcedAt: null, factDate: null, generatedDate: null, subject: 'b', clauseNo: null, description: '' },
  { market: 'sii', announcementDate: '2026-11-11', announcementTime: null, announcedAt: null, factDate: null, generatedDate: null, subject: 'c', clauseNo: null, description: '' },
  { market: 'sii', announcementDate: '2026-11-03', announcementTime: '09:00:00', announcedAt: null, factDate: null, generatedDate: null, subject: 'd\r\ne', clauseNo: null, description: '1.\r\n2.\r3.' }
], '2026-11-12')
assert.deepEqual(announced.map(group => [group.day, group.prefix, group.items.map(item => item.time)]), [['2026-11-12', '今天', ['21:01']], ['2026-11-11', '昨天', ['16:09', '']], ['2026-11-03', '', ['09:00']]])
assert.deepEqual(announced.map(group => group.label), ['今天 11/12（四）', '昨天 11/11（三）', '11/3（二）'], '組名：今天／昨天加日期與星期')
// 分類到的時刻（2026-11-30，classifiedThrough 是 UTC）：換成台北時間到分鐘，過了台北午夜是隔天；讀不懂、沒有都是 null（頁面退回日期）
assert.equal(taipeiMinute('2026-11-30T11:29:58.000Z'), '2026-11-30 19:29')
assert.equal(taipeiMinute('2026-11-30T16:05:00Z'), '2026-12-01 00:05')
assert.equal(taipeiMinute('not a date'), null)
assert.equal(taipeiMinute(null), null)
assert.equal(taipeiMinute(undefined), null)
// 換行一律 \n（伺服器畫的 HTML 會拿掉 \r，hydration 對不上）
assert.equal(announced[2].items[0].subject, 'd\ne')
assert.equal(announced[2].items[0].description, '1.\n2.\n3.')
// 重大訊息的負面事件（2026-11-24）：八種都有中文、沒有或不認得的不標
assert.equal(Object.keys(NEGATIVE_EVENT_LABELS).length, 8)
assert.equal(negativeEventLabel('cybersecurity_incident'), '資安事件')
assert.equal(negativeEventLabel('reorganization_or_bankruptcy'), '重整或破產')
assert.equal(negativeEventLabel(null), null)
assert.equal(negativeEventLabel('something_new'), null)
console.log('PASS: stock news time and announcement groups')
