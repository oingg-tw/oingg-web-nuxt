// 出好的資料檔：跟原始檔對得起來、欄位沒有壞掉、離設施多遠重算一次
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { FAR } from '../../../app/utils/estate/ways.ts'
import { file } from '../files.mjs'
import { isHome } from '../make/make-use.mjs'
import {
  BASE,
  PHONE,
  SAMPLE,
  app,
  blocks,
  cnt,
  done,
  gap,
  inPhone,
  leases,
  letting,
  live,
  n,
  num,
  on,
  open,
  read,
  text,
  total,
  town,
  towns
} from './kit.mjs'

test('沒有社區的縣市：成交筆數加起來一樣', async () => {
  const by = {}
  for (const t of live) if (!t.s[1] && /基隆|宜蘭|連江/.test(t.c)) by[t.c] = [(by[t.c]?.[0] ?? 0) + t.s[2], (by[t.c]?.[1] ?? 0) + t.s[3]]
  for (const [c, [a, b]] of Object.entries(by)) assert.equal(a, b, c + '的筆數')
})

test('抽的那幾區：筆數跟總表寫的一樣', async () => {
  for (const t of SAMPLE) assert.equal(cnt(t), t.s[2], t.t + '的筆數')
})

// 0. towns.json 跟原始檔對得起來（有原始檔的電腦才跑）；公開的檔不帶不到 10 家、10 筆的數字
test('總表跟原始檔一樣，公開的檔不帶不到 10 筆的數字', { skip: !existsSync(file('in/map.json')) && '這台電腦沒有原始檔' }, async () => {
  const csv = (f) =>
    read(`in/${f}.csv`)
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((l) => l.split(','))
  const raw = new Map(JSON.parse(read('in/map.json')).towns.map((t) => [t.c + t.t, t]))
  const spots = csv('homestay-zones').filter((r) => r[5])
  const none = Math.round((spots.reduce((s, r) => s + +r[9], 0) / spots.reduce((s, r) => s + +r[4], 0)) * 100) // 沒有非都市土地圖的金門、連江不算
  for (const f of ['EstateLetFacts', 'EstateSources'])
    assert(app(`components/estate/${f}.vue`).includes(`全台登記的民宿有 ${none}% `), `${f}：四種分區都不在的是 ${none}%`)
  // 房價與月租：數據核心中臺的兩份
  const hm = JSON.parse(read('in/hm-2026-08.json'))
  const [Y, M] = hm.yearMonth.split('-').map(Number)
  const when = `${M === 12 ? Y : Y - 1} 年 ${(M % 12) + 1} 月～${Y} 年 ${M} 月`
  for (const f of ['EstateMapPage', 'EstateStartPage']) assert(app(`components/estate/${f}.vue`).includes('行情：' + when), f + ' 的期間')
  const by = (d) => new Map(d.townships.filter((t) => t.townshipName).map((t) => [n(t.countyName + t.townshipName), t]))
  const price = by(hm)
  const lets = by(JSON.parse(read('in/rents-2026-08.json')))
  const NAME = {
    e: ['電梯大樓', 'elevator_building'],
    p: ['公寓', 'apartment'],
    h: ['透天', 'townhouse'],
    u: ['獨立套房', 'private_suite'],
    g: ['分租套房', 'shared_suite'],
    r: ['分租雅房', 'shared_room']
  }
  const near = (a, b, d) => Math.abs(a - b) <= d
  const letOf = (k, a, bed = 'total') => {
    const x = lets.get(k).rents.find((x) => (x.rentalType === NAME[a][1] || x.buildingGroup === NAME[a][1]) && x.bedroomGroup === bed)
    return x.medianMonthlyRentNtdNullReason === 'concentrated_samples'
      ? [-1, 0, 3]
      : x.medianMonthlyRentNtd === null
        ? [x.rentSampleCount, 0, 3]
        : [x.rentSampleCount, Math.round(x.medianMonthlyRentNtd), x.rentWindowMonths / 12]
  }
  let sales = 0
  const inns = new Map()
  {
    let c
    let span
    for (const line of read('in/occupancy-2025.txt').split(/\r?\n/)) {
      const h = line.match(/^\f?\s*(\S+)\s+各鄉鎮民宿\s+營運報表/)
      if (h) {
        c = n(h[1])
        continue
      }
      if (/各縣市民宿營運報表/.test(line)) c = null
      const p = line.match(/資料期間：\s*\d+\s*年\s*(\d+)\s*月\s*至\s*\d+\s*年\s*(\d+)\s*月/)
      if (p) span = `${p[1]}-${p[2]}`
      const r = line.match(/^\f?\s*[\d.]+%\s+(\S+)\s+([\d,]+)\s+([\d,]+)\s+([\d.]+)%\s+[\d,]+\s+([\d,]+)\s+([\d,]+)/)
      if (r && c && span === '1-12') inns.set(c + n(r[1]), r)
    }
  }
  for (const t of towns) {
    const m = raw.get(t.c + t.t)
    const k = t.c + t.t
    assert.deepEqual([t.n, ...t.a, t.i], [m.n, m.n5, m.y, m.m, m.o, m.i], t.t)
    for (const [a, name] of [
      ['e', '電梯大樓'],
      ['p', '公寓'],
      ['h', '透天']
    ]) {
      const [c, v, y] = letOf(k, a)
      assert.deepEqual([t[a][3], t[a][5], t[a][6]], [c, v, y], k + name + '的月租')
      ;['bedroom_2', 'bedroom_3', 'bedroom_4_over'].forEach((q, i) => assert.deepEqual(t.q[a][i], letOf(k, a, q), k + name + q))
      const b = price.get(k).buildingGroups.find((b) => b.buildingGroup === NAME[a][1])
      const c1 = a === 'h' ? b.totalPriceSampleCount : b.pricePerSqmSampleCount
      const per = 3.305785 / 1e4
      sales += c1
      if (v)
        assert(
          b.medianRentPerSqm === null ? t[a][4] === 0 && b.rentPerSqmSampleCount !== c : near(t[a][4], b.medianRentPerSqm * 3.305785, 0.51),
          k + name + '每坪月租'
        )
      if (b.medianPricePerSqmNullReason === 'concentrated_samples') assert.deepEqual([t[a].slice(0, 3), t.k[a]], [[-1, 0, 0], undefined], k + name)
      else if (b.medianPricePerSqm === null || (a === 'h' && b.medianTotalPriceNtd === null))
        assert(t[a][0] >= 0 && t[a][0] < 10 && !t[a][1] && !t[a][2] && !t.k[a], k + name)
      else
        assert(
          t[a][0] === c1 &&
            c1 >= 10 &&
            near(t[a][1], b.medianPricePerSqm * per, 0.051) &&
            near(t.k[a][0], b.p25PricePerSqm * per, 0.051) &&
            near(t.k[a][1], b.p75PricePerSqm * per, 0.051) &&
            (a === 'h' ? near(t.h[2], b.medianTotalPriceNtd / 1e4, 0.51) : t[a][2] === 0),
          k + name
        )
    }
    ;['non_urban', 'urban'].forEach((g, i) => {
      const z = price.get(k).townhouseZoningGroups.find((z) => z.zoningGroup === g)
      assert.deepEqual(
        t.z[i],
        z.medianTotalPriceNtd
          ? [z.totalPriceSampleCount, Math.round(z.medianTotalPriceNtd / 1e4)]
          : [z.medianTotalPriceNtdNullReason === 'concentrated_samples' ? -1 : z.totalPriceSampleCount],
        k + g
      )
    })
    for (const a of ['u', 'g', 'r']) assert.deepEqual(t[a], letOf(k, a), k + NAME[a][0])
    const s = inns.get(t.c + t.t)
    if (t.b[0] >= 10 && num(s?.[2] ?? 0))
      assert.deepEqual(t.b.slice(2), [+s[4], num(s[5]), Math.round(num(s[6]) / (num(s[2]) / 365) / 1e3) / 10], t.t)
    else assert.equal(t.b.length, 2, t.t)
    if (t.o) assert.ok(t.o.every((x) => x <= t.b[0]) && t.o.reduce((a, x) => a + x) >= t.b[0], t.t + '的土地') // 每一家至少算進一種
  }
  assert(app('components/estate/EstateSources.vue').includes(`共 ${sales.toLocaleString('en-US')} 筆`), `頁面上的筆數應該是 ${sales}`)
  {
    const e = hm.townships.map((t) => t.buildingGroups.find((b) => b.buildingGroup === 'elevator_building'))
    const sum = (k) => e.reduce((s, b) => s + (b[k] ?? 0), 0)
    assert(near(sum('parkingBreakdownMissingCount') / sum('transactionCount'), 0.4, 0.02), '大樓四成沒有寫車位多少錢')
    const lost = hm.townships
      .filter((t) => !t.townshipName)
      .map((t) => [
        t.countyName,
        ...t.buildingGroups.filter((b) => ['total', 'elevator_building'].includes(b.buildingGroup)).map((b) => b.townshipUnassignedCount)
      ])
    assert(
      app('components/estate/EstateSources.vue').includes(
        `沒有坐標的 ${lost.reduce((s, l) => s + l[1], 0)} 筆沒算進來；裡面有 ${lost.find((l) => l[0] === '新竹市')[2]} 筆是新竹市的大樓`
      ),
      '分不出區的筆數'
    )
  }
})

