// 七個頁面：自己住，和放 Airbnb 的六種做法（自己買 buy／當二房東 rent × 不限／日租／月租）。每一頁比什麼、有什麼規定、看房子確認什麼都寫在這裡，
// 畫面在 app.js；build.mjs 也讀這個檔，把標題和說明寫進網頁
export const fmt = (v) => v.toFixed(1).replace('-', '−'), int = (v) => Math.round(v).toLocaleString('en-US')
const one = (v) => Math.round(v * 10) / 10, two = (v) => Math.round(v * 100) / 100 // 比的數字跟畫面上寫的一樣，才不會寫著 3.0 卻不算 3 以上
export const YEAR = 2026 // 三年的成交，最後一個月在哪一年
export const FEW = 10 // 不到 10 家或 10 筆的當作沒有資料
// 淹水模擬圖（水利署的淹水潛勢圖）：水災潛勢資料公開辦法第 8 條寫「僅供防救災使用」，使用者 2026-12-28 同意放，頁面上那句限制要留著。
// 要拿掉就改成 false，重跑 data/make-risk.mjs、build.mjs，圖、社區細節、說明和出處會一起消失
export const FLOOD_SIM = true
export const TYPES = { e: '電梯大樓', p: '公寓', h: '透天' }, ROOMS = { r: '雅房', g: '套房' }, LANDS = ['非都市土地', '國家公園', '休閒農業區', '國家風景區', '其他']
// block 是每一頁共用的：哪種房子（空的是不限）、幾房、看幾年的成交、要不要只留有機會登記民宿的；sub 是二房東租幾房來、分租成什麼。from：從哪一頁走進一區
export const state = { way: 'home', from: 'home', block: { type: '', beds: 0, span: 3, reg: false, group: '' }, sub: { n: 3, as: 'g' }, tab: 'area', sel: '', typed: {}, ticked: {},
  on: {} }

/* ---------- 一區的數字（data/towns.json，data/make.mjs 算的） ----------
   e、p、h 大樓、公寓、透天 [成交筆數, 每坪, 透天總價, 租約份數, 每坪月租, 整戶月租, 租約看幾年]；k 各類每坪單價的第 25、75 百分位
   n 人口、a [五年前的人口, 0～14 歲, 30～39 歲, 65 歲以上]、i 所得中位數（千元）
   b 民宿 [家, 間, 住用率%, 每晚, 一間房一年收]、o 民宿在哪種土地（LANDS 的順序，家，一家可以同時在好幾種）；u 獨立套房（s 是 build.mjs 放的社區摘要）、g 分租套房、r 雅房 [份數, 月租, 看幾年]；q 整戶依房數（2、3、4 房以上），一樣三個
   一年不到 10 份租約的看三年；z 透天依土地 [非都市, 都市]。份數 -1 是很多都在同一棟，不當行情 */
export const liked = (t) => state.block.type || Object.keys(TYPES).reduce((a, k) => t[k][0] > t[a][0] ? k : a) // 房子不限的時候，看那一區成交最多的那一種
export const deal = (t) => { const k = t[liked(t)]; return k[0] >= FEW ? k : null }
const share = (i) => (t) => one(t.a[i] / t.n * 100)
export const inn = (t) => t.b[0] >= FEW && t.b.length > 2 ? t.b : null
// 各區是用門牌坐標分的，新大樓的門牌還沒有坐標
export const newer = (t, type) => t.c === '新竹市' && type === 'e' ? '<br>2024 年以後的新大樓多半沒算進來' : ''
const enough = (a) => a && a[0] >= FEW ? a[1] : null
// 租金看哪一種房子：選了就看選的；不限的看租約最多的那一種，房價也算得出來的優先
const most = (t, ok) => Object.keys(TYPES).filter(ok).reduce((a, k) => !a || t[k][3] > t[a][3] ? k : a, '')
export const leased = (t) => state.block.type || most(t, (k) => t[k][3] >= FEW && t[k][0] >= FEW) || most(t, (k) => t[k][3] >= FEW) || liked(t)
export const rent = (t) => { const k = t[leased(t)]; return enough([k[3], k[5]]) }
export const ping = (t) => { const k = t[leased(t)]; return k[5] / k[4] } // 出租的多半多大（坪）
// 同樣大小買下來多少：透天看總價，大樓、公寓是出租的坪數乘上每坪
export const cost = (t) => { const a = leased(t), k = t[a]; return k[0] < FEW || k[3] < FEW ? null : a === 'h' ? k[2] : Math.round(k[1] * ping(t)) }
export const price = (t) => t.h[0] >= FEW ? t.h[2] : null
export const house = (t) => enough([t.h[3], t.h[5]])
export const sublet = (t) => state.block.type || Object.keys(TYPES).reduce((a, k) => t.q[k][state.sub.n - 2][0] > t.q[a][state.sub.n - 2][0] ? k : a)
export const layer = (t) => `${state.sub.n} 房${state.sub.n === 4 ? '以上' : ''}${TYPES[sublet(t)]}`
export const floor = (t) => enough(t.q[sublet(t)][state.sub.n - 2])
export const room = (t) => enough(t[state.sub.as])
export const times = (t) => floor(t) && room(t) && two(state.sub.n * room(t) / floor(t))

