// app/utils/business-group.ts：集團股的樹、答句與全市場那一頁的字（2026-12-07）。資料是業務中台 DEV 的真回應（2026-12-07 01:35，數據中台 4324616d）：
// 2330（自動分群、三層）、1303（台塑集團，家族合併）、2618（長榮集團，人工對照）、2317（鴻海集團，人工對照加三層）、3008（不屬於集團）
// Run: node scripts/check-business-group.mjs
import assert from 'node:assert/strict'
import { businessGroupAnswer, businessGroupGovernmentNote, businessGroupPreview, businessGroupSize, businessGroupTree, businessGroupsAnswer, largestBusinessGroup } from '../app/utils/business-group.ts'
import { formatMoney } from '../shared/utils/number-format.ts'
import { stockMetricPath } from '../shared/utils/metric-pages.ts'

// Nuxt 自動匯入的，node 直接跑要自己掛
globalThis.formatMoney = formatMoney

const [tsmc, nanya, eva, foxconn, largan] = [{"symbol":"2330","asOf":"2026-09-30","group":{"key":"auto-2330","name":"台積電集團","head":{"symbol":"2330","name":"台積電"},"source":"auto","members":[{"symbol":"2330","name":"台積電","relation":"head","parent":null,"evidence":[]},{"symbol":"3016","name":"嘉晶","relation":"controlled","parent":"3707","evidence":["嘉晶 的財報把 漢磊 列為母公司"]},{"symbol":"3374","name":"精材","relation":"controlled","parent":"2330","evidence":["精材 的財報把 台積電 列為具重大影響之投資者"]},{"symbol":"3443","name":"創意","relation":"controlled","parent":"2330","evidence":["創意 的財報把 台積電 列為對創意公司採用權益法之投資者"]},{"symbol":"3707","name":"漢磊","relation":"controlled","parent":"5347","evidence":["漢磊 的財報把 世界 列為對本集團具有重大影響力之個體"]},{"symbol":"5347","name":"世界","relation":"controlled","parent":"2330","evidence":["世界 的財報把 台積電 列為具重大影響之投資者（註）"]},{"symbol":"6789","name":"采鈺","relation":"controlled","parent":"2330","evidence":["台積電 的合併子公司，持股 67%"]}]}},{"symbol":"1303","asOf":"2026-09-30","group":{"key":"formosa-plastics","name":"台塑集團","head":{"symbol":"1301","name":"台塑"},"source":"curated","members":[{"symbol":"1301","name":"台塑","relation":"head","parent":null,"evidence":[]},{"symbol":"1303","name":"南亞","relation":"family","parent":null,"evidence":["台塑、南亞 一起投資 10 家關聯企業，南亞 把 台塑 列為其他關係人","南亞、台化 一起投資 9 家關聯企業，南亞 把 台化 列為其他關係人"]},{"symbol":"1326","name":"台化","relation":"family","parent":null,"evidence":["南亞、台化 一起投資 9 家關聯企業，南亞 把 台化 列為其他關係人"]},{"symbol":"1434","name":"福懋","relation":"controlled","parent":"1326","evidence":["福懋 的財報把 台化 列為最終母公司"]},{"symbol":"2408","name":"南亞科","relation":"controlled","parent":"1303","evidence":["南亞 集團持股 26.3%"]},{"symbol":"3532","name":"台勝科","relation":"controlled","parent":"1301","evidence":["台塑 集團持股 29.06%"]},{"symbol":"4438","name":"廣越","relation":"controlled","parent":"1434","evidence":["廣越 的財報把 福懋 列為具重大影響之投資者－本公司之法人董事"]},{"symbol":"6505","name":"台塑化","relation":"controlled","parent":"1301","evidence":["台塑 集團持股 28.56%"]},{"symbol":"8046","name":"南電","relation":"controlled","parent":"1303","evidence":["南亞 的合併子公司，持股 61.36%"]},{"symbol":"8131","name":"福懋科","relation":"controlled","parent":"2408","evidence":["南亞科 集團持股 32%"]}]}},{"symbol":"2618","asOf":"2026-09-30","group":{"key":"evergreen","name":"長榮集團","head":{"symbol":"2603","name":"長榮"},"source":"curated","members":[{"symbol":"2603","name":"長榮","relation":"head","parent":null,"evidence":[]},{"symbol":"2211","name":"長榮鋼","relation":"controlled","parent":"2603","evidence":["長榮鋼 的財報把 長榮 列為具重大影響之投資者"]},{"symbol":"2607","name":"榮運","relation":"controlled","parent":"2603","evidence":["長榮 集團持股 40.36%（經 長榮海運(股)公司）"]},{"symbol":"2618","name":"長榮航","relation":"curated","parent":null,"evidence":["人工對照表：長榮航把長榮列為其他關係人，長榮持股長榮航 7.43%；長榮鋼把長榮列為具重大影響之投資者，長榮持股 19%"]},{"symbol":"2645","name":"長榮航太","relation":"controlled","parent":"2618","evidence":["長榮航 的合併子公司，持股 55.05%"]}]}},{"symbol":"2317","asOf":"2026-09-30","group":{"key":"foxconn","name":"鴻海集團","head":{"symbol":"2317","name":"鴻海"},"source":"curated","members":[{"symbol":"2317","name":"鴻海","relation":"head","parent":null,"evidence":[]},{"symbol":"2258","name":"鴻華先進-創","relation":"controlled","parent":"2317","evidence":["鴻海 集團持股 45%（經 鴻海精密工業股份有限公司）"]},{"symbol":"2328","name":"廣宇","relation":"controlled","parent":"2317","evidence":["鴻海 集團持股 21%（經 鴻海精密工業股份有限公司）"]},{"symbol":"2354","name":"鴻準","relation":"curated","parent":null,"evidence":["人工對照表：群創把鴻海列為其他關係人；鴻海經子公司持有鴻準 10%～18%、京鼎 13%"]},{"symbol":"3413","name":"京鼎","relation":"curated","parent":null,"evidence":["人工對照表：群創把鴻海列為其他關係人；鴻海經子公司持有鴻準 10%～18%、京鼎 13%"]},{"symbol":"3481","name":"群創","relation":"curated","parent":null,"evidence":["人工對照表：群創把鴻海列為其他關係人；鴻海經子公司持有鴻準 10%～18%、京鼎 13%"]},{"symbol":"6196","name":"帆宣","relation":"controlled","parent":"6414","evidence":["帆宣 的財報把 樺漢 列為最終母公司"]},{"symbol":"6414","name":"樺漢","relation":"controlled","parent":"2317","evidence":["鴻海 集團持股 23%（經 鴻揚、鴻元、寶鑫及鴻棋公司）"]},{"symbol":"6416","name":"瑞祺電通","relation":"controlled","parent":"6414","evidence":["樺漢 的合併子公司，持股 32.5%"]},{"symbol":"6451","name":"訊芯-KY","relation":"controlled","parent":"2317","evidence":["訊芯-KY 的財報把 鴻海 列為最終控制者"]},{"symbol":"6861","name":"睿生光電","relation":"controlled","parent":"3481","evidence":["群創 的合併子公司，持股 49%"]}]}},{"symbol":"3008","asOf":null,"group":null}]

