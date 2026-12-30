<script setup>
import { COMPANY } from '../../shared/utils/site-footer.ts'
import DividendBars from './charts/DividendBars.vue'
import InflationLine from './charts/InflationLine.vue'
import LoanStack from './charts/LoanStack.vue'
import RentMap from './charts/RentMap.vue'
import { COLORS, dividends, inflation, loan } from './data.js'
import PageFrame from './PageFrame.vue'
import SiteCard from './SiteCard.vue'

const [cpiYear, cpiMonth] = inflation.period.split('-').map(Number), peak = dividends.counts.indexOf(Math.max(...dividends.counts)) + 1
</script>

<template>
  <PageFrame>
    <section class="band"><div class="wrap"><h1>買股票、借錢、找房子<br>先把數字看清楚</h1><p>安盈系列，五個網站，各查一件事。</p></div></section>
    <section id="series" class="wrap" aria-label="安盈系列">
      <ul class="cards">
        <SiteCard name="安盈選股" site="stock" long="上市櫃公司的財報、股利和股價，也能照你的條件篩選。" brief="公司財報、股利和股價">
          <DividendBars class="wide" :width="585" :height="260" text /><DividendBars class="narrow" :width="155" :height="76" />
          <template #caption>{{ dividends.year }} 年每個月有幾檔股票和 ETF 除權息，{{ peak }} 月最多</template>
        </SiteCard>
        <SiteCard name="安盈總經" site="macro" long="景氣、物價、利率、匯率，官方統計的最新數字。" brief="物價、利率和匯率">
          <InflationLine class="wide" :width="395" :height="260" text /><InflationLine class="narrow" :width="140" :height="80" />
          <template #caption>物價比去年同月漲了幾 %，{{ cpiYear }} 年 {{ cpiMonth }} 月是 {{ inflation.line.at(-1) }}%</template>
        </SiteCard>
        <SiteCard name="安盈選貸" site="loan" long="把每一筆貸款填進來，算出這個月的利息，還有先還哪一筆。" brief="算利息和還款順序">
          <LoanStack class="wide" :width="300" :height="280" text /><LoanStack class="narrow" :width="140" :height="80" />
          <template #caption>例子：600 萬元、利率 2.6%、還 20 年。深的是每年付的利息，一共 {{ loan.interest }} 萬元</template>
        </SiteCard>
        <SiteCard name="安盈選家" site="home" long="拉總價、坪數、屋齡，看每一區有幾筆成交符合。" brief="自己住，選哪一區">
          <img src="/taiwan.svg" alt="台灣地圖，每個鄉鎮市區買一間房要幾年的所得">
          <template #caption>買一間房要幾年的所得<br><span class="steps"><template v-for="(color, i) in COLORS.steps" :key="color"><i :style="{ background: color }" />{{ ['15', '20', '27', ''][i] }}</template> 年</span></template>
        </SiteCard>
        <SiteCard name="安盈收租" site="rent" long="比各區的房價、租金和民宿收入，自己買或當二房東都能看。" brief="買來出租，選哪一區">
          <RentMap />
          <template #caption>台北市電梯大樓整戶月租的中位數（萬元）</template>
        </SiteCard>
      </ul>
    </section>
    <section id="company" class="wrap end">
      <h2>公司資料</h2>
      <dl class="card">
        <div><dt>公司名稱</dt><dd>{{ COMPANY.legalName.split('股份')[0] }}<wbr>股份{{ COMPANY.legalName.split('股份')[1] }}</dd></div>
        <div><dt>統一編號</dt><dd>{{ COMPANY.taxId }}</dd></div>
        <div><dt>地址</dt><dd>10491 臺北市中山區<wbr>民權東路二段&nbsp;46&nbsp;號&nbsp;2&nbsp;樓</dd></div>
        <div><dt>電子郵件</dt><dd><a :href="`mailto:${COMPANY.email}`">{{ COMPANY.email }}</a></dd></div>
      </dl>
    </section>
  </PageFrame>
</template>
