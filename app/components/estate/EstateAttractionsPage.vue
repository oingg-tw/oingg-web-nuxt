<!-- 安盈收租、安盈轉租的 /attractions，兩站同一頁：外國客去過哪些縣市、景點，台灣人常去哪些地方。data 是伺服器整理的（server/api/estate/visits.get.ts）：換一種旅客，比例、順序、連結跟著換 -->
<script setup lang="ts">
import type { Site, Visits } from '~/utils/estate/types.ts'
import { int } from '~/utils/estate/ways.ts'

const { site, data } = defineProps<{ site: Site; data: Visits }>()
useHubPageSeo({
  title: '觀光客都去哪裡？',
  description: `2025 年 ${int(data.n)} 位受訪的來台旅客去過哪些縣市、最喜歡哪些景點，可以換成日本、韓國、有住民宿的等 ${data.kinds.length - 1} 種旅客看；台灣人國內旅遊常去的 ${data.trips.length} 個地方，可以選縣市。`,
  path: `/${site}/attractions`,
  breadcrumbs: [
    { label: '首頁', to: `/${site}` },
    { label: '觀光客去的景點', to: `/${site}/attractions` }
  ]
})
const CUT = 5 // 5% 以上的，地圖才量得到離多遠

// 網址記得選了什麼，重新整理、上一頁回來都還在。先畫預設的（跟建置時一樣），再照網址換
const who = ref('')
const kind = ref('')
const what = ref('')
const county = ref('')
const sort = ref('went')
onMounted(() => {
  const q = new URLSearchParams(location.search)
  const one = (name: string, list: string[]) => list.find((v) => v === q.get(name)) ?? ''
  who.value = one('who', ['tw'])
  what.value = one('what', ['spot'])
  kind.value = one(
    'from',
    data.kinds.map((k) => k.name)
  )
  county.value = one('county', data.counties)
  watch(
    [who, kind, what, county],
    () => {
      const to = new URLSearchParams(
        who.value
          ? { who: who.value, ...(county.value && { county: county.value }) }
          : { ...(kind.value && { from: kind.value }), ...(what.value && { what: what.value }) }
      )
      history.replaceState(history.state, '', location.pathname + (`${to}` && `?${to}`))
    },
    { flush: 'sync' }
  )
})

const guest = computed(() => data.kinds.find((k) => k.name === kind.value)!)
const title = computed(() => (guest.value.i ? (guest.value.name === '有住民宿' ? '有住民宿的' : guest.value.name) : ''))
const share = (v: number) => (v && v < 0.5 ? '不到 1' : Math.round(v))
const shires = computed(() =>
  data.shires
    .map(([name, l]) => {
      const [went, others, more] = l[guest.value.i]!
      return { name, went, others, more }
    })
    .sort((a, b) => b.went - a.went)
)
const spots = computed(() =>
  data.spots
    .map((o) => ({ ...o, went: o.p[guest.value.i]!, liked: o.f[guest.value.i]! }))
    .filter((o) => o.went >= 1)
    .sort((a, b) => (sort.value === 'liked' && (b.liked ?? 0) - (a.liked ?? 0)) || b.went - a.went)
)
const trips = computed(() => data.trips.filter((t) => !county.value || t[1] === county.value))
const map = (o: { went: number; at: string }) => (o.at && o.went >= CUT ? `${site === 'estate' ? '/estate/buy' : '/lease/rent'}?at=${o.at}&from=${encodeURIComponent(kind.value)}` : undefined)
const count = computed(() => {
  const { n, liked } = guest.value
  const asked = `受訪的 ${int(n)} 位${title.value}`
  if (what.value)
    return `${asked}旅客，1% 以上的人去過的有 ${spots.value.length} 個；最喜歡哪裡，${liked < 30 ? '回答的不到 30 位，樣本太少，不列' : `有 ${int(liked)} 位回答`}。`
  return kind.value === '有住民宿'
    ? `受訪的 ${int(n)} 位把民宿列為主要住宿之一。住宿可以選好幾種，約一半的人也住旅館；問卷沒有問民宿在哪個縣市。`
    : `${asked}旅客，去過各縣市的有幾 %。`
})
</script>

