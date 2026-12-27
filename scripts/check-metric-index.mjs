// 指標總覽（/stock/{code}/metrics，2026-11-29）：13 個母項收成 6 大類、不列這家公司沒有的指標。
// 判斷不適用的 notApplicableSlugs（shared/utils/metric-pages.ts）用 DEV 量到的三種公司（金控、一般公司、金控集團資本適足率只有半年報），
// 版面的 metricIndexSections、上市櫃別的 marketHiddenSlugs 與手機底部條照它走的前後頁 stockPageSequence（app/utils/stock-page-nav.ts）。Run: node scripts/check-metric-index.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { APPLICABILITY_PROBES, METRIC_PAGES, findMetricPage, hasPinnableChart, metricPageSlug, notApplicableSlugs } from '../shared/utils/metric-pages.ts'
import { macroPagePath } from '../shared/utils/macro-pages.ts'
import { searchKey } from '../app/utils/search-text.ts'
import { METRIC_INDEX_BY_SLUG, STOCK_METRIC_INDEX, catalogPageSlugs, marketHiddenSlugs, matchesStockNavKeyword, metricIndexFor, metricIndexSections, navSlug, pageNeighbours, stockPageSequence } from '../app/utils/stock-page-nav.ts'

const slugOf = navSlug
const indexSlugs = new Set(STOCK_METRIC_INDEX.flatMap(group => group.children.map(slugOf)))

// 每一支探針都是目錄裡的頁，每一頁指標頁都有探針
for (const probe of APPLICABILITY_PROBES) assert.ok(indexSlugs.has(probe.slug), `${probe.slug} 不在指標總覽`)
for (const page of METRIC_PAGES) assert.ok(APPLICABILITY_PROBES.some(probe => probe.slug === page.slug), `${page.slug} 沒有探針`)

const cell = (value, nullReason = null) => ({ value, nullReason })
const NA = cell(null, 'not_applicable_industry')
const series = (byTimeframe) => timeframe => byTimeframe[timeframe] ?? []

// 金控：毛利率不適用、銀行資本適足率不適用但集團資本適足率第 2 季有值（第 3 季沒有那一格）→ 毛利率與它借去判斷的關係頁不列，資本適足率留著
const holding = series({
  TTM: [{ values: { grossMargin: NA, operatingCycle: NA, bankNetRevenuePerShare: cell(2.1) } }],
  Q: [
    { values: { bankCarRatio: NA, groupCapitalAdequacyRatio: cell(127.5), currentRatio: NA } },
    { values: { bankCarRatio: NA, currentRatio: NA, debtRatio: cell(93.2) } }
  ]
})
const holdingHidden = notApplicableSlugs(APPLICABILITY_PROBES, holding)
for (const slug of ['gross-margin', 'operating-cycle', 'cash-cycle', 'current-ratio', 'solvency', 'current-asset-composition']) assert.ok(holdingHidden.includes(slug), `金控應該不列 ${slug}`)
for (const slug of ['capital-adequacy', 'net-revenue', 'net-revenue-composition', 'asset-composition', 'debt-ratio']) assert.ok(!holdingHidden.includes(slug), `金控應該列 ${slug}`)

// 一般公司：銀行專屬的一期都沒有、不帶原因 → 不列；一般指標沒有資料（新上市）不算不適用，照列；最新一期是別的原因（insufficient_history）照列
const company = series({
  TTM: [{ values: { grossMargin: cell(59.1), operatingCycle: cell(null, 'insufficient_history') } }],
  Q: [{ values: { currentRatio: cell(2.4) } }]
})
const companyHidden = notApplicableSlugs(APPLICABILITY_PROBES, company)
assert.deepEqual(new Set(companyHidden), new Set(['net-revenue', 'capital-adequacy', 'npl-ratio', 'npl-coverage', 'net-revenue-composition', 'asset-composition']))

// 證券商：每股營業費用最新一期是申報格式沒有這一項（not_in_filing_format）→ 不列
const broker = series({ TTM: [{ values: { operatingExpensePerShare: cell(null, 'not_in_filing_format'), grossMargin: cell(30.1) } }] })
assert.ok(notApplicableSlugs(APPLICABILITY_PROBES, broker).includes('operating-expense'))
assert.ok(!notApplicableSlugs(APPLICABILITY_PROBES, broker).includes('gross-margin'))

// 最新一期才是判斷的那一格：舊的不適用、新的有值 → 列
const changed = series({ TTM: [{ values: { grossMargin: NA } }, { values: { grossMargin: cell(12.3) } }] })
assert.ok(!notApplicableSlugs(APPLICABILITY_PROBES, changed).includes('gross-margin'))