const shape = nodes => nodes.map(node => [node.name, node.tags.join('、'), node.current, shape(node.children)])

// 樹：集團頭第一層排最前；家族合併、人工對照進來的也在第一層；上層也在集團裡的掛在它底下
assert.deepEqual(shape(businessGroupTree(nanya.group, '1303')), [
  ['台塑', '集團頭', false, [['台勝科', '', false, []], ['台塑化', '', false, []]]],
  ['南亞', '', true, [['南亞科', '', false, [['福懋科', '', false, []]]], ['南電', '', false, []]]],
  ['台化', '', false, [['福懋', '', false, [['廣越', '', false, []]]]]]
])
assert.deepEqual(shape(businessGroupTree(eva.group)).map(([name, tags, , kids]) => [name, tags, kids.map(kid => kid[0])]), [
  ['長榮', '集團頭', ['長榮鋼', '榮運']],
  ['長榮航', '人工對照', ['長榮航太']]
])
// 台積電集團：嘉晶在漢磊底下、漢磊在世界底下，三層
const tsmcTree = businessGroupTree(tsmc.group, '2330')
assert.equal(tsmcTree.length, 1)
assert.equal(tsmcTree[0].current, true)
assert.deepEqual(tsmcTree[0].children.find(node => node.name === '世界').children[0].children.map(node => node.name), ['嘉晶'])
// 依據照上游的句子；集團頭沒有依據
assert.equal(tsmcTree[0].evidence, '')
assert.ok(tsmcTree[0].children.find(node => node.name === '采鈺').evidence.includes('67%'))
// 每一家都在樹上，不多不少
const count = nodes => nodes.reduce((sum, node) => sum + 1 + count(node.children), 0)
for (const response of [tsmc, nanya, eva, foxconn]) assert.equal(count(businessGroupTree(response.group)), response.group.members.length)
// 上層不在名單裡（或指向自己）的當第一層，不會掉
assert.equal(count(businessGroupTree({ ...eva.group, members: eva.group.members.map(member => member.symbol === '2645' ? { ...member, parent: '9999' } : member) })), 5)

