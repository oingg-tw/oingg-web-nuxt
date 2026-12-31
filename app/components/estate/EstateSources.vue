<!-- 地圖頁底下的說明：下載了哪些城市、數字怎麼算的、資料來源。手機是另外一頁 -->
<script setup lang="ts">
import { month as jams } from '~~/shared/data/estate/freeway.json'
import { area, drop, heft, mb } from '~/utils/estate/cities.ts'
import { leasing } from '~/utils/estate/homes.ts'
import { inside, ui, zone } from '~/utils/estate/store.ts'
import type { Site } from '~/utils/estate/types.ts'
import { FLOOD_SIM, SITES, int } from '~/utils/estate/ways.ts'

const { site } = defineProps<{ site: Site; rule: string }>()
const home = site === 'home'
const kept = computed(() => {
  void ui.tick
  return ui.towns.length ? [...ui.have.keys()].map((a) => ui.towns.find((t) => area(t) === a)!.c).map((c) => ({ c, size: mb(heft(c)) })) : []
})
const here = computed(() => {
  void ui.tick
  if (!inside() || leasing()) return ''
  const name = ui.city ? ui.city.c! : ui.place!.town.t
  const sum = (i: number) =>
    (ui.city ? ui.city.parts.map((p) => p.town) : [ui.place!.town]).reduce((n, t) => n + ((t.s[i] as number | undefined) ?? 0), 0)
  return zone().list.length
    ? `${name}有 ${int(sum(2))} 筆成交畫在地圖上${sum(3) ? `，另外 ${int(sum(3))} 筆沒有門牌位置，不在裡面` : ''}。`
    : `${name}的成交太少，或沒有門牌位置，地圖上沒有社區，只看得到週邊。`
})
</script>