// 版面：6 類照目錄順序；一整組被藏掉時那一組不畫，同一類照舊；一整類被藏掉時那一類不畫；錨點用原本的位置
const sections = metricIndexSections(STOCK_METRIC_INDEX, new Set())
assert.deepEqual(sections.map(section => section.label), ['公司與交易', '股價與股利', '獲利', '現金與週轉', '資產與負債', '原始財報'])
const slugsIn = list => list.flatMap(section => section.groups).flatMap(group => group.links).map(slugOf)
// 個股輪廓只有打字搜尋才出現（searchOnly，2026-12-23），其他每一項都列
assert.deepEqual([...indexSlugs].filter(slug => !slugsIn(sections).includes(slug)), ['six-dimensions'])
assert.equal(slugsIn(metricIndexSections(STOCK_METRIC_INDEX, new Set(), true)).length, indexSlugs.size)
const tradeGroup = STOCK_METRIC_INDEX.find(group => group.label === '交易')
const withoutTrade = metricIndexSections(STOCK_METRIC_INDEX, new Set(tradeGroup.children.map(slugOf)))
assert.deepEqual(withoutTrade[0].groups.map(group => group.label), ['公司', '技術面'])
const statements = STOCK_METRIC_INDEX.find(group => group.label === '原始財報')
assert.equal(metricIndexSections(STOCK_METRIC_INDEX, new Set(statements.children.map(slugOf))).length, 5)
assert.equal(sections[2].id, `stock-metric-section-${STOCK_METRIC_INDEX.findIndex(group => group.label === '資本報酬')}`)

// 全國房市只給建材營造業（2026-12-28）：別的公司、還不知道類股的時候，目錄裡沒有它，其他每一項照舊；它沒有自己的頁，頁序不走
const slugsFor = sector => metricIndexFor(sector).flatMap(group => group.children.map(slugOf))
assert.ok(slugsFor('14').includes('housing-market'))
for (const sector of ['24', null, undefined]) assert.deepEqual(slugsFor(sector), [...indexSlugs].filter(slug => slug !== 'housing-market'))
assert.ok(hasPinnableChart('housing-market'))

// 手機版一次看一類：每一類有自己的網址代號（?section=），每一項的說明一行放得下（375 寬、右邊放 ＋ 的時候 19 個全形字；360 寬 18 個）
assert.deepEqual(sections.map(section => section.slug), ['company', 'price', 'profit', 'cash', 'balance', 'statements'])
const lineWidth = text => [...text].reduce((sum, char) => sum + (/[ -~]/.test(char) ? 0.55 : 1), 0)
for (const link of STOCK_METRIC_INDEX.flatMap(group => group.children)) assert.ok(lineWidth(link.brief ?? link.hook) <= 18, `${link.label} 的說明手機放不進一行，補一句短的 brief`)

// 每一組第一列是新手最常查的那一支
const firstOf = label => STOCK_METRIC_INDEX.find(group => group.label === label).children[0].label
assert.deepEqual(['股利', '資本報酬', '盈餘', '淨值', '償債能力'].map(firstOf), ['現金殖利率', 'ROE', '每股盈餘', '每股淨值', '負債比率'])
const operating = STOCK_METRIC_INDEX.find(group => group.label === '本業損益').children.map(link => link.label)
assert.ok(operating.indexOf('毛利率') < operating.indexOf('每股營收'), '毛利率要排在每股細項前面')

// 上市櫃別：興櫃不在個股輪廓的比較範圍、不能信用交易、沒有三大法人；上市沒有三大法人；上櫃全有
assert.deepEqual(marketHiddenSlugs('rotc'), ['six-dimensions', 'margin-trading', 'institutional-trades'])
assert.deepEqual(marketHiddenSlugs('sii'), ['institutional-trades'])
assert.deepEqual(marketHiddenSlugs('otc'), [])
assert.deepEqual(marketHiddenSlugs(undefined), [])
// 已經離開市場、公司目錄也沒有的：只有現在的公司才有的頁都不列，跟市場別無關
for (const slug of marketHiddenSlugs('otc', true)) assert.ok(indexSlugs.has(slug), `${slug} 不在指標總覽`)
assert.ok(marketHiddenSlugs('sii', true).includes('profile'))
for (const slug of [...marketHiddenSlugs('rotc'), ...marketHiddenSlugs('sii')]) assert.ok(indexSlugs.has(slug), `${slug} 不在指標總覽`)

