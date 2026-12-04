<script setup lang="ts">
// 六面向的雷達圖（2026-11-27，設計圖 https://claude.ai/artifact/FWP3mJfa44md4csrM31MAb）。直接畫成 SVG，不經 ECharts：幾個點的幾何很簡單，
// SVG 在伺服器的 HTML 裡就有，不用等圖表庫、也不會先留一個空框。軸名與數字是 HTML（格線排在圖的四周），不是 SVG 的字：圖可以隨
// 容器縮放，字永遠是內文的大小（SVG 的字會跟著圖一起縮，手機上會小於 16px）。單色、不分高低的顏色：高低只是位置。虛線那一圈是 50。
// 數字同時在旁邊的表格；圖是 role="img" 加一句完整的替代文字，四周的字對輔助科技隱藏，不重複念。
// 只畫適用的面向（2026-11-28 使用者：「雷達圖要是只有三個面向解釋就改成三角形吧」）：一般公司是五個軸的五邊形（2026-12-04 拿掉價值比率，
// 原本六邊形），金融保險業那 44 家是三個軸的三角形
const props = defineProps<{
  // 五個面向，照固定的順序。nullReason：沒有值的軸寫「不適用」還是「無法計算」；不適用的不畫（sixDimensionChartAxes）
  axes: { label: string; value: number | null; nullReason?: string | null }[]
  label: string
}>()

// 圖本身的座標：半徑 100；第一個軸正上，順時針
const RADIUS = 100
const drawn = computed(() => sixDimensionChartAxes(props.axes))
const geometry = computed(() => radarGeometry(drawn.value.map(axis => axis.value), RADIUS))
// 每種圖都放寬到跟原本六個軸的六邊形（186×212）一樣高：五邊形 204×193（×1.2047）、三角形 186×162（×1.3086）比它扁。指標速覽的卡片高度、
// 讀取中佔位的預設都是照六邊形量的，換成五邊形不動，圖也不會小一截
const FULL_BOX = radarGeometry(Array.from({ length: 6 }, () => null), RADIUS).box
const stretch = computed(() => {
  const [, , width, height] = geometry.value.box
  return Math.round((FULL_BOX[3] / FULL_BOX[2]) / (height / width) * 1e4) / 1e4
})
const outerRings = computed(() => geometry.value.rings.filter(ring => ring.percent !== 50))
const middleRing = computed(() => geometry.value.rings.find(ring => ring.percent === 50)?.points ?? '')
</script>

<template>
  <div class="six-radar" :class="{ 'six-radar--triangle': drawn.length === 3 }" :style="{ '--six-radar-stretch': stretch }">
    <div class="six-radar__layout">
      <svg class="six-radar__plot" role="img" :aria-label="label" :viewBox="geometry.box.join(' ')">
        <g class="six-radar__grid">
          <polygon v-for="ring in outerRings" :key="ring.percent" :points="ring.points" />
          <line v-for="(spoke, index) in geometry.spokes" :key="index" x1="0" y1="0" :x2="spoke[0]" :y2="spoke[1]" />
        </g>
        <polygon class="six-radar__middle" :points="middleRing" />
        <path v-if="geometry.fill" class="six-radar__fill" :d="geometry.fill" />
        <path v-if="geometry.line" class="six-radar__line" :d="geometry.line" />
        <template v-for="(dot, index) in geometry.dots" :key="index">
          <circle v-if="dot" class="six-radar__dot" :cx="dot[0]" :cy="dot[1]" r="5" />
        </template>
      </svg>
      <p v-for="(axis, index) in drawn" :key="axis.label" :class="`six-radar__label six-radar__label--${radarSlot(index, drawn.length)}`" aria-hidden="true">
        <span>{{ axis.label }}</span>
        <span :class="axis.value === null ? 'six-radar__missing' : 'six-radar__value'">{{ percentileLabel(axis.value, axis.nullReason) }}</span>
      </p>
    </div>
  </div>
</template>

<style scoped>
.six-radar {
  container-type: inline-size;
}

/* 窄的時候（手機、指標速覽的格子）：圖撐滿寬度；軸名排在圖的上面一列（左上、正上、右上）、下面一列（左下、右下），各靠自己那一側的角。
   軸名放圖的兩旁要吃掉 144px，320 寬的手機上圖只剩 87px。--six-radar-plot：寬 186 的圖（原本的六邊形）的最大寬度，指標速覽的卡片給小一點
  （卡片高度固定）；--six-radar-stretch 是元件算的：每種圖都放寬到跟六邊形一樣高（五邊形 ×1.2047、三角形 ×1.3086）。
   軸名那兩列至少 14rem：三個四個字的軸名排一列要 12rem 加間距，「股東回饋」才不會黏到「成長動能」 */
