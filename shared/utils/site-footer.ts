// 公司每個網站共用的頁尾元件（使用者 2026-12-30：「Footer模板，放公司名稱 統編 等等」、各站自己要寫的「用slot或是props放進去」、
//「做不到共用元件嗎？然後用PROPS傳送FONT-SIZE」）。公司資料、標籤、順序都只在這裡，長相在 app/assets/css/site-footer.css；每個網站都呼叫這一支，不另外寫標籤，也不抄。
// 三塊，順序固定：公司（每站一樣）→ links（這個網站自己的連結，最後面自動接「聯絡我們」）→ notes（這個網站非寫不可的話，一項一段，越短越好）。
// size 是這個網站的字級（rem，不傳就 0.875rem）；其他傳進來的（id、class…）放在 <footer> 上。顏色與寬度各站用 --foot-* 給。
//   月輪（oingg-model-lab-py 的 web/pages.mjs 直接讀這個檔）：siteFooter({ links, notes, size })，得到 HTML；links、notes 是寫好的 HTML，只放自己寫的字
//   Nuxt：SharedFooter.vue 和 SharedSiteFooter.vue（選家、收租、官網）多傳一個 Vue 的 h，得到同樣的畫面，連結照樣是 NuxtLink
export const COMPANY = { legalName: '蔓馥金融科技股份有限公司', taxId: '62008576', email: 'contact@oingg.com' }

type Attrs = Record<string, string | undefined>
type Make<N> = (tag: string, attrs: Attrs, kids: (N | string)[]) => N
type Props<N> = { links?: (N | string)[], notes?: (N | string)[], size?: string, id?: string, class?: string, tabindex?: string }

const html: Make<string> = (tag, attrs, kids) => `<${tag}${Object.entries(attrs).map(([key, value]) => (value ? ` ${key}="${value}"` : '')).join('')}>${kids.join('')}</${tag}>`

export function siteFooter(props?: Props<string>): string
export function siteFooter<N>(props: Props<N>, make: Make<N>): N
export function siteFooter({ links = [], notes = [], size, class: extra, ...root }: Props<string> = {}, make = html) {
  return make('footer', { ...root, class: extra ? `site-foot ${extra}` : 'site-foot', style: size && `--foot-size: ${size}` }, [make('div', { class: 'site-foot__in' }, [
    make('p', { class: 'site-foot__co' }, [make('b', {}, [COMPANY.legalName]), make('span', {}, [`統一編號 ${COMPANY.taxId}`])]),
    make('nav', { 'aria-label': '本站' }, [make('ul', { class: 'site-foot__links' }, [...links, make('a', { href: `mailto:${COMPANY.email}` }, ['聯絡我們'])].map(link => make('li', {}, [link])))]),
    ...(notes.length ? [make('div', { class: 'site-foot__notes' }, notes.map(note => make('p', {}, [note])))] : [])
  ])])
}