// 手機底部條的前一頁、後一頁（stockPageSequence，2026-12-14）：照指標總覽的順序，指標速覽在最前、指標總覽在最後；這家公司用不到的頁跳過，
// 直接開了用不到的那一頁，前後照樣從它算起
const at = (path, hidden = new Set()) => stockPageSequence('2330', path, hidden)
const gross = at('/stock/2330/gross-margin')
assert.deepEqual([gross.prev?.label, gross.current?.label, gross.next?.label, gross.current?.section], ['財報三率', '毛利率', '營業利益率', '獲利'])
const home = at('/stock/2330')
assert.deepEqual([home.prev, home.current?.label, home.next?.label, home.current?.section], [null, '指標速覽', '基本資料', null])
const overview = at('/stock/2330/metrics')
assert.deepEqual([overview.current?.label, overview.next], ['指標總覽', null])
assert.equal(overview.prev?.to, STOCK_METRIC_INDEX.at(-1).children.at(-1).to('2330'))
// 前後頁也不走到個股輪廓；自己開了那一頁，前後照樣從它算起
assert.equal(at('/stock/2330/audit-and-funds').next?.label, '景氣循環度')
const profile = at('/stock/2330/six-dimensions')
assert.deepEqual([profile.prev?.label, profile.current?.label, profile.next?.label], ['查核與資金', '個股輪廓', '景氣循環度'])
const noGrossMargin = new Set(['gross-margin'])
assert.equal(at('/stock/2330/margins', noGrossMargin).next?.label, '營業利益率')
const onHidden = at('/stock/2330/gross-margin', noGrossMargin)
assert.deepEqual([onHidden.prev?.label, onHidden.current?.label, onHidden.next?.label], ['財報三率', '毛利率', '營業利益率'])
assert.deepEqual(at('/stock/2330/no-such-page'), { current: null, prev: null, next: null })
// 目錄裡同一個網址出現兩次的話，findIndex 停在第一個，第二個位置的前後永遠走不到。沒有自己一頁的卡片（slug，現金股利）連到別人的頁，頁序不走它
const indexPaths = STOCK_METRIC_INDEX.flatMap(group => group.children.filter(link => !link.slug).map(link => link.to('2330')))
assert.equal(new Set(indexPaths).size, indexPaths.length, '指標總覽有重複的網址')
// 現金股利卡片（2026-12-21）：釘選代號是 cash-dividend、標題連到配股配息；配股配息頁的前後照舊，下一頁是填權填息
assert.equal(METRIC_INDEX_BY_SLUG.get('cash-dividend')?.to('2330'), '/stock/2330/dividend')
assert.equal(METRIC_INDEX_BY_SLUG.get('dividend')?.label, '現金殖利率')
const dividendPage = at('/stock/2330/dividend')
assert.deepEqual([dividendPage.current?.label, dividendPage.next?.label], ['現金殖利率', '填權填息'])
assert.deepEqual(pageNeighbours([{ label: '甲', to: '/a' }, { label: '乙', to: '/b' }], -1), { prev: null, next: null })
assert.deepEqual(pageNeighbours([{ label: '甲', to: '/a' }, { label: '乙', to: '/b' }], 1), { prev: { label: '甲', to: '/a' }, next: null })

// 搜尋：篩選與個股輪廓上看到的名稱、型錄的俗稱都找得到那一格連去的頁；找不到的回空的（2026-12-24）
Object.assign(globalThis, { findMetricPage, searchKey, metricPageSlug, macroPagePath })
const texts = {
  compositeShareIssuance1y: { name: '近 1 年 綜合股份發行' },
  nonManagerialEmployeeSalaryMean: { name: '非主管全時員工薪資平均數' },
  currentRatio: { name: '流動比率', searchAliases: ['流動比', 'CR'] },
  liveMarketCap: { name: '即時 市值' }
}
const found = text => [...catalogPageSlugs(texts, searchKey(text))]
assert.deepEqual(found('近 1 年 綜合股份發行'), ['composite-share-issuance'])
assert.deepEqual(found('近1年綜合股份發行'), ['composite-share-issuance'])
assert.deepEqual(found('員工薪資'), ['profile'])
assert.deepEqual(found('CR'), ['current-ratio'])
assert.deepEqual(found('市值'), [])
assert.deepEqual([...catalogPageSlugs(null, '本益比')], [])
// 技術指標那一頁的五段各是一張速覽卡片（2026-12-25）：打那一頁的名字找得到，標題連到自己那一段，頁序只走那一頁一次
const technicalCards = STOCK_METRIC_INDEX.flatMap(group => group.children).filter(link => matchesStockNavKeyword(link, searchKey('技術指標')))
assert.deepEqual(technicalCards.map(slugOf), ['kd', 'rsi', 'macd', 'mfi', 'obv'])
assert.ok(technicalCards.every(link => hasPinnableChart(slugOf(link)) && link.to('2330') === `/stock/2330/technical-indicators#stock-${slugOf(link)}`))
assert.ok(!hasPinnableChart('technical-indicators'))
assert.deepEqual([at('/stock/2330/technical-indicators').current?.label, at('/stock/2330/technical-indicators').next?.label], ['技術指標', '距 52 週高點'])
for (const slug of [metricPageSlug('shortToMarginRatio'), metricPageSlug('custodyRatioOver1000Lots'), metricPageSlug('yearsSinceListing')]) assert.ok(indexSlugs.has(slug), `${slug} 不在指標總覽`)

console.log('check-metric-index: ok')
