// 特別股的發行公司信評（app/utils/preferred-stock.ts）：評等帶公布年份，最新一筆超過一年要說之後沒有再申報（2026-12-03，使用者選 A）
// Run: node scripts/check-preferred-ratings.mjs
import assert from 'node:assert/strict'
import { issuerRatingsText, ratingSources, ratingYear, staleRatingYear } from '../app/utils/preferred-stock.ts'

// 網址只收 http(s)：網站裡是自動匯入的 websiteHref
globalThis.websiteHref = (await import('../app/utils/company-profile.ts')).websiteHref

const rating = (ratingAgency, longTermRating, announcementDate, shortTermRating = null) => ({ ratingAgency, longTermRating, shortTermRating, outlook: null, announcementDate })
// 富邦金在專區的最新三筆（數據中台 2026-12-03 查的）
const fubon = [
  rating('中華信用評等股份有限公司', 'twAA', '2021-03-24', 'twA-1+'),
  rating("Moody's Investors Service", 'Baa1', '2021-08-30'),
  rating('Standard & Poor’s Ratings Services', 'BBB+', '2021-03-24')
]

assert.equal(ratingYear(fubon[0]), '2021')
assert.equal(issuerRatingsText(fubon), '中華信評 twAA（2021）；穆迪 Baa1（2021）；標普 BBB+（2021）')
// 只有短期評等的寫短期；兩個都沒有（MOPS 寫「無」）寫「－」，不帶年份
assert.equal(issuerRatingsText([rating('中華信用評等股份有限公司', null, '2026-05-01', 'twA-1')]), '中華信評 twA-1（2026）')
assert.equal(issuerRatingsText([rating('中華信用評等股份有限公司', '無', '2026-05-01', '無')]), '中華信評 －')
assert.equal(issuerRatingsText([]), null)

// 超過一年：看最新那一筆（2021-08-30），回傳那一年
assert.equal(staleRatingYear(fubon, '2026-12-03'), '2021')
// 剛好一年還不算，過一天才算
assert.equal(staleRatingYear(fubon, '2022-08-30'), null)
assert.equal(staleRatingYear(fubon, '2022-08-31'), '2021')
// 有一家機構是今年的：公司還在申報，不說
assert.equal(staleRatingYear([...fubon, rating('Fitch Ratings', 'A', '2026-06-01')], '2026-12-03'), null)
assert.equal(staleRatingYear([], '2026-12-03'), null)

// 原文出處：同一年的幾筆是同一個網址，只留一個；不同年依年份排；null、沒有這個鍵、不是 http(s) 的不列
const list = year => 'https://mopsov.twse.com.tw/mops/web/ajax_t191sb01?step=1&firstin=1&off=1&TYPEK=all&year=' + (year - 1911)
const withSource = (item, sourceUrl) => ({ ...item, sourceUrl })
assert.deepEqual(ratingSources(fubon.map(item => withSource(item, list(2021)))), [{ href: list(2021), year: '2021' }])
assert.deepEqual(ratingSources([withSource(rating('Fitch Ratings', 'A', '2025-06-01'), list(2025)), withSource(fubon[0], list(2021))]), [{ href: list(2021), year: '2021' }, { href: list(2025), year: '2025' }])
assert.deepEqual(ratingSources([withSource(fubon[0], null), fubon[1], withSource(fubon[2], 'javascript:alert(1)')]), [])

console.log('PASS: preferred issuer ratings')