test('沒有社區的區只有那幾個縣市', async () => {
  let n = 0
  let blank = []
  for (const t of live) {
    if (!t.s[1]) {
      blank.push(t.t)
      continue
    }
    n++
  }
  assert.ok(n >= 270, `有社區的只有 ${n} 區`)
  console.log(n, '區有社區，沒有的', blank.length)
})

// 租約的檔：抽三區，欄位都對、份數跟全國那一份寫的一樣；離得近的沒有社區抄，走路幾分鐘也不能比直線短。金門的街道在自己的檔裡，沒有租約的區看得到週邊
test('租約的檔：欄位都對，份數跟全國那一份一樣', async () => {
  let n = 0
  for (const name of ['台北市萬華區', '台中市西屯區', '花蓮縣花蓮市']) {
    const t = town(name)
    const d = await leases(t)
    assert.equal(d.lease, 1)
    assert.equal(total(d.list.map((g) => g.s.length)), letting[live.indexOf(t)].s[5], name)
    assert.ok(!d.road, '街道從 base/ 讀')
    d.list.forEach((g, i) => {
      n++
      assert.ok(
        g.a &&
          'eph'.includes(g.k) &&
          g.s.length &&
          g.s.every(
            ([m, f, size, beds, rent, kind]) =>
              m >= 24 && m <= 36 && f !== undefined && size > 0 && beds >= 0 && rent > 0 && [0, 1, 2, 3].includes(kind)
          ),
        JSON.stringify(g)
      )
      const w = d.walk.mrt
      const m = w?.m[i]
      if (m && m <= 25 && d.poi.mrt)
        assert.ok(
          m * 80 >= Math.min(...d.poi.mrt.map(([, x, z]) => Math.hypot(x - g.x, z - g.z) * 100)) - 400,
          `${name} ${g.a} 走到捷運 ${m} 分鐘比直線短`
        )
    })
  }
  console.log(n, '個有租約的門牌，檔案都對')
  for (const [name, say] of [
    ['金門縣金城鎮', /份租約/],
    ['宜蘭縣羅東鎮', /只看得到週邊/]
  ]) {
    const p = await open(`/rent-month?at=${town(name).s[0]}`, PHONE)
    assert.match(await text(p, '.sum'), say)
    assert.ok((await inPhone(p)) >= 0.65)
    assert.ok(
      await p.evaluate(() => {
        const c = document.querySelector('.streets canvas:last-child')
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        const s = new Set()
        for (let i = 0; i < d.length; i += 400) s.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])
        return s.size > 8
      }),
      name + '的街道沒有畫'
    )
    await done(p)
  }
})

