// 三個檢查一次跑完，不用一個等一個：check.mjs 有七十幾段，各開各的頁、互不相干，拆給六個程式，誰先做完誰拿下一段；check-features.mjs 同時跑。
// check-zoom.mjs 要量每一格畫面，電腦忙的時候不準，等前面的都跑完才跑。
// 用法：node estate/build.mjs && node estate/check/all.mjs。只看哪一段，直接跑那一個檢查就好
import { fork } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const at = f => fileURLToPath(new URL(f, import.meta.url)), start = performance.now(), mins = () => `${((performance.now() - start) / 60000).toFixed(1)} 分`
const text = readFileSync(at('check.mjs'), 'utf8'), file = ts.createSourceFile('check.mjs', text, ts.ScriptTarget.Latest), parts = []
// 最外層的大括號和 for 各是一段；宣告的東西每一個程式都要有，留在原地
// for (… of [甲, 乙]) 再拆成甲一段、乙一段：無障礙那一圈一種畫面就要好幾分鐘
const body = file.statements.map(n => {
  const from = n.getStart(file), s = text.slice(from, n.end), line = file.getLineAndCharacterOfPosition(from).line + 1; if (!ts.isBlock(n) && !ts.isForOfStatement(n) && !ts.isForStatement(n)) return /^(console\.log|await browser\.close)/.test(s) ? '' : s
  const l = n.expression, each = l && ts.isArrayLiteralExpression(l) && !l.elements.some(ts.isSpreadElement) ? l.elements.map(e => `${text.slice(from, l.getStart(file))}[${e.getText(file)}]${text.slice(l.end, n.end)}`) : [s]
  return each.map(s => `PARTS[${parts.push({ line, size: s.length * (s.includes('analyze()') ? 5 : 1) })}] = async () => { ${s} }`).join('\n')
})
const queue = parts.map((p, i) => [p.size, i + 1]).sort((a, b) => b[0] - a[0]).map(([, i]) => i), lost = [], again = [] // again：電腦忙的時候慢半拍也會沒過，最後單獨再跑一次，還是不過才算
const END = `\nconst ask = () => new Promise(r => { process.once('message', r); process.send('下一段') })
for (let l; l = await ask();) try { await PARTS[l]() } catch (e) { process.send([l, \`check.mjs 第 \${LINES[l - 1]} 行那一段：\${e.message}\`]) }
await browser.close(); process.disconnect()`
const run = (f, more) => new Promise(done => { let said = ''; const c = fork(f, { silent: true, ...more }); for (const s of [c.stdout, c.stderr]) s.on('data', d => { said += d }); c.on('message', m => { if (m === '下一段') c.send(queue.shift() ?? 0); else if (m) { again.push(m[0]); console.log(more?.last ? '✗' : '等一下再跑一次：', m[1]); if (more?.last) lost.push(m[1]) } }); c.on('exit', code => { if (code) { lost.push(f); console.log(`✗ ${f}\n${said.slice(-3000)}`) } done() }) })
async function share(i, more) { const f = at(`part-${i}.tmp.mjs`); writeFileSync(f, `const PARTS = {}, LINES = ${JSON.stringify(parts.map(p => p.line))}\n` + body.join('\n') + END); await run(f, more); rmSync(f) }
await Promise.all([run(at('check-features.mjs')).then(() => console.log('check-features 跑完', mins())), ...Array.from({ length: 6 }, (_, i) => share(i))]); if (again.length) { queue.push(...again); await share(6, { last: true }) }
console.log(`check 跑完，${parts.length} 段`, mins()); await run(at('check-zoom.mjs')); console.log('check-zoom 跑完', mins())
if (lost.length) { console.log(`${lost.length} 個沒過`); process.exit(1) } console.log('全部都過', mins())
