// 側欄面向的順序存在 cookie（2026-12-06，對照使用者給的側欄設計文件盤點出來的）：伺服器讀得到，排過順序的人第一個畫面就是自己排的，
// 側欄與速覽卡片不會在畫出來之後再換位置（原本存 localStorage，掛載後才讀）。下架的面向濾掉，新加的接在最後（app/composables/app/useFacetOrder.ts）
// Run: 本機 dev（:3000）開著，node scripts/check-facet-order.mjs（BASE= 換伺服器）
import assert from 'node:assert/strict'

const base = process.env.BASE ?? 'http://localhost:3000'
// 連結是網址的代稱（composition 是 distribution-composition、premium 是 premium-discount）；cookie 存的是 key，下面用到的幾個 key 跟代稱一樣
const facets = ['price', 'distributions', 'distribution-composition', 'expenses', 'returns', 'size', 'premium-discount', 'liquidity', 'holders']
// 伺服器 HTML 裡每個面向連結第一次出現的位置：側欄（或手機的「目錄」面板）在速覽卡片之前，同一份順序
async function firstSeen(cookie) {
  const response = await fetch(`${base}/etf/0050`, { headers: cookie ? { cookie } : {} })
  assert.equal(response.status, 200, '/etf/0050 回 200')
  const html = await response.text()
  return Object.fromEntries(facets.map(key => [key, html.indexOf(`href="/etf/0050/${key}"`)]))
}
const encode = order => `etf-facet-order=${encodeURIComponent(JSON.stringify(order))}`

const plain = await firstSeen()
assert.ok(facets.every(key => plain[key] > 0), '每個面向都有連結')
assert.ok(plain.distributions < plain.returns && plain.returns < plain.size, '沒存過：照預設順序（配息在報酬率前、報酬率在規模前）')

const mine = await firstSeen(encode(['size', 'returns']))
assert.ok(mine.size < mine.returns && mine.returns < mine.distributions, '存過「規模、報酬率」：伺服器畫的第一個畫面就是這個順序，其餘照預設接在後面')

const stale = await firstSeen(encode(['nope', 'holders']))
assert.ok(stale.holders < stale.distributions, '存的順序裡下架的面向（nope）濾掉，認得的照存的排')

const broken = await firstSeen('etf-facet-order=not-json')
assert.ok(broken.distributions < broken.returns, 'cookie 壞掉就照預設')
console.log('PASS: facet order from the cookie is in the server HTML')
