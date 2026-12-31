// 選家、收租的檢查一次跑完，約十五分鐘。用法：node scripts/sites/export.mjs && node scripts/estate/check/all.mjs
// 只跑一個主題：node --test scripts/estate/check/lines.test.mjs；只跑名字裡有某個字的，再加 --test-name-pattern=捷運
// 上線後看真的那兩份：LIVE=1 node --test --test-concurrency=1 "scripts/estate/check/*.test.mjs"
import { spawn } from 'node:child_process'
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const DIR = 'scripts/estate/check/'
const MEMO = join(tmpdir(), 'estate-checks-passed.json') // 哪幾個過了；重跑的時候只跑沒過的
const run = (...args) => new Promise((done) => spawn(process.execPath, args, { stdio: 'inherit' }).on('exit', done))
const tests = (n) => run('--test', `--test-concurrency=${n}`, `--test-rerun-failures=${MEMO}`, DIR + '*.test.mjs')

rmSync(MEMO, { force: true })
const [first, features] = await Promise.all([tests(6), run(DIR + 'check-features.mjs')])
const again = first && (await tests(1)) // 電腦忙的時候慢半拍也會沒過，單獨再跑一次，還是不過才算
rmSync(MEMO, { force: true })
const zoom = await run(DIR + 'check-zoom.mjs') // 要量每一格畫面，等前面的都跑完才準
const lost = [again && '*.test.mjs', features && 'check-features.mjs', zoom && 'check-zoom.mjs'].filter(Boolean)
console.log(lost.length ? `沒過：${lost.join('、')}` : '全部都過')
process.exit(lost.length ? 1 : 0)
