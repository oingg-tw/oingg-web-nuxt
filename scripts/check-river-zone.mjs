// The one runnable check for app/utils/river-zone.ts: which of the 7 river zones a ratio falls in. Pure, no network.
//
// Run: node scripts/check-river-zone.mjs
import { RIVER_ZONE_NAMES, riverZoneIndex } from '../app/utils/river-zone.ts'

let failures = 0
const assert = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }
const zone = value => RIVER_ZONE_NAMES[riverZoneIndex(value, [7, 9.8, 12.6, 15.4, 18.2, 21])]

assert(zone(6.9) === '低於過去範圍', '低於最下面那條線是低於過去範圍')
assert(zone(7) === '第 1 段', '最下面那條線本身算第 1 段')
assert(zone(9.8) === '第 1 段', '剛好在線上算下面那一段')
assert(zone(9.81) === '第 2 段', '過線就是上面那一段')
assert(zone(14) === '第 3 段', '中間那條是第 3 段')
assert(zone(16) === '第 4 段', '第四條是第 4 段')
assert(zone(21) === '第 5 段', '最上面那條線本身算第 5 段')
assert(zone(21.01) === '高於過去範圍', '高於最上面那條線是高於過去範圍')
assert(zone(9.804) === '第 1 段', '比值先四捨五入到 2 位（9.804 → 9.80，壓線算第 1 段）')
assert(RIVER_ZONE_NAMES[riverZoneIndex(9.8, [7, 9.8049, 12.6, 15.4, 18.2, 21])] === '第 1 段', '倍數也先四捨五入（9.8049 → 9.80）')
assert(zone(6.995) === '第 1 段', '6.995 → 7.00，壓在最下面那條線上算第 1 段')
assert(RIVER_ZONE_NAMES.length === 7, '5 條河道＋河外上下兩塊＝7 個名稱')

console.log(failures ? `\n${failures} 項失敗` : '\n全部通過')
process.exitCode = failures ? 1 : 0
