// 自己一套樣式的子站（官網、選家與收租），樣式只在自己的網站生效：建置時替每個選擇器加上「<html data-site> 是這個網站」。
// 本機的 Nuxt 把每個版面的 CSS 都放進每一頁，不加的話選家的 .card 會蓋掉官網的，也會弄亂安盈選股（2026-12-31）。
// 用 :where()，不改變選擇器的權重。data-site 由那個網站的版面（app/layouts/）放。檢查：scripts/check-site-scope.mjs
const SITES = /\/assets\/css\/(company|estate)\.css/

export const scoped = (selector, site) => {
  const own = `:where([data-site="${site}"])`
  const root = /^(?::root|html|\.dark|:where\(\.dark\))(?![\w-])/.exec(selector)?.[0] // 這幾個就是 <html> 自己
  return root ? root + own + selector.slice(root.length) : `${own} ${selector}`
}

const siteScope = () => ({
  postcssPlugin: 'site-scope',
  Once(root) {
    const site = SITES.exec((root.source?.input.file ?? '').replaceAll('\\', '/'))?.[1]
    if (site) root.walkRules((rule) => { if (!rule.parent?.name?.endsWith('keyframes')) rule.selectors = rule.selectors.map(s => scoped(s, site)) })
  }
})
siteScope.postcss = true

export default siteScope
