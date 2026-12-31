// postcss-site-scope.mjs 的自我檢查：子站的樣式只在自己的網站生效
//   node scripts/check-site-scope.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import siteScope, { scoped } from '../postcss-site-scope.mjs'

const own = ':where([data-site="estate"])'
assert.equal(scoped('.card h2', 'estate'), `${own} .card h2`)
assert.equal(scoped('*', 'estate'), `${own} *`)
assert.equal(scoped(':root.dark', 'estate'), `:root${own}.dark`)
assert.equal(scoped('html.dark .card', 'estate'), `html${own}.dark .card`)
assert.equal(scoped('.dark .moon', 'estate'), `.dark${own} .moon`)
assert.equal(scoped(':where(.dark) i', 'estate'), `:where(.dark)${own} i`)
assert.equal(scoped('.darker', 'estate'), `${own} .darker`)

// 只動那兩份；@keyframes 裡的 from、to 不動
const run = (file, name) => {
  const rule = { selectors: ['.card', 'body'], parent: { name } }
  siteScope().Once({ source: { input: { file } }, walkRules: each => each(rule) })
  return rule.selectors
}
assert.deepEqual(run('C:\\x\\app\\assets\\css\\estate.css', 'media'), [`${own} .card`, `${own} body`])
assert.deepEqual(run('/x/app/assets/css/estate.css?vue&type=style', 'media'), [`${own} .card`, `${own} body`])
assert.deepEqual(run('/x/app/assets/css/main.css', 'media'), ['.card', 'body'])
assert.deepEqual(run('/x/app/assets/css/estate.css', 'keyframes'), ['.card', 'body'])

// 樣式改名、版面忘了放 data-site，整站就沒有樣式
for (const site of ['company', 'estate']) assert.ok(readFileSync(`app/layouts/${site}.vue`, 'utf8').includes(`'data-site': '${site}'`), `app/layouts/${site}.vue 要放 data-site`)
console.log('site scope: ok')