// 條件拉到最寬的那一頭就是不限，不拿來篩
export const loose = (c) => c.range[c.max ? 1 : 0]

// 標題底下那段規定：放得下就一句一行
export const lines = (s) => s.split(/(?<=。)/).map((x) => `<span>${x}</span>`).join('')

/* ---------- 規定與看房清單 ---------- */
export const CHECK = {
  land: ['土地在可以登記民宿的地方', '非都市土地和國家公園可以申請，也要符合當地的土地使用管制；都市計畫裡只有風景特定區、觀光地區、原住民族地區、偏遠和離島地區、休閒農業區和有許可登記證的休閒農場，還有文化資產或有歷史風貌的地區。先看土地使用分區證明。'],
  get use() { return ['使用執照寫的是住宅', state.way === 'rent-day' ? '農舍不行，要農舍和土地的所有權人自己經營才能登記。' : '農舍只有部分地區可以登記，而且你要是農舍和土地的所有權人。'] },
  flat: ['不是公寓大廈裡的一戶', '整棟一起申請，社區的區分所有權人會議也同意，才可以登記。'],
  stairs: ['樓梯、走道、出入口是自己的', '不能跟別家民宿或旅館共用。'],
  size: ['客房在 8 間、240 平方公尺以內', '原住民族地區、觀光地區、偏遠地區、離島、休閒農業區和休閒農場可以到 15 間、400 平方公尺，用農舍的最多 300 平方公尺。客房原則上不能在地下室。'],
  safe: ['消防設備和保險都辦得到', '緊急照明、火災警報器和滅火器都要有，各縣市可能要求更多。還要投保責任保險：每個人傷亡至少 200 萬元，一次事故至少 1,000 萬元。'],
  get self() { return ['你本人實際使用、自己經營，而且只有這一家', `民宿是家庭副業，${state.way === 'rent-day' ? '租' : '買'}來自己不用、只想收錢的，或是用公司的名義，都不能登記。有的縣市還要你把戶籍設在那裡，例如彰化縣。`] },
  term: ['租給要長住的人，每次簽 30 天以上', '不到 30 天，或是給人旅遊、休閒住的，不算一般的租屋。'],
  page: ['訂房頁最短設 30 天', '房客能只訂幾晚或一週，就會被當成日租。只設 30 天還不夠，租給來旅遊的人一樣可能被罰。'],
  rules: ['社區規約沒有限制出租', '簽約之前，先跟管理委員會要規約來看。'],
  deposit: ['押金最多收兩個月', '這是法律定的上限。租約可以用內政部公布的範本。']
}
const MINSU = '都打勾了，再帶著地址去問縣市政府的觀光單位，建築和消防的規定各縣市不一樣。登記下來以前，先登廣告也會被罰。'
const out = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}<span class="vh">（另開新視窗）</span></a>`
const act = (code, name) => out(`https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=${code}`, name)
export const LAW = {
  day: `沒登記就租給人住幾晚或一週，算民宿的罰 10 萬到 100 萬元，算旅館的罰 10 萬到 200 萬元，都會被勒令歇業；只在網路上登廣告，也罰 10 萬到 150 萬元。任何人都可以檢舉，還可能領到獎金。（${act('K0110001', '發展觀光條例')}）`,
  page: `台北市 2023 年有一件：屋主說最短租 30 天，訂房頁卻能只訂一晚，客人也住不到一週，罰了 10 萬元，訴願也沒有成功。決定書寫明，就算簽了月租的約也違法；觀光局 2011 年就解釋過，接受旅客訂房，按月、按年都算旅館業務。（${out('https://laws.gov.taipei/law/LawDecision/ContentExport?id=1539-044', '訴願決定書')}）`,
  sub: `房東沒有書面同意就轉租，房東可以提前把租約終止。沒有許可就經營包租，罰 4 萬到 20 萬元，也不能再做。法條沒有寫幾間才算經營，動手前先問當地的地政單位。（${act('D0060125', '租賃住宅市場發展及管理條例')}）`,
  now: `2026 年 1～9 月，全台查到 1,600 家沒登記的旅館和民宿，罰了 1 億 4,338 萬元。（${out('https://www.cna.com.tw/news/ahel/202610110049.aspx', '中央社報導')}）`,
  minsu: `哪裡可以做民宿、誰可以登記，都寫在${act('K0110012', '民宿管理辦法')}裡。`
}

/* ---------- 每一頁 ---------- */
const INN = {
  rev: { name: () => '一間房一年收', short: '一間房年收', unit: '萬', col: () => '一間房<br>一年收<br>（萬元）', get: (t) => inn(t)?.[4] ?? null, range: [5, 50, 1], text: (v) => `${v} 萬元以上`, cell: fmt },
  inns: { name: () => '登記的民宿', short: '民宿', unit: '家', col: () => '民宿<br>（家）', get: (t) => inn(t)?.[0] ?? null, range: [10, 300, 10], text: (v) => `${v} 家以上`, cell: int },
  nights: { name: () => '一年住滿幾晚', short: '住滿', unit: '晚', col: () => '住滿<br>（晚）', get: (t) => inn(t) && Math.round(t.b[2] * 3.65), range: [30, 180, 5], text: (v) => `${v} 晚以上`, cell: int },
  adr: { name: () => '每晚收多少', short: '每晚', unit: '元', col: () => '每晚<br>（元）', get: (t) => inn(t)?.[3] ?? null, range: [1000, 6000, 100], text: (v) => `${int(v)} 元以上`, cell: int }
}
const { rev, ...inns } = INN
const age = (i, name, range, max) => ({ name: () => `${name}的人`, short: name, unit: '%', col: () => `${name}<br>（%）`, get: share(i), max, range, text: (v) => `占 ${v}% ${max ? '以下' : '以上'}`, cell: fmt })
export const TYPE = () => ({ id: 'type', name: '房子', list: [['', '不限'], ...Object.entries(TYPES)], now: state.block.type, set: (v) => { state.block.type = v; if (v !== 'h') state.block.reg = false } })
// 民宿登記是一個選項，預設不限，什麼都看得到。選了只留透天、而且那一區已經有登記的民宿；看得到日租的頁面才有
export const reg = () => state.block.reg && /day|any/.test(state.way === 'blocks' ? state.from : state.way)
export const REG = () => ({ id: 'reg', name: '民宿登記', list: [['', '不限'], ['1', '有機會']], now: state.block.reg ? '1' : '', set: (v) => { state.block.reg = !!v; state.block.type = v ? 'h' : '' } })
export const MAYBE = '只留透天，而且那一區已經有登記的民宿。這不是保證，要縣市政府看過土地和執照才算數。'
// 日租和月租怎麼分：放 Airbnb 的每一頁都看得到
export const SPLIT = `<h3>日租和月租怎麼分？</h3><table class="split"><thead><tr><td></td><th scope="col">日租</th><th scope="col">月租</th></tr></thead><tbody>${[
  ['租給誰', '旅客，住幾晚或一週', '要長住的人，每次簽 30 天以上'],
  ['先要有', '民宿登記，本人實際使用、自己經營', '一般租約；二房東還要房東書面同意轉租'],
  ['哪種房子', '透天，公寓大廈的一戶不能登記', '大樓、公寓、透天，先看社區規約'],
  ['比什麼', '登記的民宿一間房一年收多少、住滿幾晚', '一年租金占房價多少；二房東比收的是付的幾倍'],
  ['數字從哪來', '觀光署的民宿營運報表，2025 年業者自己申報的', '實價登錄的租約，2025 年 9 月～2026 年 8 月']
].map(([a, b, c]) => `<tr><th scope="row">${a}</th><td>${b}</td><td>${c}</td></tr>`).join('')}</tbody></table><p>分的是租給誰、住來做什麼，不是只看簽幾天。兩邊的數字都不是 Airbnb 上的價錢，Airbnb 沒有公布各地的租金。</p><p>還沒決定就選「不限」：先看房價和月租，買到再決定要不要登記民宿。登記下來以前不能先收旅客，也不能先登廣告。</p><p>一定要能登記的，在「民宿登記」選「有機會」：${MAYBE}</p>`
const few = (what) => (n) => `另外 ${n} 個地方的${what}，沒拿來比`
const AIRBNB = '想放上 Airbnb，選哪裡的房子？'
// 兩個站：自己住的安盈選家、買來出租或當二房東的安盈收租。程式和資料同一份，build.mjs 各出一個資料夾；ask 是另一站介紹它的那幾個字
export const SITES = { home: { name: '安盈選家', host: 'https://home.oingg.com', ask: '自己住？' }, rent: { name: '安盈收租', host: 'https://rent.oingg.com', ask: '想出租？' } }
export const siteOf = (way) => way === 'home' ? 'home' : 'rent'
export const WAYS = {
  home: {
    path: '/', h1: '想買房子住，選哪一區？', title: '想買房子住，選哪一區？',
    desc: '拉總價、坪數、屋齡，每個鄉鎮市區有幾筆成交符合就寫在地圖上，放大就看得到是哪些社區。也比買房要幾年所得、人口增減、年齡和所得。',
    rule: '拉條件，地圖上寫每一區有幾筆成交符合。放大，就看得到是哪些社區。', hatch: true,
    few: (n) => `另外 ${n} 個的資料不夠，沒拿來比`,
    conds: { // 房子的條件（總價、坪數、每坪、屋齡）和這幾樣排在一起，在 blocks.js
      years: { name: () => /[ep]/.test(state.block.type) ? '買 30 坪要幾年所得' : '買一間要幾年所得', short: '幾年所得', unit: '年', col: () => '幾年<br>所得', get: (t) => { const k = deal(t); return k && one((k === t.h ? k[2] : k[1] * 30) / (t.i / 10)) }, max: true, range: [8, 50, 1], text: (v) => `${v} 年以內`, cell: fmt },
      pop: { name: () => '這五年的人口', short: '五年人口', unit: '%', col: () => '五年人口<br>（%）', get: (t) => one((t.n / t.a[0] - 1) * 100), range: [-15, 15, 1], text: (v) => v < 0 ? `減少不到 ${-v}%` : v ? `增加 ${v}% 以上` : '沒有減少', cell: fmt },
      kid: age(1, '0～14 歲', [4, 18, 1]),
      mid: age(2, '30～39 歲', [9, 20, 1]),
      old: age(3, '65 歲以上', [11, 38, 1], true),
      income: { name: () => '所得中位數', unit: '萬', col: () => '所得<br>（萬元）', get: (t) => one(t.i / 10), range: [37, 100, 1], text: (v) => `${v} 萬元以上`, cell: fmt }
    }
  },
  'buy-day': {
    path: '/buy-day', h1: AIRBNB, title: '買房子放 Airbnb 日租，選哪裡？',
    desc: '各鄉鎮市區的民宿一間房一年收多少、住滿幾晚，又有幾筆成交符合你的預算，再算要住滿幾晚才打平。日租要先登記民宿，公寓大廈的一戶不能登記。',
    brief: '要登記、自己經營', rule: '要登記民宿：本人實際使用、自己經營，一人一家。公寓大廈的一戶不能登記。',
    few: few('民宿或成交太少'), law: ['沒登記會怎樣？', 'day', 'now', 'minsu'],
    conds: { rev, ...inns }, // 自己買的還有房子的條件（總價、坪數、每坪、屋齡），在 blocks.js
    fields: ['price', 'down', 'rate', 'years', 'fit', 'rooms', 'adr', 'cost', 'fix'],
    visit: { head: '看房子時確認', groups: [['', ['self', 'land', 'use', 'flat', 'stairs', 'size', 'safe']]], end: MINSU }
  },
  'buy-month': {
    path: '/buy-month', h1: AIRBNB, title: '買房子放 Airbnb 月租，選哪裡？',
    desc: '租給要長住的人，哪裡的租金占房價比較高？看各鄉鎮市區的月租，又有幾筆成交符合你的預算，再算月租收多少才打平。',
    brief: '只租給長住的人', rule: '租給要長住的人，每次簽 30 天以上。租給旅客，按月訂房也可能被當成沒登記的旅館。',
    few: few('成交或租約太少、或集中在同一棟'), law: ['被當成沒登記的旅館會怎樣？', 'page', 'day', 'now'],
    conds: {
      yield: { name: () => '一年租金占房價', short: '租金占房價', unit: '%', col: () => '一年租金<br>占房價<br>（%）', get: (t) => rent(t) && cost(t) && one(rent(t) * 12 / cost(t) / 100), range: [1, 5, .1], text: (v) => `${fmt(v)}% 以上`, cell: fmt },
      rent: { name: () => '整間月租', unit: '元', col: () => '整間<br>月租<br>（元）', get: rent, range: [5000, 60000, 1000], text: (v) => `${int(v)} 元以上`, cell: int },
      lease: { name: () => '一年簽了幾份租約', short: '租約', unit: '份', col: () => '租約<br>（份）', get: (t) => { const k = t[leased(t)]; return k[3] >= FEW && k[6] === 1 ? k[3] : null }, range: [10, 300, 10], text: (v) => `${v} 份以上`, cell: int }
    },
    fields: ['price', 'down', 'rate', 'years', 'fit', 'let', 'fix'],
    visit: { head: '看房子時確認', groups: [['', ['term', 'page', 'rules', 'deposit']]], end: '' }
  },
  'rent-day': {
    path: '/rent-day', h1: AIRBNB, title: '當二房東做 Airbnb 日租，選哪裡？',
    desc: '跟房東租房子、登記民宿來日租，哪裡收得回房租？看各鄉鎮市區的整間月租和民宿收入，再算要住滿幾晚才打平。',
    brief: '要登記、自己經營', rule: '要登記民宿：房東出同意書，本人實際使用、自己經營。公寓大廈的一戶不能登記。',
    few: few('民宿或租約太少、或集中在同一棟'), law: ['沒登記會怎樣？', 'day', 'now', 'minsu'],
    pick: () => [REG(), TYPE()],
    conds: { rev, pay: { name: () => '整間月租', unit: '元', col: () => '整間<br>月租<br>（元）', get: rent, max: true, range: [10000, 80000, 1000], text: (v) => `${int(v)} 元以下`, cell: int }, ...inns },
    fields: ['pay', 'years2', 'fit', 'rooms', 'adr', 'cost', 'fix'],
    visit: { head: '簽約之前確認', groups: [
      ['跟房東談', [['房東願意出同意書', '土地和房子都要有所有權人同意使用的證明，才能用你的名字登記民宿。'], ['租約夠長，也寫明可以做民宿', '租約結束、不能再用這棟房子，民宿登記也會被廢止，裝潢帶不走。']]],
      ['看房子', ['self', 'land', 'use', 'flat', 'stairs', 'size', 'safe']]], end: MINSU }
  },
  'rent-month': {
    path: '/rent-month', h1: AIRBNB, title: '當二房東做 Airbnb 月租，選哪裡？',
    desc: '房東書面同意轉租，一間一間分租出去，收的是付的幾倍？看各鄉鎮市區的整戶月租和雅房、套房月租，再算每間收多少才打平。',
    brief: '只租長住、房東要同意', rule: '房東書面同意轉租，租給要長住的人，每次 30 天以上。租給旅客，按月訂房也可能被當成沒登記的旅館。長期當生意做，要開公司、領包租業許可。',
    few: few('租約太少或集中在同一棟'), law: ['沒照規定會怎樣？', 'sub', 'page', 'day', 'now'],
    pick: () => [
      { ...TYPE(), name: '跟房東租' },
      { id: 'n', name: '房數', list: [[2, '2 房'], [3, '3 房'], [4, '4 房以上']], now: state.sub.n, set: (v) => { state.sub.n = +v } },
      { id: 'as', name: '分租成', list: Object.entries(ROOMS), now: state.sub.as, set: (v) => { state.sub.as = v } }
    ],
    conds: {
      times: { name: () => '收的是付的幾倍', short: '收的是付的', unit: '倍', col: () => '收的是<br>付的<br>（倍）', get: times, range: [.8, 2.4, .1], text: (v) => `${fmt(v)} 倍以上`, cell: (v) => v.toFixed(2) },
      floor: { name: () => '付給房東', unit: '元', col: () => '付給<br>房東<br>（元）', get: floor, max: true, range: [8000, 80000, 1000], text: (v) => `${int(v)} 元以下`, cell: int },
      room: { name: () => `分租一間${ROOMS[state.sub.as]}`, get short() { return `一間${ROOMS[state.sub.as]}` }, unit: '元', col: () => '分租<br>一間<br>（元）', get: room, range: [3000, 20000, 500], text: (v) => `${int(v)} 元以上`, cell: int }
    },
    fields: ['pay', 'years2', 'fit', 'rooms', 'let', 'fix'],
    visit: { head: '簽約之前確認', groups: [
      ['跟房東談', [['房東寫了同意轉租', '要書面的，轉租的時候也要拿給房客看。'], ['轉租的租約寫清楚', '寫上你跟房東租的範圍、租到什麼時候，還有什麼情況會提前終止。'], ['簽完 30 天內通知房東', '要用書面通知。'], ['現在的隔間是合法的', '想改隔間，先問房東和當地的建築管理單位。']]],
      ['當生意做', [['有公司和包租業的許可', '要開公司、繳保證金、請有資格的管理人員，領到登記證才能開始。']]],
      ['租給房客', ['term', 'page', 'rules', 'deposit']]], end: '' }
  }
}
// 日租、月租不限：兩邊的條件都列，有一種符合就亮；規定兩邊都寫
const both = (own, o) => { const m = WAYS[`${own}-month`], d = WAYS[`${own}-day`]; return { h1: AIRBNB, brief: '日租、月租怎麼分？', few: few('資料不夠'), pick: () => [REG(), ...m.pick()], conds: { ...m.conds, ...d.conds }, sets: [m, d].map((w) => Object.keys(w.conds)), law: ['沒照規定會怎樣？', ...new Set([...m.law, ...d.law].filter((k) => k in LAW))], ...o } }
WAYS['buy-any'] = both('buy', {
  path: '/', title: '買房子放 Airbnb，選哪裡？',
  desc: '先看房價、成交和月租，買到再決定要不要登記民宿。各鄉鎮市區的租金占房價多少、民宿一間房一年收多少，放大就看得到社區和週邊。',
  rule: '大樓、公寓、透天都先看，買到再決定怎麼租。月租租給要長住的人，每次簽 30 天以上；租給旅客，按月訂房也可能被當成沒登記的旅館。日租要先登記民宿：本人實際使用、自己經營，一人一家，公寓大廈的一戶不能登記。'
})
WAYS['rent-any'] = both('rent', {
  path: '/rent', title: '當二房東做 Airbnb，選哪裡？',
  desc: '日租和月租一起看：分租收的是付的幾倍、登記的民宿一間房一年收多少，還有付給房東的月租。放大到一區，看週邊有什麼。',
  rule: '日租要登記民宿：房東出同意書，本人實際使用、自己經營，公寓大廈的一戶不能登記。月租要房東書面同意轉租，租給要長住的人，每次 30 天以上；租給旅客，按月訂房也可能被當成沒登記的旅館。長期當生意做，要開公司、領包租業許可。'
})
for (const [way, w] of Object.entries(WAYS)) w.title += `｜${SITES[siteOf(way)].name}`
// 一打開列出哪幾個條件，全部不限：先幫人設一個數字，沒亮的地方看起來就像不能買。自己住、自己買的在 blocks.js
export const start = (way, keys) => { state.on[way] = Object.fromEntries(keys.map((k) => [k, loose(WAYS[way].conds[k])])) }
for (const [way, keys] of Object.entries({ 'rent-any': ['times', 'rev', 'floor'], 'rent-day': ['rev', 'pay', 'inns'], 'rent-month': ['times', 'floor', 'room'] })) start(way, keys)