// 抽四區：檔案齊、沒有壞掉的數字、名稱不是人名（每一區的在 build.mjs 出檔時驗）；畫面抽三區把社區點過
test('社區的檔：沒有壞掉的數字，名稱不是人名', async () => {
  const name = /負責人|先生|女士|[<>?%]|等[\d一二三四五六七八九十]+[人戶名位]/
  let n = 0
  for (const t of ['新北市板橋區', '花蓮縣花蓮市', '南投縣埔里鎮', '宜蘭縣羅東鎮'].map(town)) {
    const d = await blocks(t)
    assert.equal(d.list.length, t.s[1], t.t)
    assert.equal(d.i, live.indexOf(t))
    assert.ok(!d.poi.lot || !/雲林|台東|金門|澎湖|連江|屏東|新竹市/.test(t.c), t.t + '：停車場太少，不該列')
    assert.ok(
      Object.values(d.poi)
        .flat()
        .every(
          ([a, x, z, l]) =>
            a && !/[<>&]/.test(a) && Number.isFinite(x + z) && (!l || (l.length >= 6 && l.length % 2 === 0 && l.every(Number.isFinite)))
        ),
      t.t + '的設施'
    )
    assert.equal((await fetch(`${BASE}/${t.s[0]}`)).status, t.s[1] ? 200 : 404)
    assert.ok(d.ring && (t.t === '烏坵鄉' || Object.values(d.road).some(Boolean)), t.t + '的街道')
    assert.ok(!d.risk.length || (await fetch(`${BASE}/risk/${t.s[0].replace('/', '-')}.json`)).ok, t.t + '的災害範圍')
    for (const g of d.list) {
      n++
      assert.ok(
        Number.isFinite(g.x + g.z) &&
          g.s.length &&
          g.s.every(
            (s) =>
              (s.length === 7 ||
                (s.length === 8 && s[7] === 1) ||
                (s.length < 12 &&
                  s[7] <= 1 &&
                  s[8] > 0 &&
                  s[8] < s[2] + 0.2 &&
                  s[9] >= 0 &&
                  s[9] < s[8] &&
                  (s.length === 10 || (g.k !== 'h' && s[10] >= 0 && s[10] < 100)))) &&
              s[4] >= 0 &&
              s.every((v) => v !== null)
          ) &&
          typeof g.org === 'boolean' &&
          (g.k === 'h') === Number.isInteger(g.gap) &&
          g.a &&
          !name.test(g.a + (g.nm ?? '')),
        t.t + JSON.stringify(g).slice(0, 200)
      )
    }
  }
  console.log(n, '個社區的檔案都對')
})

