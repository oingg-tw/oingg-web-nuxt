// The one runnable check for app/utils/data-sources.ts：依機關分組、順序照數據中台，沒有開放授權的（null 或不認得的代碼）不歸在開放資料。
// Run: node scripts/check-data-sources.mjs
import assert from 'node:assert/strict'
import { dataSourceGroups } from '../app/utils/data-sources.ts'

const source = (provider, datasetName, license, attribution = provider) => ({ provider, attribution, datasetName, datasetUrl: null, license })
const groups = dataSourceGroups([
  source('證交所', '沒有授權的', null),
  source('央行', '利率', 'gov_open_data_v1'),
  source('證交所', '基本資料', 'gov_open_data_v1', '證交所（登記機關：證期局）'),
  source('證交所', '新授權', 'some_new_license')
])
assert.deepEqual(groups.map(group => group.provider), ['證交所', '央行'])
assert.deepEqual(groups[0].open.map(entry => [entry.attribution, entry.items.map(item => item.datasetName)]), [['證交所（登記機關：證期局）', ['基本資料']]])
assert.deepEqual(groups[0].others.map(item => item.datasetName), ['沒有授權的', '新授權'])
assert.deepEqual(groups[1].others, [])
console.log('PASS: data sources')
