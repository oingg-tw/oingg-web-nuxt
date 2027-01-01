// 不開瀏覽器、不用伺服器的檢查，一次跑完；推送前（.githooks/pre-push）和 CI 都跑這一支。
// 新的檢查把名字（check-<名字>.mjs）加進下面這串。Run: pnpm selfcheck
import { execFile } from 'node:child_process'
import { availableParallelism } from 'node:os'

const names = `
  number-format font-size-rem site-scope tables component-library breakpoints empty-text price-breaks
  balance-composition metric-composition sheet-grid chart-palette holdings-metrics holdings-summary broker-trade-csv
  business-auth line-login statement-lines holdings-traits friend-list data-sources river-zone http-error security-path
  growth-log-scale screener-url screener-held trading-halt audit-opinion audit-and-funds regulatory-events shareholders
  receivables-aging note-details price-direction rank-nav preset-changes cold-start-timing business-shapes release-notes
  record-deploy reit-nav etf-month metric-page-links home-agenda quadrants search-text dividend-event capital-increases
  screener-strategies capital-reductions disposal-gain trading-flows macro-series occupations sub-sites loan-math loan-rates
  market-alerts lookback-window company-profile cash-dividend-card housing-card null-reason swr-cache chart-empty
  margin-cap lighthouse-seo stock-news newsletter deploy-guard six-dimensions cyclicality ulcer-index factor-history
  moving-averages etf-price technical-indicators option-groups metric-index construction-profile financial-profile holdings-digest
  preferred-ratings learn-routes business-group blog-chart watchlist-import restore-order
`
  .trim()
  .split(/\s+/)

const failed = []
const left = [...names]
await Promise.all(
  Array.from({ length: Math.min(8, availableParallelism()) }, async () => {
    for (let name; (name = left.shift());) {
      await new Promise((done) =>
        execFile(process.execPath, [`scripts/check-${name}.mjs`], { maxBuffer: 1e8 }, (error, stdout, stderr) => {
          if (error) {
            failed.push(name)
            console.error(`\n== check-${name}\n${stdout}${stderr}`)
          }
          done()
        })
      )
    }
  })
)
if (failed.length) {
  console.error(`selfcheck：${names.length} 支裡有 ${failed.length} 支沒過：${failed.join('、')}`)
  process.exit(1)
}
console.log(`selfcheck：${names.length} 支都過`)