// 答句
assert.equal(businessGroupAnswer(nanya, '南亞'), '南亞屬於台塑集團（集團頭：台塑），集團裡有 10 家上市櫃公司；南亞持有其中的南亞科、南電。')
assert.equal(businessGroupAnswer(tsmc, '台積電'), '台積電是台積電集團的集團頭，集團裡有 7 家上市櫃公司。')
assert.equal(businessGroupAnswer(eva, '長榮航'), '長榮航屬於長榮集團（集團頭：長榮），集團裡有 5 家上市櫃公司；長榮航持有其中的長榮航太。')
assert.equal(businessGroupAnswer({ ...foxconn, symbol: '6414' }, '樺漢'), '樺漢屬於鴻海集團（集團頭：鴻海），集團裡有 11 家上市櫃公司；樺漢持有其中的帆宣、瑞祺電通。')
assert.equal(businessGroupAnswer(largan, '大立光'), '財報附註裡找不到跟大立光同集團的上市櫃公司。')
assert.equal(businessGroupAnswer(null, '大立光'), null)
for (const [response, name] of [[nanya, '南亞'], [tsmc, '台積電'], [eva, '長榮航']]) assert.ok(businessGroupAnswer(response, name).length <= 80)

// 全市場那一頁
assert.equal(businessGroupsAnswer({ asOf: '2026-09-30', entries: [foxconn.group, nanya.group, eva.group] }), '從財報附註串出 3 個集團、26 家上市櫃公司，最多的是鴻海集團 11 家。')
assert.equal(businessGroupsAnswer({ asOf: null, entries: [] }), null)

// 合計市值（數據中台 715181d0，業務中台照轉之後才有；數字照數據中台 12-07 說的前幾名的大小）：答句講最大的那一群與收盤日，不靠上游的順序
const capped = [
  { ...nanya.group, marketCap: 4_195_400_000_000, marketCapDate: '2026-12-04' },
  { ...foxconn.group, marketCap: 4_213_300_000_000, marketCapDate: '2026-12-04' },
  { ...eva.group, marketCap: 1_234_560_000_000, marketCapDate: '2026-11-20' }
]
assert.equal(largestBusinessGroup(capped).name, '鴻海集團')
assert.equal(businessGroupsAnswer({ asOf: '2026-09-30', entries: capped }), '從財報附註串出 3 個集團、26 家上市櫃公司，照合計市值排，最大的是鴻海集團 4.213兆元（2026-12-04 收盤）。')
assert.ok(businessGroupsAnswer({ asOf: '2026-09-30', entries: [{ ...capped[1], name: '日月光投控集團', marketCap: 59_498_765_432_100 }] }).length <= 80)
// 只有部分有合計市值：講有的那幾群裡最大的；都沒有就退回家數
assert.equal(largestBusinessGroup([{ ...foxconn.group, marketCap: null }, capped[2]]).name, '長榮集團')
assert.equal(largestBusinessGroup([foxconn.group, nanya.group]), null)
// 列上的灰字：日期跟答句一樣就不寫，不一樣才寫；沒有合計市值只寫家數
assert.equal(businessGroupSize(capped[1], '2026-12-04'), '11 家・合計市值 4.213兆元')
assert.equal(businessGroupSize(capped[2], '2026-12-04'), '5 家・合計市值 1.235兆元（2026-11-20）')
assert.equal(businessGroupSize({ ...nanya.group, marketCap: null, marketCapDate: null }, '2026-12-04'), '10 家')
assert.equal(businessGroupSize(nanya.group, null), '10 家')
assert.equal(businessGroupPreview(nanya.group), '集團頭 台塑 1301・南亞、台化、福懋、南亞科、台勝科…')
assert.equal(businessGroupPreview(eva.group, 9), '集團頭 長榮 2603・長榮鋼、榮運、長榮航、長榮航太')


// 全市場那一頁：搜到的幾家都標出來
assert.deepEqual(businessGroupTree(foxconn.group, new Set(['3481', '6861'])).flatMap(function walk(node) { return [node.current ? node.name : null, ...node.children.flatMap(walk)] }).filter(Boolean), ['群創', '睿生光電'])