<template>
  <EstatePaperPage :site="site" look="doc gut">
    <h1>觀光客都去哪裡？</h1>
    <fieldset class="seg">
      <legend class="vh">哪一種觀光客？</legend>
      <label><input v-model="who" type="radio" name="who" value="" />外國客</label>
      <label><input v-model="who" type="radio" name="who" value="tw" />台灣人</label>
    </fieldset>
    <section class="abroad" :hidden="!!who">
      <p>觀光署 2025 年 1～12 月訪問了 {{ int(data.n) }} 位來台灣的旅客，含中國大陸和港澳。這裡列的是裡面有幾&nbsp;% 的人去過每個縣市、每個景點。</p>
      <label class="who"
        >哪一種旅客<select v-model="kind" class="from">
          <option v-for="k in data.kinds" :key="k.name" :value="k.name">{{ k.name || '全部' }}（{{ int(k.n) }} 人）</option>
        </select>
      </label>
      <fieldset class="seg what">
        <legend class="vh">看縣市還是景點？</legend>
        <label><input v-model="what" type="radio" name="what" value="" />縣市</label>
        <label><input v-model="what" type="radio" name="what" value="spot" />景點</label>
      </fieldset>
      <p class="count" role="status">{{ count }}</p>
      <table v-if="!what" class="seen shires">
        <thead>
          <tr>
            <th scope="col">縣市</th>
            <th scope="col">去過 %</th>
            <th scope="col" :hidden="!kind">其他旅客 %</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in shires" :key="s.name">
            <th scope="row">{{ s.name }}<small :hidden="!s.more">比其他旅客常去</small></th>
            <td :class="{ more: s.more }">{{ share(s.went) }}</td>
            <td :hidden="!kind">{{ kind ? share(s.others) : '' }}</td>
          </tr>
        </tbody>
      </table>
      <table v-else class="seen spots">
        <thead>
          <tr>
            <th scope="col">景點</th>
            <th
              v-for="[id, name] in [
                ['went', '去過 %'],
                ['liked', '最喜歡 %']
              ]"
              :key="id"
              scope="col"
              :aria-sort="sort === id ? 'descending' : undefined"
            >
              <button type="button" @click="sort = id">{{ name }}</button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="o in spots" :key="o.name + o.where">
            <th scope="row">
              <NuxtLink v-if="map(o)" :to="map(o)">{{ o.name }}</NuxtLink>
              <a v-else-if="o.at">{{ o.name }}</a>
              <template v-else>{{ o.name }}</template>
              <small>{{ o.where }}</small>
            </th>
            <td>{{ o.went }}</td>
            <td>{{ o.liked === null ? '－' : o.liked.toFixed(1) }}</td>
          </tr>
        </tbody>
      </table>

      <h2>這些數字怎麼看？</h2>
      <p>
        這是受訪的人裡的比例，沒有加權，不是來台灣的人次，也不等於全部旅客的比例。各地來的人數差很多，人數少的，差幾個百分點不一定真的有差：印度只有
        {{ data.few }} 位回答最喜歡哪裡，差一個人就差 {{ (100 / data.few).toFixed(1) }} 個百分點。
      </p>
      <p>
        縣市的比例，是去過那裡至少一個地方的人，一個人只算一次；哪個景點算哪個縣市照問卷分，所以東北角海岸算在基隆市。寫「比其他旅客常去」的，去過的至少
        10 位，比其他旅客多出來的也超過抽樣誤差的三倍。
      </p>
      <p>有住民宿的旅客去過哪個縣市，不等於住在那裡，也不能拿來算那裡的民宿有多少外國客。</p>
      <p>去過可以選好幾個，最喜歡只選一個，所以最喜歡的數字小很多。去過的人少、最喜歡的比例卻高，是去的人裡喜歡它的多。</p>
      <p>
        外國客多，不代表那裡的房子能做日租。最多人去的景點多半在台北市，台北市登記的民宿只有
        {{ data.taipei }} 家。日租要先登記民宿，公寓大廈的一戶不能登記，看<NuxtLink :to="`/${site}/rules#day`">日租的規定</NuxtLink>。
      </p>
      <p>景點只列 1% 以上的。問卷裡寫「其他景點」的不是一個地方，沒有列。寫「地圖上沒有」的，是查不到位置，不是沒有人去。</p>
      <h2>走到景點幾分鐘，怎麼算的？</h2>
      <p>
        有 5% 以上的人去過，才拿來算房子走過去要幾分鐘：照開放街圖（OpenStreetMap）上的路、人行道和天橋一路算過去，一分鐘走 80
        公尺，等紅綠燈、爬坡的時間沒有算。多數景點只有一個點，寫「走到中心點」；問卷寫的是一整個地方的，例如陽明山、內湖，那個點只是其中一處。
      </p>
      <p>
        有範圍的，走到範圍的邊就算到。寫「走到計畫用地」的，是都市計畫圖上的那一塊，含沒有開放的地方；寫「走到老街」「走到湖邊」的，地圖上只有那一塊，不是整個景點。阿里山、太平山、武陵、溪頭、杉林溪、柴山的範圍是整片山林，東北角海岸從新北市一路到宜蘭縣，都不拿來量。林口、中壢、埔里問卷寫的是整個地方，地圖上標在那一區的中間，也不拿來量。
      </p>
      <details>
        <summary>有範圍的 {{ data.drawn.length }} 個，畫的是哪裡？</summary>
        <p>開放街圖（OpenStreetMap）是志工畫的地圖，不是官方的範圍。用兩邊門牌推出來的路，左右差大約 20 公尺。</p>
        <ul class="small">
          <li v-for="line in data.drawn" :key="line">{{ line }}</li>
        </ul>
      </details>
    </section>
    <section class="trips" :hidden="!who">
      <p>觀光署 2025 年調查台灣人的國內旅遊。這裡列的是每 100 趟裡，有幾趟去過。</p>
      <label class="who"
        >縣市<select v-model="county" class="from shire">
          <option value="">全台</option>
          <option v-for="c in data.counties" :key="c" :value="c">{{ c }}</option>
        </select>
      </label>
      <p class="count" role="status">{{ county || '全台' }} 0.5% 以上的有 {{ trips.length }} 個。</p>
      <table class="seen">
        <thead>
          <tr>
            <th scope="col">景點</th>
            <th scope="col">去過 %</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="[name, c, p] in trips" :key="name + c">
            <th scope="row">
              {{ name }}<small :hidden="!!county">{{ c }}</small>
            </th>
            <td>{{ p.toFixed(1) }}</td>
          </tr>
        </tbody>
      </table>

      <h2>這些數字怎麼看？</h2>
      <p>這是旅次的比例，用 {{ int(data.asked) }} 趟的調查加權算的。一趟去了好幾個地方，每個都算，所以全部加起來超過 100%。</p>
      <p>只列 0.5% 以上的，再少的樣本太少。列出來的，差 0.1、0.2 也不一定真的有差。澎湖、金門、連江沒有 0.5% 以上的。</p>
      <p>外國客那邊是幾 % 的人去過，這邊是每 100 趟有幾趟，兩邊的數字不能放在一起比。</p>
      <p>
        調查只寫到縣市，還沒有位置，所以不能像外國客那邊點進地圖。去玩的人多，也不代表那裡的房子能做日租，看<NuxtLink :to="`/${site}/rules#day`"
          >日租的規定</NuxtLink>。
      </p>
    </section>
    <h2>資料來源</h2>
    <ul class="small">
      <li>
        交通部觀光署（2026）<EstateOutLink to="https://data.gov.tw/dataset/94141">歷年來臺旅客消費及動向調查</EstateOutLink>，比例是照逐筆問卷算的
      </li>
      <li>
        交通部觀光署（2026）<EstateOutLink to="https://data.gov.tw/dataset/94140">歷年國人旅遊狀況調查</EstateOutLink>，比例是照逐筆問卷加權算的
      </li>
      <li v-for="s in data.sources" :key="s.name">
        <template v-if="s.open"
          >{{ s.who }}（{{ s.year }}）<EstateOutLink :to="s.url">{{ s.name }}</EstateOutLink>
        </template>
        <template v-else
          >一部分景點的範圍（{{ s.year }}）：<EstateOutLink :to="s.url">© OpenStreetMap contributors</EstateOutLink>，依 ODbL 授權使用</template>
      </li>
    </ul>
    <p class="small">
      此開放資料依政府資料開放授權條款（Open Government Data License）進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。<EstateOutLink
        to="https://data.gov.tw/license"
        >政府資料開放授權條款</EstateOutLink>
    </p>
    <p><NuxtLink :to="`/${site}`">回到首頁</NuxtLink></p>
  </EstatePaperPage>
</template>