.six-radar__layout {
  --six-radar-width: calc(var(--six-radar-plot, 15rem) * var(--six-radar-stretch, 1));
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  grid-template-areas:
    'a5 a0 a1'
    'plot plot plot'
    'a4 a3 a2';
  align-items: center;
  gap: 4px 8px;
  max-width: max(var(--six-radar-width), 14rem);
  margin-inline: auto;
}

/* 352px 以上（五邊形）每個軸名貼著自己的角：軸名 64＋間距 8＋圖至少 208＋間距 8＋軸名 64。正上的在圖上面；右上、左上的在圖的兩旁、
   對著角的高度：角在圖高的 38.9%（viewBox -102 -106 204 193 裡的 -30.9，見 radarGeometry），圖跨的兩列照 778:222 分，軸名在第一列置中；
   右下、左下的角在底邊、離左右 21.2%，軸名在圖的下面、中心對著角。三角形不換：它的三個角在正上與底邊的兩端，軸名在上面一個、
   下面左右各一個就貼著自己的角，多寬都一樣 */
@container (min-width: 352px) {
  .six-radar:not(.six-radar--triangle) .six-radar__layout {
    grid-template-columns: max-content minmax(0, var(--six-radar-width)) max-content;
    grid-template-rows: auto 778fr 222fr auto;
    grid-template-areas:
      '. a0 .'
      'a5 plot a1'
      '. plot .'
      '. a3 .';
    justify-content: center;
    max-width: none;
  }
}

.six-radar__plot {
  grid-area: plot;
  justify-self: center;
  display: block;
  width: 100%;
  max-width: var(--six-radar-width);
  height: auto;
}

.six-radar__grid {
  fill: none;
  stroke: var(--app-divider);
}

.six-radar__middle {
  fill: none;
  stroke: var(--el-text-color-secondary);
  stroke-dasharray: 5 4;
}

.six-radar__fill {
  fill: var(--el-color-primary);
  fill-opacity: 0.14;
}

.six-radar__line {
  fill: none;
  stroke: var(--el-color-primary);
  stroke-width: 2;
  stroke-linecap: round;
}

/* 線寬不跟著圖縮放：圖縮小時線還是 1px、2px */
.six-radar__grid,
.six-radar__middle,
.six-radar__line,
.six-radar__dot {
  vector-effect: non-scaling-stroke;
}

.six-radar__dot {
  fill: var(--el-color-primary);
  stroke: var(--app-card-bg);
  stroke-width: 2;
}

.six-radar__label {
  margin: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.35;
  white-space: nowrap;
  text-align: center;
}

/* 左右的軸名：欄位夠寬時撐滿欄位、字靠自己那一側的角；欄位比字窄時（320 寬的手機把字放大到 120%）貼著中間那一欄、往外側超出去，
   不壓到中間的軸名。超出去的那幾 px 落在卡片的內距裡。下面兩個：五邊形的角離左右 21%，字在自己那半邊置中就差不多對著角；
   三角形的角在兩端，字靠外側 */
.six-radar__label--0 { grid-area: a0; }
.six-radar__label--1 { grid-area: a1; justify-self: start; min-width: 100%; text-align: right; }
.six-radar__label--2 { grid-area: a2; justify-self: start; min-width: 100%; }
.six-radar__label--4 { grid-area: a4; justify-self: end; min-width: 100%; }
.six-radar__label--5 { grid-area: a5; justify-self: end; min-width: 100%; text-align: left; }
.six-radar--triangle .six-radar__label--2 { text-align: right; }
.six-radar--triangle .six-radar__label--4 { text-align: left; }

@container (min-width: 352px) {
  .six-radar:not(.six-radar--triangle) .six-radar__label--1 {
    text-align: left;
  }

  .six-radar:not(.six-radar--triangle) .six-radar__label--5 {
    text-align: right;
  }

  /* 下面兩個在圖的正下方：百分比的邊距照圖那一欄的寬，再往回移自己寬度的一半，中心就在角的正下方 */
  .six-radar:not(.six-radar--triangle) .six-radar__label--2,
  .six-radar:not(.six-radar--triangle) .six-radar__label--4 {
    grid-area: a3;
    min-width: 0;
  }

  .six-radar:not(.six-radar--triangle) .six-radar__label--4 {
    justify-self: start;
    margin-left: 21.2%;
    transform: translateX(-50%);
  }

  .six-radar:not(.six-radar--triangle) .six-radar__label--2 {
    justify-self: end;
    margin-right: 21.2%;
    transform: translateX(50%);
  }
}

.six-radar__value {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.six-radar__missing {
  color: var(--el-text-color-secondary);
}
</style>