<template>
  <section id="sources" class="src" tabindex="-1">
    <div v-if="kept.length" class="kept">
      <h3>下載的城市</h3>
      <ul>
        <li v-for="k in kept" :key="k.c">
          <b>{{ k.c }}</b>
          <span>{{ k.size }} MB</span><button type="button" :aria-label="`刪除${k.c}`" @click="drop(k.c)">刪除</button>
        </li>
      </ul>
      <p>
        存在這台裝置的瀏覽器裡，沒有送到別的地方。沒有下載的城市，看到哪一區才讀哪一區。iPhone 的 Safari
        七天沒打開這個網站，可能會自己清掉，再按一次下載就好。
      </p>
    </div>
    <h3>{{ home ? '怎麼用' : '規定' }}</h3>
    <p class="rule">
      <span v-for="line in rule.match(/[^。]+。?/g)" :key="line">{{ line }}</span>
    </p>
    <template v-if="home">
      <h3>數字怎麼算的</h3>
      <p>
        一打開還沒有篩選：地圖的顏色照「幾年所得」分四階，每一階的地方差不多多，數字越大顏色越深。拉了總價、坪數、屋齡這些房子的條件，就改照符合的成交有幾筆來分，同一筆要全部符合才算。拉到最寬的那一頭就是不限。沒有上色、畫斜線的地方是資料不夠，點下去會寫原因。
      </p>
      <p>
        地圖上的筆數是 2023 年 12 月到 2026 年 11
        月的成交。有門牌位置的才算；基隆市、宜蘭縣、連江縣都沒有門牌位置，全部算進來。離捷運、醫院、嫌惡設施多遠，要放大到一區才能篩。
      </p>
      <p>
        房價是 2025 年 9 月到 2026 年 8
        月成交的買賣，取中位數，只算登記成住家用的，農舍也不算；等三個月才算，是因為最近幾個月的還沒公布完。大樓和公寓看的是扣掉車位的單價，只算樓上，不含一樓；大樓有四成的成交沒有寫車位多少錢，算不出單價，沒有算進來；其他的加上透天，共
        73,362 筆。親友之間這類特殊交易不算，蓋好之前簽的預售約也不算。一個地方不到 10
        筆、或同一個門牌占了三分之一以上的，當作沒有資料。新竹市、嘉義市的來源只寫到整個市，各區是用門牌坐標分的，沒有坐標的 156 筆沒算進來；裡面有
        124 筆是新竹市的大樓，幾乎都是 2024 年以後完工的，所以新竹市的大樓單價會偏低。
      </p>
      <p>
        幾年所得，是總價除以那一區報稅戶所得的中位數（2023 年）；大樓和公寓算 30
        坪，房子選不限的時候，用那一區成交最多的那一種算。這是報稅的綜合所得，薪水已經先減掉薪資所得特別扣除額，比實際領到的少，所以算出來的年數會偏多；各區用同一種算法，可以互相比。人口是
        2026 年 11 月的，跟 2021 年 11 月比。
      </p>
    </template>
    <template v-if="!home">
      <h3>數字怎麼算的</h3>
      <p>
        一打開還沒有篩選：地圖的顏色照圖例上那個數字分四階，每一階的地方差不多多，數字越大顏色越深。拉了條件才開始篩，拉到最寬的那一頭就是不限；日租、月租選「不限」的時候，有一種符合就亮；總價、屋齡這些房子的條件，照符合的成交有幾筆來分。房子選不限的時候，租金看那一區租約最多的那一種。畫斜線的地方是資料不夠，點下去會寫原因。
      </p>
      <p>民宿的收入和住用率是 2025 年業者自己申報的。一間房一年收多少，是一年的房租收入除以開放出租的房間數，當作整年都開放。</p>
      <p>
        登記的民宿在哪種土地，是拿名冊的坐標對照分區圖。非都市土地是 2023 年的圖，國家風景區、國家公園和休閒農業區是 2009 到 2025
        年的；四種都不在的寫「其他」，多半在都市計畫區；全台登記的民宿有 35%
        是這樣（金門、連江沒有非都市土地的圖，不算在內）。所以這張圖只看得出民宿在哪種地區，不能判斷一塊地能不能登記，要問當地的縣市政府。
      </p>
      <p>
        房價和月租是 2025 年 9 月到 2026 年 8
        月的實價登錄，取中位數，辦公大樓、廠辦和農舍不算；等三個月才算，是因為最近幾個月的還沒公布完。蓋好之前簽的預售約不算；大樓和公寓每坪多少錢，買的、租的都只算樓上，不含一樓；大樓有四成的成交沒有寫車位多少錢，算不出單價，也沒有算進來。月租在一年不到
        10 份租約的地方改看三年的（2023 年 9 月起），卡片上會寫。月租不含註明是社會住宅的；整層出租的大約兩成沒有註明，可能混到一些。
      </p>
      <p>民宿不到 10 家、成交或租約不到 10 筆的，當作沒有資料。同一個門牌占了三分之一以上的，中位數只是那一棟的價錢，也當作沒有資料。</p>
      <p>
        新竹市、嘉義市的來源只寫到整個市，各區是用門牌坐標分的，沒有坐標的沒算進來；新竹市 2024
        年以後完工的新大樓多半是這樣，所以那裡的大樓單價會偏低。
      </p>
      <p>
        外國客去過的景點，是觀光署 2025 年訪問 6,660
        位來台旅客，問他們去過哪些地方；圈越大，去過的人越多。看全台的時候，每個縣市寫的是去過那裡的人占幾
        %；塗滿的，是比其他旅客常去，差距超過抽樣誤差的三倍。那是受訪的人裡的比例，不是人次。離景點多遠怎麼量、資料從哪來，看<NuxtLink
          :to="`/${site}/attractions`"
          >觀光客都去哪裡？</NuxtLink>。
      </p>
      <p>Airbnb 沒有公布各地的月租，登記的短租約又集中在少數幾棟，不能當行情，所以這裡用的是一般租約的月租。</p>
    </template>
    <template v-if="!home">
      <h3>租金地圖怎麼看</h3>
      <p>
        租約是 2025 年 12 月到 2026 年 12 月簽的，內政部實價登錄公布的那些；最近幾個月的還沒公布完，會偏少。這些都已經租出去了，不是正在出租的房子。
      </p>
      <p>
        放大以後，一個門牌寫一個月租，是那裡每一份租約的中位數，旁邊是有幾份；白底的只有一、兩份，是那一兩間的價錢，不能當行情。拉遠以後，附近的門牌合成一個圈，寫的是合起來的中位數，圈越大份數越多；不到
        10 份、或同一個門牌占了三分之一以上的，只畫一個小點。
      </p>
      <p>
        月租不含車位。整層的只算登記成住家用的；套房、雅房登記成商業、辦公用的很多，實際上是住人的，所以都算。註明是社會住宅或包租代管的，備註寫了親友、瑕疵、凶宅的，租期不到 30
        天的，一次租好幾戶的，都沒有算進來；大約兩成的租約沒有註明是不是社會住宅，可能混到一些。沒有門牌位置的租約畫不出來。
      </p>
    </template>
    <h3>社區怎麼來的</h3>
    <p v-if="here" class="here">{{ here }}</p>
    <p>
      成交是 2023 年 12 月到 2026 年 11 月的實價登錄，只列登記成住家用的。辦公大樓、廠辦、飯店式的商業套房，登錄的時候也寫成住宅大樓，有些也有人住，但登記的用途不是住家，都沒有列。有房間的農舍算在透天裡，總價多半連著農地。實價登錄沒有社區名稱，這裡把同一天完工、相距 120
      公尺內的門牌算成一個社區，少數會合錯或拆開；透天一個門牌算一個。名稱是用門牌、位置和使用執照的年份去對縣市政府的公寓大廈管理組織名冊，只有台北、新北、桃園、新竹市、台南、嘉義市有名冊可以對；對不到的、名冊上寫的是人名的，都寫門牌。
    </p>
    <p>
      社區的總價，和地圖、清單上的每坪，是符合條件那幾筆的中位數：先拿掉預售約、一樓和親友這類特殊交易，近一年還有 3
      筆以上就只看近一年；拿掉就沒有了的，才照原來的算。日期是簽約那一天；完工前簽的預售約要等交屋才登錄，價錢是一兩年前談的，成交表裡會寫「預售」。有買車位，價錢或坪數卻沒有分開寫的，算不出每坪。車位價格是
      500 公尺一格，三年內不到 10 筆的不塗。車位價格也算進只賣車位的成交。
    </p>
    <p id="worth">
      成交行情只看近一年、蓋好以後簽的、二樓以上的成交，不管條件怎麼調。電梯大樓看自己社區，不到 3 筆才看附近 500 公尺、完工年差 5
      年內的；公寓都看附近的；一樓和透天每一間差太多，只列成交。「過去十筆有八筆」是拿 2023 年 12 月到 2026 年 11 月的 25
      萬筆成交驗出來的：每一筆都只用它簽約前一年的成交去猜，十筆有八筆落在這個範圍裡。這是成交行情，不是估價；漲得快的時候會偏低，2024
      年的大樓就低了大約 7%。
    </p>
    <p>
      權狀坪數含公設、不含車位；有車位卻沒寫車位幾坪的，扣不掉，可能多算了幾坪。室內坪數是主建物加陽台，牆壁也算在裡面，所以比走得到的地板大。公寓大約一半、透天大約四成沒有分開寫陽台：有的沒有陽台，有的併在主建物裡，也有少數算進了附屬建物，那幾筆的室內坪數會少一兩坪。「雨遮等」就是雨遮、花台這些附屬建物，2018
      年起申請建照的房子不再登記雨遮，新大樓多半沒有這一塊。權狀坪數扣掉室內和雨遮等，剩下的是公設。
    </p>
    <p>
      社區寫的坪數，是符合條件的成交裡，室內大小排在正中間的那一筆；每坪多少錢照權狀坪數算。一次賣好幾戶的，算不出室內坪數；台東縣、嘉義縣大約三成、澎湖縣大約一半的成交沒寫陽台、只寫附屬建物，分不出哪一塊是陽台，也不列。篩室內坪數的時候，這些都不會算進去。
    </p>
    <p id="type">
      「可能獨棟」是離最近的門牌 15 公尺以上的透天，大約 34 個透天裡有 1 個。這是用門牌的位置算的，看不到牆：拿房屋外框對過，15 到 20
      公尺的，四個裡大約有三個真的沒有貼著別棟，所以只寫可能。
    </p>
    <p id="org">有沒有管理組織，是實價登錄寫的；同一個社區寫得不一樣的，看多數。有管理組織，不一定有警衛。</p>
    <template v-if="!home">
      <p id="crowd">
        「排除 3 戶以上」拿掉同一層至少有 3 戶的門號：買賣和租約的地址裡，同一層出現過「之 1」「之
        2」到第三個。沒有出現過的是沒有資料，會留在地圖上，不代表那裡一層只有一兩戶。
      </p>
      <p id="floors">有電梯的是大樓和華廈；公寓和透天算沒有電梯，透天是整棟，不看樓層。樓層是租約上寫的那一層。</p>
    </template>
    <p>
      走到捷運、學校要幾分鐘，是照 OpenStreetMap 上的路、人行道和天橋一路算過去的，從門牌寫的那條路出發，一分鐘走 80
      公尺。地圖上塗金色的是走得到的地方，選了兩種以上，疊到的地方顏色比較深，每一種都走得到的最深。捷運站、火車站、高鐵站算到最近的出入口；少數火車站的後站沒有列在清單裡，住那一邊的會多算幾分鐘；新竹車站後站的地下道早上
      6 點半到晚上 9 點 50
      分才開。學校、醫院算到地址寫的那條路，不一定剛好是大門。等紅綠燈、爬坡的時間沒有算進去，地圖上沒畫的小路也算不到。日照中心是 2026 年 7
      月有跟縣市政府簽約的，沒簽約的不在裡面；位置跟門牌核對過，有 6
      家查不到，沒有畫。安養護理是可以長住的地方，包含安養和養護機構、榮譽國民之家、護理之家和住宿式長照，不含精神護理之家；圖上看不出還有沒有床位，也有
      13 家查不到位置。停車場是縣市報上去的路外停車場，不含路邊停車格；台北、新北、台中、高雄比較齊，其他縣市少很多，沒畫出來不代表沒有，全縣不到 30
      處的不列這一層。全國有 33 家醫院查不到位置，多半在基隆、宜蘭。
    </p>
    <p>
      離嫌惡設施多遠不照路算，因為味道和噪音不會繞路，隔著河也聞得到：用直線距離乘 1.3、一分鐘走 80
      公尺換算，不滿一分鐘的捨去。太近的地方在地圖上減色：原本有金色的變淡，沒有金色的變灰。公墓、工業區量到最近的那一邊，其他的量到一個點；污染場址的實際範圍可能比那個點大得多。公墓、變電所、高壓電塔和中油以外的加油站，是
      OpenStreetMap
      的志工畫的，不齊；殯儀館、納骨塔、瓦斯分裝場、污水處理廠有些查不到位置。垃圾處理場是公有的焚化廠和還在用的掩埋場。宮廟只有登記過的，約三分之一的地址對不到門牌，位置可能不準。機場、核電廠和基地台沒有畫。圖上沒有，不代表附近沒有。
    </p>
    <p id="zoning">
      分區是都市計畫規定一塊地可以做什麼用，圖上只塗住宅區、商業區、工業區三種，公園、學校、道路、農業區這些不塗。只有台北市（2025 年 1 月）、新北市（2026 年 2 月）和台中市（2025 年）的圖；圖上查不到的，多半是不在都市計畫裡的土地。分區圖僅供參考，以公告的都市計畫書圖為準。社區看的是中間那個點，落在馬路上的，看 20
      公尺內最近的那一塊。
    </p>
    <p>
      嫌惡設施裡的工業區也是這份圖畫的，不一定吵，也不一定有工廠：內湖科技園區、南港軟體園區、中部科學園區都算。靠近桃園、基隆、苗栗、彰化、南投的，隔壁縣市的工業區大多沒有算進來，實際上可能更近。
    </p>
    <p>
      基隆市、宜蘭縣、連江縣的成交<template v-if="!home">和租約</template>沒有門牌位置，看不到社區<template v-if="!home"
        >和月租，只看得到週邊</template>。
    </p>
    <p id="school">
      學區是縣市教育局的表：先看社區的門牌在哪一里、哪一鄰，再查那裡讀哪一所。只有台北、新北、桃園、台中、新竹縣市和嘉義市有；台中市國小的表沒有寫能不能轉載，沒有放。共同學區有兩所以上，可以選一所；少數還有條件，像限男生、只收哪一段路，寫在學校旁邊。地圖上的顏色是照附近的門牌塗的，交界的那一兩格，以門牌查到的為準。大多是
      115 學年度的表；新竹市和新竹縣的國小是 114，新竹縣的國中是 113，台北市的國小沒有寫是哪一年。學校額滿會改分發到別所，以學校通知為準。
    </p>
    <p id="renew">
      都更案只放 2019 年以後核定、要拆掉重建的，不含危老重建，也沒有還在申請的。核定是計畫通過了，不等於已經動工，也不知道什麼時候蓋好；核定之後 50
      公尺內有新房子完工的，當作已經蓋好，不畫。位置是照案名裡的地號找的，大多差不到 50 公尺，少數差到 100
      公尺；大約五分之一的案子找不到位置，沒有畫。戶數、樓層、車位只有一部分的案子有，多半是 2025 年 6 月以後核定的。
    </p>
    <p id="jam">
      國道塞車是高速公路局每個月公布的預測：那個月的平日、週六、週日，哪幾段、幾點到幾點常常會塞。這裡用的是
      {{
        jams.replace(/^(\d+)-0?(\d+)$/, '$1 年 $2 月')
      }}那一份，不是現在的路況，也不是一整年的平均。線畫在開車的那一側，箭頭是開車的方向；圓圈是只寫了哪個出口、沒有寫塞多長的。寫「沒列」的是那份預測裡沒有，不代表不會塞。省道和市區的路不在裡面。
    </p>
    <h3 id="risk">災害範圍怎麼看</h3>
    <p v-if="FLOOD_SIM">
      淹水模擬是水利署算一天下 500 毫米的雨會淹多深，不是實際淹過的地方，只畫 30 公分以上的，檔案是 2022 年 8
      月的。依水災潛勢資料公開辦法，這份圖僅供防救災使用，不能拿來判定一塊地能不能用、能不能蓋。
    </p>
    <p>
      淹水紀錄是 2021～2025 年通報過或感測器量到的地點，只知道位置和哪一年，不知道淹多深、淹多大。相距 150
      公尺內的算同一處，圓圈裡的數字是五年裡有幾年淹過，沒有寫數字的是一年。各地通報的習慣不同，沒有紀錄不代表沒淹過。
    </p>
    <p>
      淹過的範圍是淹水之後畫下來的，一次一塊，疊得越深的地方淹過越多次。台北市的是市政府 1991～2026
      年的積水紀錄，範圍畫的是大概的位置。其他縣市是水利署 2004～2016 年 29
      場颱風和豪雨的調查，只調查大範圍的淹水，市區道路、小範圍的積水和低窪的魚塭農田不在裡面，苗栗、南投和離島沒有資料；水利署寫明這份調查「僅供本署分析歷次淹水災害致災事件、範圍，以利工程成效分析之參考」，淹水的情形也會隨著後來的工程改變。沒有畫到不代表沒淹過，兩份的年份和畫法不同，不能拿來比哪個縣市比較會淹。
    </p>
    <p>
      斷層是地礦中心公告的 22 條活動斷層地質敏感區，畫的是斷層兩側一定距離的範圍。木屐寮、口宵里、利吉、初鄉、大茅埔－雙冬這 5
      條還沒有範圍檔，沒有畫。山崩是山崩與地滑地質敏感區，2014～2016
      年公告的，不含土石流。在敏感區裡不是不能蓋，是申請開發之前要先做地質調查和安全評估。
    </p>
    <p>
      地層下陷是水利署量的，用各縣市最近量的那一次（2023～2025 年）。水利署給的是下陷一樣快的地方連成的線，這裡把線圍出來的地方塗上顏色，只塗一年 1
      公分以上的：一年 2 公分，十年就是 20 公分。台中、苗栗都不到 1
      公分，台北只有很小一塊超過，沒有畫；桃園、新北只有十幾年前的，也沒有畫。其他沒有塗到的縣市，水利署沒有說是沒量還是沒有下陷。
    </p>
    <p>
      海砂屋是台北市政府還在列管的 188 案（2026 年 12 月 25 日），一案一個菱形，放在名冊上第一個門牌的位置；1 案查不到位置，沒有畫，3
      案放在同一條路最近的門牌。一案常有好幾個門牌，社區的細節先拿門牌去對，對不到才看 100
      公尺內有沒有，請再對一次名冊上寫的門牌。已經拆除或補強完成的不在這份名冊。這裡只有台北市的名冊；沒列在上面，不代表不是海砂屋。
    </p>
    <p>
      淹水、斷層、山崩、地層下陷的圖都沒有細到一棟房子。在不在範圍裡，是用社區中間那個點看的，旁邊 50 公尺內有的也會寫；靠近邊界的，以公告的圖為準。
    </p>
    <h3 id="credits" tabindex="-1">資料來源</h3>
    <ul>
      <li>內政部地政司（2026）<EstateOutLink to="https://data.gov.tw/dataset/18703">非本期發布之實價批次資料</EstateOutLink></li>
      <li>內政部戶政司（2026）<EstateOutLink to="https://data.gov.tw/dataset/77132">村里戶數、單一年齡人口（新增區域代碼）</EstateOutLink></li>
      <li>
        財政部財政資訊中心（2023）<EstateOutLink to="https://data.gov.tw/dataset/103066">綜稅綜合所得總額全國各縣市鄉鎮村里統計分析表</EstateOutLink>
      </li>
      <li>交通部觀光署（2026）<EstateOutLink to="https://data.gov.tw/dataset/7780">旅館民宿 - 觀光資訊資料庫</EstateOutLink></li>
      <li>
        內政部國土測繪中心（2021）<EstateOutLink to="https://data.gov.tw/dataset/7441">鄉鎮市區界線（TWD97 經緯度）</EstateOutLink>，經 taiwan-atlas
        整理（<a href="/licenses.txt">MIT 授權</a>）；金門、馬祖移到左上角並放大
      </li>
      <li>
        新竹市政府（2026）<EstateOutLink to="https://data.gov.tw/dataset/157547">新竹市門牌坐標資料-僅供參考</EstateOutLink>、嘉義市政府（2026）<EstateOutLink to="https://data.gov.tw/dataset/179401">嘉義市門牌位置</EstateOutLink>：這兩個市用來分區
      </li>
      <li>
        社區名稱：臺北市建築管理工程處（2026）<EstateOutLink to="https://data.gov.tw/dataset/132391">臺北市公寓大廈組織報備查詢</EstateOutLink>、新北市政府工務局（2026）<EstateOutLink to="https://data.gov.tw/dataset/139727">公寓大廈管理組織報備清冊</EstateOutLink>、桃園市政府都市發展局（2026）<EstateOutLink to="https://data.gov.tw/dataset/30634">桃園市公寓大廈管理委員會清冊</EstateOutLink>、新竹市政府都市發展處（2026）<EstateOutLink to="https://data.gov.tw/dataset/87886">新竹市公寓大廈管理組織報備清冊</EstateOutLink>、臺南市政府工務局（2026）<EstateOutLink to="https://data.gov.tw/dataset/120168">臺南公寓大廈管理委員清冊</EstateOutLink>、嘉義市政府（2026）<EstateOutLink to="https://data.gov.tw/dataset/52419">嘉義市公寓大廈管理委員會</EstateOutLink>
      </li>
      <li>
        車站：內政部國土測繪中心（2026）<EstateOutLink to="https://data.gov.tw/dataset/73233">捷運車站</EstateOutLink>、<EstateOutLink
          to="https://data.gov.tw/dataset/73230"
          >輕軌捷運車站</EstateOutLink>、<EstateOutLink to="https://data.gov.tw/dataset/73226">臺鐵車站</EstateOutLink>、（2021）<EstateOutLink
          to="https://data.gov.tw/dataset/73225"
          >高鐵車站</EstateOutLink>；火車站、高鐵站的出入口：交通部運輸資料流通服務平臺（2026）<EstateOutLink to="https://tdx.transportdata.tw/"
          >臺鐵、高鐵車站出入口</EstateOutLink>
      </li>
      <li>
        捷運路線：內政部國土測繪中心（2026）<EstateOutLink to="https://data.gov.tw/dataset/73222">捷運</EstateOutLink>、<EstateOutLink
          to="https://data.gov.tw/dataset/73229"
          >輕軌捷運</EstateOutLink>，照車站順序畫，還沒通車的沒有畫；路線顏色：<EstateOutLink to="https://tdx.transportdata.tw/">交通部運輸資料流通服務平臺</EstateOutLink>（2026），高雄的三條它沒有給，是我們配的
      </li>
      <li>
        國道塞車：交通部高速公路局（2026）<EstateOutLink to="https://data.gov.tw/dataset/33191">國道易壅塞路段</EstateOutLink>；路段的位置：<EstateOutLink to="https://data.gov.tw/dataset/37652">路段基本資訊(v2.0)</EstateOutLink>、<EstateOutLink
          to="https://data.gov.tw/dataset/166264"
          >路段線型圖資資訊(v2.0)</EstateOutLink>
      </li>
      <li>
        醫院：衛生福利部中央健康保險署（2026）<EstateOutLink to="https://data.gov.tw/dataset/39280">健保特約醫事機構-醫學中心</EstateOutLink>、<EstateOutLink to="https://data.gov.tw/dataset/39281">健保特約醫事機構-區域醫院</EstateOutLink>、<EstateOutLink
          to="https://data.gov.tw/dataset/39282"
          >健保特約醫事機構-地區醫院</EstateOutLink>
      </li>
      <li>
        學校：教育部統計處（2026）<EstateOutLink to="https://data.gov.tw/dataset/6087">國民小學名錄</EstateOutLink>、<EstateOutLink
          to="https://data.gov.tw/dataset/28591"
          >附設國小部名錄</EstateOutLink>、<EstateOutLink to="https://data.gov.tw/dataset/6088">國民中學名錄</EstateOutLink>、<EstateOutLink to="https://data.gov.tw/dataset/28590"
          >附設國中部名錄</EstateOutLink>、<EstateOutLink to="https://data.gov.tw/dataset/6089">一般高級中等學校名錄</EstateOutLink>
      </li>
      <li>
        學區：臺北市政府教育局（2026）<EstateOutLink to="https://data.gov.tw/dataset/121151">臺北市中小學校學區</EstateOutLink>、新北市政府教育局（2026）<EstateOutLink
          to="https://data.gov.tw/dataset/172893"
          >新北市115學年度公立國中學區一覽表</EstateOutLink>、<EstateOutLink to="https://data.gov.tw/dataset/124829">新北市公立國小學區</EstateOutLink>、新竹市政府教育處（2025）<EstateOutLink
          to="https://data.gov.tw/dataset/67559"
          >新竹市114學年度國中學區</EstateOutLink>、<EstateOutLink to="https://data.gov.tw/dataset/67558">新竹市114學年度國小學區</EstateOutLink>、新竹縣政府教育局（2024）<EstateOutLink
          to="https://data.gov.tw/dataset/109362"
          >新竹縣各鄉鎮市國民中學學區</EstateOutLink>、（2025）<EstateOutLink to="https://data.gov.tw/dataset/109378">新竹縣各鄉鎮市國民小學學區</EstateOutLink>、嘉義市政府（2026）<EstateOutLink
          to="https://data.gov.tw/dataset/52485"
          >嘉義市國中小學區劃分表</EstateOutLink>
      </li>
      <li>
        都市計畫分區、工業區：臺北市政府都市發展局（2025）<EstateOutLink to="https://data.gov.tw/dataset/156197">臺北市都市計畫使用分區圖</EstateOutLink>、新北市政府城鄉發展局（2026）<EstateOutLink to="https://data.gov.tw/dataset/166182">新北市都市計畫土地使用分區及範圍圖</EstateOutLink>、臺中市政府都市發展局（2025）<EstateOutLink to="https://data.gov.tw/dataset/126736">臺中市都市計畫圖GIS(114年_最新版)</EstateOutLink>
      </li>
      <li>都更案：內政部國土管理署（2026）<EstateOutLink to="https://data.gov.tw/dataset/8201">民間都更事業</EstateOutLink></li>
      <li>
        安養護理：衛生福利部社會及家庭署（2026）<EstateOutLink to="https://data.gov.tw/dataset/8572">全國老人福利機構名冊</EstateOutLink>、衛生福利部護理及健康照護司（2025）<EstateOutLink to="https://data.gov.tw/dataset/115950"
          >全國開業護理機構清冊（含一般護理之家、居家護理所及產後護理之家）</EstateOutLink>、國軍退除役官兵輔導委員會（2025）<EstateOutLink to="https://data.gov.tw/dataset/139369"
          >國軍退除役官兵輔導委員會所屬安養機構現有床位數</EstateOutLink>
      </li>
      <li>
        停車場：臺北市停車管理工程處（2026）<EstateOutLink to="https://data.gov.tw/dataset/128435">臺北市停車場資訊</EstateOutLink>、新北市政府交通局（2026）<EstateOutLink to="https://data.gov.tw/dataset/122955">新北市路外公共停車場資訊</EstateOutLink>、其他縣市：交通部運輸資料流通服務平臺（2026）<EstateOutLink to="https://data.gov.tw/dataset/161174">指定[縣市]停車場基本資料</EstateOutLink>
      </li>
      <li>
        嫌惡設施：內政部宗教及禮制司（2026）<EstateOutLink to="https://data.gov.tw/dataset/7052">殯葬設施</EstateOutLink>、<EstateOutLink
          to="https://data.gov.tw/dataset/8203"
          >全國宗教資訊系統資料-寺廟</EstateOutLink>，台灣中油股份有限公司（2026）<EstateOutLink to="https://data.gov.tw/dataset/6065">台灣中油公司加油站服務資訊</EstateOutLink>，經濟部能源署（2026）<EstateOutLink to="https://data.gov.tw/dataset/6440">已開業加氣站分布情況</EstateOutLink>、<EstateOutLink
          to="https://data.gov.tw/dataset/25533"
          >液化石油氣分裝業聯絡資訊</EstateOutLink>，環境部環境管理署（2026）<EstateOutLink to="https://data.gov.tw/dataset/6351">土壤及地下水污染場址基本資料</EstateOutLink>、<EstateOutLink
          to="https://data.gov.tw/dataset/8341"
          >焚化爐煙囪位置圖</EstateOutLink>、<EstateOutLink to="https://data.gov.tw/dataset/9370">營運中公有掩埋場掩埋場容量統計表</EstateOutLink>，內政部國土管理署（2026）<EstateOutLink to="https://data.gov.tw/dataset/26496">全國各縣市公共污水處理廠</EstateOutLink>
      </li>
      <li v-if="FLOOD_SIM">淹水模擬：經濟部水利署（2022）<EstateOutLink to="https://data.gov.tw/dataset/25766">淹水潛勢圖</EstateOutLink></li>
      <li>
        淹過的範圍：經濟部水利署（2016）<EstateOutLink to="https://data.gov.tw/dataset/25770">歷史淹水資料</EstateOutLink>，臺北市政府工務局水利工程處（2026）<EstateOutLink to="https://data.gov.tw/dataset/143898">臺北市水利處歷史積水紀錄圖</EstateOutLink>
      </li>
      <li>
        災害範圍：經濟部水利署（2025）<EstateOutLink to="https://data.gov.tw/dataset/58362">水利署地層下陷平均下陷速率等值線</EstateOutLink>，國家科學及技術委員會（2026）<EstateOutLink to="https://data.gov.tw/dataset/130016">近5年淹水災點資料</EstateOutLink>，經濟部地質調查及礦業管理中心（2024）<EstateOutLink to="https://data.gov.tw/dataset/27744">地質敏感區範圍數值檔</EstateOutLink>
      </li>
      <li>
        門牌位置：臺北市政府民政局（2026）<EstateOutLink to="https://data.gov.tw/dataset/155472">臺北市門牌位置數值資料</EstateOutLink>、臺中市政府數位發展局（2026）<EstateOutLink to="https://data.gov.tw/dataset/177460">臺中市115年1月至各月份GIS門牌資料</EstateOutLink>、臺南市政府民政局（2025）<EstateOutLink to="https://data.gov.tw/dataset/120044">臺南市門牌坐標資料-僅供參考</EstateOutLink>、高雄市政府民政局（2026）<EstateOutLink to="https://data.gov.tw/dataset/177859">高雄市115年門牌坐標資料-TWD97</EstateOutLink>、新北市政府民政局（2026）<EstateOutLink to="https://data.gov.tw/dataset/168887">新北市門牌位置數值資料</EstateOutLink>、桃園市政府民政局（2026）<EstateOutLink to="https://data.gov.tw/dataset/157689">桃園市門牌位置坐標資料</EstateOutLink>、嘉義市政府（2026）<EstateOutLink to="https://data.gov.tw/dataset/179401">嘉義市門牌位置</EstateOutLink>、新竹縣政府民政處（2026）<EstateOutLink to="https://data.gov.tw/dataset/172380">新竹縣門牌位置</EstateOutLink>、苗栗縣政府（2026）<EstateOutLink to="https://data.gov.tw/dataset/178083">苗栗縣迄115年6月30日門牌點位維護系統門牌座標資料</EstateOutLink>、南投縣政府（2026）<EstateOutLink to="https://data.gov.tw/dataset/179397">南投縣門牌座標資料</EstateOutLink>、彰化縣政府民政處（2026）<EstateOutLink to="https://data.gov.tw/dataset/170727">彰化縣門牌點位資料</EstateOutLink>、新竹市政府民政處（2026）<EstateOutLink to="https://data.gov.tw/dataset/157547">新竹市門牌坐標資料-僅供參考</EstateOutLink>、嘉義縣政府（2026）<EstateOutLink to="https://data.gov.tw/dataset/172873">嘉義縣門牌位置</EstateOutLink>、屏東縣政府（2026）<EstateOutLink
          to="https://data.gov.tw/dataset/170847"
          >屏東縣全縣門牌檔</EstateOutLink>、花蓮縣政府（2026）<EstateOutLink to="https://data.gov.tw/dataset/175221">花蓮縣門牌點位資料</EstateOutLink>、臺東縣政府（2026）<EstateOutLink to="https://data.gov.tw/dataset/165619">臺東縣市門牌坐標資料</EstateOutLink>、金門縣政府民政處（2026）<EstateOutLink to="https://data.gov.tw/dataset/171571">金門縣門牌位置數值資料</EstateOutLink>、澎湖縣政府（2026）<EstateOutLink to="https://data.gov.tw/dataset/170852">澎湖縣門牌位置數值資料</EstateOutLink>、雲林縣政府（2026）<EstateOutLink to="https://data.gov.tw/dataset/166201">雲林縣門牌座標資料</EstateOutLink>
      </li>
      <li v-if="!home">
        內政部國土管理署（2023）<EstateOutLink to="https://data.gov.tw/dataset/169538">非都市土地使用分區圖（112年）</EstateOutLink>、內政部國家公園署（2026）<EstateOutLink to="https://data.gov.tw/dataset/174421">國家公園地理資訊圖層彙整</EstateOutLink>、農業部（2025）<EstateOutLink to="https://data.gov.tw/dataset/9809">114年109區休閒農業區範圍圖</EstateOutLink>、交通部（2026）<EstateOutLink
          to="https://data.gov.tw/dataset/9938"
          >國家風景區經營管理範圍</EstateOutLink>
      </li>
    </ul>
    <p>
      此開放資料依政府資料開放授權條款（Open Government Data License）進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。<EstateOutLink
        to="https://data.gov.tw/license"
        >政府資料開放授權條款</EstateOutLink>
    </p>
    <p>
      日照中心和住宿式長照：衛生福利部<EstateOutLink to="https://ltcpgis.mohw.gov.tw/">長照服務地圖</EstateOutLink>，2026 年 7 月 30 日、3 月 19 日。
    </p>
    <p>
      桃園市的學區：桃園市政府教育局；台中市國中的學區：臺中市政府教育局，<EstateOutLink to="https://www.east.taichung.gov.tw/862860/post"
        >臺中市東區區公所網站</EstateOutLink>。都是 115 學年度。
    </p>
    <p>
      2025 年 6 月以後核定的都更案，和戶數、樓層：內政部國土管理署<EstateOutLink to="https://twur.nlma.gov.tw/zh/">都市更新入口網</EstateOutLink>，2026
      年 12 月 31 日。
    </p>
    <p>
      海砂屋：臺北市建築管理工程處<EstateOutLink to="https://cmo.gov.taipei/cp.aspx?n=4B7B63655A6565E9"
        >高氯離子混凝土建築物善後處理自治條例列管清冊</EstateOutLink>，2026 年 12 月 25 日。
    </p>
    <p>
      放大到一區以後，地圖上的街道、河流、公園、區界，還有台鐵和高鐵的路線、公墓、變電所、高壓電塔、一部分加油站、一部分火車站的後站出口<template
        v-if="!home"
        >和一部分景點的範圍</template>：<EstateOutLink to="https://www.openstreetmap.org/copyright">© OpenStreetMap 貢獻者</EstateOutLink>，依<EstateOutLink
        to="https://opendatacommons.org/licenses/odbl/1-0/"
      >
        ODbL </EstateOutLink>授權使用。我們從裡面整理出來的檔案，也照同一份授權開放。
    </p>
    <p v-if="!home">
      民宿的收入、住用率與每晚收費：交通部觀光署台灣旅宿網<EstateOutLink to="https://www.taiwanstay.net.tw/TSA/web_page/TSA040400.jsp?type=5"
        >民宿營運報表</EstateOutLink>，2025 年 1～12 月。
    </p>
    <h3>關於{{ SITES[site].name }}</h3>
    <p>
      這裡整理的是公開資料，沒有刊登物件。數字是過去的統計，不代表某一間房子現在的價格<template v-if="!home"
        >或收入。規定以主管機關的說明為準，動手前先問當地的縣市政府。本站與 Airbnb 沒有合作關係</template>。
    </p>
    <p>
      不用登入，也沒有 Cookie；你調的條件<template v-if="!home">和填的數字</template>只留在這個分頁，關掉就沒了。下載的城市會留在這台裝置裡，按刪除就清掉。
    </p>
  </section>
</template>
