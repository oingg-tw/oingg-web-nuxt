// 安盈系列與月輪共用的頁尾範本（使用者 2026-12-30：「Footer模板，放公司名稱 統編 等等」，各站自己要寫的「用slot或是props放進去」）。
// 三塊，順序固定：公司（每站一樣，只寫在這裡）、links（這個網站自己的連結，最後面自動接「聯絡我們」）、notes（這個網站非寫不可的話，例如資料來源、不是投資建議；一項一段，越短越好）。
// 沒有底色，只有一條細線，字的顏色由各站給，所以放在哪個畫面底下都不搶。長相：app/assets/css/site-footer.css
//   靜態網站：siteFooter({ links, notes })，把樣式檔一起放進頁面
//   Nuxt：SharedFooter.vue 用 COMPANY 與同一組 class，links、notes 就是那兩塊的內容
//   月輪（oingg-model-lab-py 的 web/board.html）：在別的版本庫，照抄一份，這裡改了要一起改
export const COMPANY = { legalName: '蔓馥金融科技股份有限公司', taxId: '62008576', email: 'ian.chu@oingg.com' }

// links、notes 都是寫好的 HTML（連結、按鈕都行），只放自己寫的字，不放使用者輸入的
export const siteFooter = ({ links = [], notes = [] }: { links?: string[], notes?: string[] } = {}) => `<footer class="site-foot"><div class="site-foot__in">
<p class="site-foot__co"><b>${COMPANY.legalName}</b><span>統一編號 ${COMPANY.taxId}</span></p>
<ul class="site-foot__links">${[...links, `<a href="mailto:${COMPANY.email}">聯絡我們</a>`].map(link => `<li>${link}</li>`).join('')}</ul>
${notes.length ? `<div class="site-foot__notes">${notes.map(note => `<p>${note}</p>`).join('')}</div>\n` : ''}</div></footer>`