// 走路幾分鐘（make/make-walk.py）：不會比直線短，也不會比直線最近的那一個還近；地圖塗的格子跟社區的分鐘數對得起來。嫌惡設施（build.mjs 先算好的）照直線重算一次
test('走路幾分鐘：不會比直線短，嫌惡設施照直線重算一樣', async () => {
  const line = (g, l) => Math.min(...l.map(([, x, z]) => Math.hypot(x - g.x, z - g.z) * 100))
  let n = 0
  let differ = 0
  let harm = 0
  for (const [site, names] of [
    ['home', ['新北市板橋區', '花蓮縣花蓮市']],
    ['estate', ['新北市瑞芳區', '宜蘭縣礁溪鄉']]
  ])
    for (const name of names) {
      const t = town(name)
      const f = t.s[0].replace('/', '-')
      const d = await blocks(t, site)
      const { seen = [], ...walk } = d.walk
      assert.equal(seen.length > 0, site === 'estate')
      assert.equal('inn' in walk, site === 'estate' && JSON.parse(read('dots.json'))[d.i].length > 0)
      const cells = async (k, w) => {
        const r = await fetch(`${on[site]}/walk/${f}-${k}.bin`)
        const b = new Uint8Array(await r.arrayBuffer())
        const [x, z, a, c] = w.box
        assert.ok(r.ok && b.length === a * c, name + k)
        return (g) => {
          const i = Math.floor(g.x * 2) - x
          const j = Math.floor(g.z * 2) - z
          return i < 0 || j < 0 || i >= a || j >= c ? 0 : b[j * a + i]
        }
      }
      assert.deepEqual(Object.keys(d.far).sort(), [...FAR].filter((k) => d.poi[k]).sort(), name)
      for (const [k, w] of Object.entries(d.far))
        d.list.forEach((g, i) => {
          if (i % 9) return
          const to = ([, x, z, l]) => (l ? gap(g.x, g.z, l) : Math.hypot(x - g.x, z - g.z) * 100)
          const l = d.poi[k].map((p) => [p[0], to(p)])
          const m = Math.min(...l.map((p) => p[1]))
          const least = (v) => Math.floor((Math.max(0, v) * 1.3) / 80)
          harm++
          assert.ok(
            w.m[i] >= least(m - 6) && w.m[i] <= least(m + 6) && l.some(([n, v]) => n === w.n[w.i[i]] && v < m + 3),
            `${name} ${g.a} 離${k} ${Math.round(m)} 公尺，寫成 ${w.n[w.i[i]]} ${w.m[i]} 分鐘`
          )
        })
      for (const [k, w] of [...Object.entries(walk), ...seen.map((w, i) => ['seen' + i, w])]) {
        const at = w.box && k !== 'renew' && (await cells(k, w)) // 都更案只寫幾分鐘，地圖不塗
        const l = d.poi[k]
        d.list.forEach((g, i) => {
          if (g.x < d.box[0] || g.x > d.box[2] || g.z < d.box[1] || g.z > d.box[3]) return /* 門牌落在這一區外面的幾個，這一區的檔沒有它旁邊的設施 */
          const m = w.m[i] ?? null
          if (l && m !== null && m <= 25) {
            /* 再遠的，那個設施可能在隔壁區、不在這一區的檔裡 */ assert.ok(
              m * 80 >= line(g, l) - ({ mrt: 400, rail: 650, hsr: 80 }[k] ?? 1),
              `${name} ${g.a} ${k} ${m} 分鐘比直線還短`
            )
            assert.ok(
              ['mrt', 'rail', 'hsr'].includes(k) /* 走到出入口，不是站的那個點；make-walk.py 自己驗過 */ ||
                !l.some((p) => p[0] === w.n[w.i[i]]) ||
                m * 80 >=
                  line(
                    g,
                    l.filter((p) => p[0] === w.n[w.i[i]])
                  ) -
                    1
            )
          }
          if (k === 'renew') return
          const v = at?.(g) ?? 0
          const far = v ? v - 1 : 31
          n++
          if (Math.abs(far - Math.min(31, m ?? 31)) > 2) differ++
        })
      }
    }
  assert.ok(n > 30000 && differ / n < 0.02, `格子和社區差 2 分鐘以上的有 ${differ}／${n}`)
  console.log('走路幾分鐘：不比直線短，地圖的格子和社區差 2 分鐘以上的', differ, '／', n, '；嫌惡設施重算', harm, '個都對')
})

test('特殊交易的名單放進來了（data/in/special-sales.csv，make/make-worth.mjs），頁面才能寫不算', async () => {
  assert.ok(
    JSON.parse(read('blocks/index.json')).special > 0,
    '親友這類特殊交易的名單還沒放進來（data/in/special-sales.csv，make/make-worth.mjs），頁面已經寫不算，先別發布'
  )
})

test('只有住家：登記成商業、辦公、工業的不算，辦公大樓不在社區裡', async () => {
  for (const use of ['住家用', '住商用', '農舍']) assert.equal(isHome(use), true, use)
  for (const use of ['商業用', '辦公用', '工業用', '農業用']) assert.equal(isHome(use), false, use)
  for (const use of ['', '其他', '見其它登記事項']) assert.equal(isHome(use), null, use)
  assert.equal(isHome('農業用', 3), true, '有房間的農舍')
  const d = await blocks(town('台北市內湖區'))
  assert.ok(!d.list.some((g) => g.nm === '國揚洲際企業總部'))
})