// 公股事業（數據中台 f4043963）：2002 是業務中台 DEV 的真回應（12-07；當時公股的兩個鍵是照它說的補上，同日晚上業務中台轉發之後對過，
// 成員與依據一字不差，只有合計市值是每天的數字），2880 不屬於任何集團
const steel = {"symbol":"2002","asOf":"2026-09-30","group":{"key":"auto-2002","name":"中鋼集團","head":{"symbol":"2002","name":"中鋼"},"source":"auto","members":[{"symbol":"2002","name":"中鋼","relation":"head","parent":null,"evidence":[],"isGovernmentControlled":true},{"symbol":"1535","name":"中宇","relation":"controlled","parent":"2002","evidence":["中宇的財報把中鋼列為母公司"],"isGovernmentControlled":false},{"symbol":"1723","name":"中碳","relation":"controlled","parent":"2002","evidence":["中碳的財報把中鋼列為母公司"],"isGovernmentControlled":false},{"symbol":"2013","name":"中鋼構","relation":"controlled","parent":"2002","evidence":["中鋼構的財報把中鋼列為母公司"],"isGovernmentControlled":false},{"symbol":"2014","name":"中鴻","relation":"controlled","parent":"2002","evidence":["中鴻的財報把中鋼列為母公司"],"isGovernmentControlled":false},{"symbol":"3663","name":"鑫科","relation":"controlled","parent":"2002","evidence":["鑫科的財報把中鋼列為最終母公司"],"isGovernmentControlled":false},{"symbol":"4590","name":"富田-創","relation":"controlled","parent":"2002","evidence":["富田-創的財報把中鋼列為具重大影響的投資者"],"isGovernmentControlled":false},{"symbol":"9930","name":"中聯資源","relation":"controlled","parent":"2002","evidence":["中聯資源的財報把中鋼列為母公司"],"isGovernmentControlled":false}],"marketCap":307619440000,"marketCapDate":"2026-12-04"},"governmentControl":{"evidence":"經濟部是中鋼的董事（中鋼財報），政府機構持股 20.1%（2026 年 3 月股權分散表）"}}
const huanan = {"symbol":"2880","asOf":null,"group":null,"governmentControl":{"evidence":"財政部主管的公股金控；公股行庫在股權分散表算金融機構（28.12%），政府機構只有 2.94%（2026 年 4 月）"}}
assert.equal(businessGroupAnswer(steel, '中鋼'), '中鋼是公股事業，也是中鋼集團的集團頭，集團裡有 8 家上市櫃公司。')
assert.equal(businessGroupAnswer({ ...steel, symbol: '2013' , governmentControl: null }, '中鋼構'), '中鋼構屬於中鋼集團（集團頭：中鋼），集團裡有 8 家上市櫃公司。')
assert.equal(businessGroupAnswer(huanan, '華南金'), '華南金是公股事業；財報附註裡找不到跟它同集團的上市櫃公司。')
assert.equal(businessGroupAnswer({ ...nanya, governmentControl: { evidence: '（假設）' } }, '南亞'), '南亞是公股事業，屬於台塑集團（集團頭：台塑），集團裡有 10 家上市櫃公司；南亞持有其中的南亞科、南電。')
for (const [response, name] of [[steel, '中鋼'], [huanan, '華南金'], [{ ...foxconn, symbol: '6414', governmentControl: { evidence: '' } }, '樺漢']]) assert.ok(businessGroupAnswer(response, name).length <= 80)
// 依據掛在樹上這一家底下、標「公股」；同集團其他家只有標籤（依據端點只給被問的那一家）
const steelTree = businessGroupTree(steel.group, '2002', businessGroupGovernmentNote(steel))
assert.deepEqual(steelTree[0].tags, ['集團頭', '公股'])
assert.equal(steelTree[0].note, '公股：經濟部是中鋼的董事（中鋼財報），政府機構持股 20.1%（2026 年 3 月股權分散表）')
assert.ok(steelTree[0].children.every(node => !node.tags.includes('公股') && !node.note))
assert.equal(businessGroupGovernmentNote(huanan), '公股：財政部主管的公股金控；公股行庫在股權分散表算金融機構（28.12%），政府機構只有 2.94%（2026 年 4 月）')
assert.equal(businessGroupGovernmentNote(tsmc), '')
// 全市場那一頁的樹：有標籤、沒有依據
assert.deepEqual(businessGroupTree(steel.group, new Set(['2002']))[0].note, '')

// 篩選結果「所屬集團」的格子：連到集團股那一頁的這一家（不是集團頭）
assert.equal(stockMetricPath('5347', 'businessGroup.EOD'), '/business-groups#c-5347')
// 同一天的政府機構持股比例：股東結構頁的表格有政府機構那一類
assert.equal(stockMetricPath('2412', 'governmentHoldingRatio.EOD'), '/stock/2412/holders')

console.log('PASS: business group')
