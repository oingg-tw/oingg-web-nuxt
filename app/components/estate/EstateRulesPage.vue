<!-- 安盈收租、安盈轉租的 /rules，兩站同一頁：日租和月租怎麼分，各有什麼規定。改之前先對條文原文 -->
<script setup lang="ts">
import type { Site } from '~/utils/estate/types.ts'
import { MAYBE, WAYS } from '~/utils/estate/ways.ts'

const { site } = defineProps<{ site: Site }>()
useHubPageSeo({
  title: '日租和月租怎麼分？有什麼規定？',
  description: '想當房東，日租要先登記民宿，月租是租給要長住的人。自己買的、跟房東租來的各要什麼，沒照規定會罰多少，每一條都附法條。',
  path: `/${site}/rules`,
  breadcrumbs: [
    { label: '首頁', to: `/${site}` },
    { label: '規定', to: `/${site}/rules` }
  ]
})
</script>

<template>
  <EstatePaperPage :site="site" look="doc gut">
    <h1>日租和月租怎麼分？有什麼規定？</h1>
    <p>分的是租給誰、住來做什麼，不是只看簽幾天。</p>
    <table class="split">
      <thead>
        <tr>
          <td></td>
          <th scope="col">日租</th>
          <th scope="col">月租</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">租給誰</th>
          <td>旅客，住幾晚或一週</td>
          <td>要長住的人，每次簽 30 天以上</td>
        </tr>
        <tr>
          <th scope="row">先要有</th>
          <td>民宿登記，本人實際使用、自己經營</td>
          <td>一般租約；二房東還要房東書面同意轉租</td>
        </tr>
        <tr>
          <th scope="row">哪種房子</th>
          <td>透天，公寓大廈的一戶不能登記</td>
          <td>大樓、公寓、透天，先看社區規約</td>
        </tr>
        <tr>
          <th scope="row">比什麼</th>
          <td>登記的民宿一間房一年收多少、住滿幾晚</td>
          <td>一年租金占房價多少；二房東比收的是付的幾倍</td>
        </tr>
        <tr>
          <th scope="row">數字從哪來</th>
          <td>觀光署的民宿營運報表，2025 年業者自己申報的</td>
          <td>實價登錄的租約，2025 年 9 月～2026 年 8 月</td>
        </tr>
      </tbody>
    </table>
    <p>兩邊的數字都不是 Airbnb 上的價錢，Airbnb 沒有公布各地的租金。</p>
    <p>還沒決定就選「不限」：先看房價和月租，買到再決定要不要登記民宿。登記下來以前不能先收旅客，也不能先登廣告。</p>
    <p id="reg">一定要能登記的，在地圖的「民宿登記」選「有機會」：{{ MAYBE }}</p>

    <h2 id="day">做日租，有什麼規定？</h2>
    <h3>自己買的房子</h3>
    <p>{{ WAYS['buy-day'].rule }}</p>
    <h3>跟房東租來的</h3>
    <p>{{ WAYS['rent-day'].rule }}</p>
    <p>
      哪裡可以做民宿、誰可以登記，都寫在<EstateOutLink to="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0110012">民宿管理辦法</EstateOutLink>裡。
    </p>
    <h3>沒登記會怎樣？</h3>
    <p>
      沒登記就租給人住幾晚或一週，算民宿的罰 10 萬到 100 萬元，算旅館的罰 10 萬到 200 萬元，都會被勒令歇業；只在網路上登廣告，也罰 10 萬到 150
      萬元。任何人都可以檢舉，還可能領到獎金。（<EstateOutLink to="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0110001"
        >發展觀光條例</EstateOutLink>）
    </p>
    <p>
      2026 年 1～9 月，全台查到 1,600 家沒登記的旅館和民宿，罰了 1 億 4,338 萬元。（<EstateOutLink
        to="https://www.cna.com.tw/news/ahel/202610110049.aspx"
        >中央社報導</EstateOutLink>）
    </p>

    <h2 id="month">做月租，有什麼規定？</h2>
    <p>{{ WAYS['buy-month'].rule }}</p>
    <h3>被當成沒登記的旅館會怎樣？</h3>
    <p>
      台北市 2023 年有一件：屋主說最短租 30 天，訂房頁卻能只訂一晚，客人也住不到一週，罰了 10
      萬元，訴願也沒有成功。決定書寫明，就算簽了月租的約也違法；觀光局 2011 年就解釋過，接受旅客訂房，按月、按年都算旅館業務。（<EstateOutLink
        to="https://laws.gov.taipei/law/LawDecision/ContentExport?id=1539-044"
        >訴願決定書</EstateOutLink>）
    </p>

    <h3>電費可以跟房客收多少？</h3>
    <p>
      照度數收的，每一度不能超過電費單上的「當期每度平均電價」；不照度數收的，不能超過電費單的總金額。屋外公共設施的電費沒有併在那張電費單裡，也不能另外收。二房東租給房客也一樣。收超過的，房客可以向縣市政府申訴，要求改正還不改，罰
      3 萬到 30 萬元。（<EstateOutLink to="https://www.moi.gov.tw/News_Content.aspx?n=4&amp;s=317872">內政部說明</EstateOutLink>）
    </p>
    <h3>隔成好幾間分租，要注意什麼？</h3>
    <p>
      一戶裡有一層隔成 6 間以上，或放了 10 張床以上，就算供公眾使用的建築物，不再是一般住宅：每 2 年或 4
      年要做一次公共安全檢查，向縣市政府申報。有門有牆的臥室、儲藏室、廚房都算一間，客廳和餐廳不算。要不要先辦變更使用執照，動工前先問當地的建管單位。（<EstateOutLink
        to="https://www.arch.org.tw/Laws/laws_more?id=96d1433d034540f5ae20e5392a31d002"
        >內政部 2018 年的解釋</EstateOutLink>，台北市建築師公會轉載）
    </p>
    <p>
      台北市的大樓和公寓還要樓下同意：裝修成多間套房、增設或變更 2
      間以上的浴室或廁所，申請室內裝修時要附正樓下屋主的同意書；房子在一樓、下面又不是住家的不用。其他縣市的規定不一樣，先問當地的建管單位。（<EstateOutLink
        to="https://cmo.gov.taipei/News_toggle.aspx?n=961284F845E9477B&amp;sms=87415A8B9CE81B16"
        >臺北市建築管理工程處的問答</EstateOutLink>）
    </p>

    <h2 id="sublet">當二房東做月租，有什麼規定？</h2>
    <p>{{ WAYS['rent-month'].rule }}</p>
    <p>電費和隔間的規定，跟<a href="#month">上面的月租</a>一樣。</p>
    <h3>跟房東簽多久？</h3>
    <p>
      簽超過 5 年、或沒有寫租到哪一天的，要去公證。沒有公證，房東把房子賣掉以後，新屋主可以不認這份租約。（<EstateOutLink
        to="https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=B0000001&amp;flno=425"
        >民法第 425 條</EstateOutLink>）
    </p>
    <h3>沒照規定會怎樣？</h3>
    <p>
      房東沒有書面同意就轉租，房東可以提前把租約終止。沒有許可就經營包租，罰 4 萬到 20
      萬元，也不能再做。法條沒有寫幾間才算經營，動手前先問當地的地政單位。（<EstateOutLink
        to="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=D0060125"
        >租賃住宅市場發展及管理條例</EstateOutLink>）
    </p>

    <p class="small">規定以主管機關的說明為準，動手前先問當地的縣市政府。本站與 Airbnb 沒有合作關係。</p>
    <p><NuxtLink :to="`/${site}`">回到首頁</NuxtLink></p>
  </EstatePaperPage>
</template>
