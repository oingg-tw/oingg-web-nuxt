// Dynamic sitemap source for the hub pages (2026-09-19, the SEO build) — the sibling of
// stocks.get.ts. Only the DYNAMIC routes are listed here; /stock, /rank, /learn, /screener and
// /industries are static app pages that @nuxtjs/sitemap discovers on its own (includeAppSources).
// Same datasets as the pages (server/utils/hub-data.ts), so a URL is in the sitemap exactly when
// its page renders indexable:
// - /industry/{code}-{slug}: sectors with ≥ 5 ranked rows（fewer → the page is noindex）; hidden since 2026-12-06;
// - /rank/{slug}: every RANK_PAGES entry, lastmod = the ranking's own latest knowledgeDate;
// - /learn/lessons/{課}/…: every screen of every lesson（新手專區，2026-12-04；the old /learn/{slug} pages went on 2026-12-06 and 301 to the lessons）;
// - /preferred/{code}（2026-10-18 moved from /screener/preferred）and /etf/{code}（2026-10-18 moved from /screener/etf）: every preferred stock and ETF（2026-10-15, the per-symbol
//   pages of the screener zone）; /reit/{code}（2026-10-30）: every listed REIT.
// No lastmod where none is truthful（industry pages）.
// const INDEXABLE_ROW_FLOOR = 5

export default defineEventHandler(async () => {
  const urls: { loc: string; lastmod?: string }[] = []

  // 產業索引 2026-12-06 整個先隱藏（使用者：「整個產業索引功能請先註解掉。」）：類股頁轉到首頁，不列；恢復時打開這一段與上面的 INDEXABLE_ROW_FLOOR
  // const sectors = (await settle(getSectors())) ?? []
  // const companies = await Promise.all(sectors.map(sector => settle(getSectorCompanies(sector.code))))
  // 類股首頁（指標速覽）與每個面向一頁（2026-10-21，INDUSTRY_FACETS）
  // sectors.forEach((sector, index) => {
    // if (!sectorPath(sector.code) || (companies[index]?.rows.length ?? 0) < INDEXABLE_ROW_FLOOR) return
    // for (const facet of INDUSTRY_FACETS) urls.push({ loc: industryFacetPath(sector.code, facet.key) })
  // })

  for (const page of RANK_PAGES) {
    const ranking = await settle(getRanking(page.slug))
    urls.push(ranking?.asOf ? { loc: rankPath(page.slug), lastmod: ranking.asOf } : { loc: rankPath(page.slug) })
  }

  // 新手專區的課（2026-12-04）：開場、每一步、小結各一個網址。舊版的指標教學頁、主題、六組與指標辭典 2026-12-06 淘汰（301 到課程）
  for (const lesson of LEARN_LESSONS) for (const loc of learnLessonPaths(lesson)) urls.push({ loc })

  // 安盈總經與安盈選貸的每一頁（nuxt.config 的 pages 那一份排除了 /macro 與 /loan，免得列兩次）：有子網域時寫它的完整網址（shared/utils/sub-sites.ts）。
  // No lastmod: the upstream schedule is not something this route knows, and guessing one would be a guess dressed as a fact.
  const { mainUrl } = useRuntimeConfig().public
  const macroPaths = ['/macro', ...['business-cycle-clock', ...MACRO_PAGES.map(page => page.slug), 'market-events', 'occupations'].map(macroPagePath)]
  // 職業薪水一種一頁（2027-01-01）
  const salaries = await settle(getOccupationSalaries())
  for (const row of salaries ? occupationPageOf(salaries, null)!.occupations : []) macroPaths.push(`/macro/occupations/${row.slug}`)
  // 公務員、警察、老師、軍人照薪級表另外寫
  for (const type of ['civil-servant', 'police-officer', 'teacher', 'soldier']) macroPaths.push(`/macro/occupations/${type}`)
  for (const path of [...macroPaths, ...LOAN_NAV_ITEMS.map(item => item.to)]) urls.push({ loc: publicUrl(path, '', mainUrl) })

  // 特別股每檔四個面向（2026-10-18；後綴同 app/utils/preferred-stock.ts 的 PREFERRED_FACETS）
  for (const stock of (await settle(cachedPreferredStocks())) ?? []) {
    for (const suffix of ['', '/redemption', '/dividends', '/terms']) urls.push({ loc: `${preferredStockPath(stock.symbol)}${suffix}` })
  }
  // ETF 每檔十二頁（速覽＋十一個面向；價格走勢 2027-01-01 加；後綴同 app/utils/etf-pages.ts 的 ETF_FACETS）
  for (const symbol of (await settle(cachedEtfSymbols())) ?? []) {
    for (const suffix of ['', '/price', '/distributions', '/distribution-composition', '/distribution-fill', '/expenses', '/returns', '/size', '/premium-discount', '/liquidity', '/holders', '/profile']) urls.push({ loc: `${etfPath(symbol)}${suffix}` })
  }
  // REITs 每檔七頁（2026-10-30，成交量與持有人結構 2026-11-23 加；後綴同 app/utils/reit-pages.ts 的 REIT_FACETS）。清單同 /screener/reits，約 6 檔
  for (const reit of (await settle(businessFetch<{ entries: { symbol: string }[] }>('/reits')))?.entries ?? []) {
    for (const suffix of ['', '/nav', '/liquidity', '/holders', '/distributions', '/properties', '/profile']) urls.push({ loc: `${reitPath(reit.symbol)}${suffix}` })
  }

  return urls
})
