# Accessibility Conformance Statement — 安盈選股

This is the full statement, for the AA mark application and for anyone who wants to check the claim. The page `/accessibility` carries a shorter version for readers since 2026-12-15 (the user's「無障礙聲名保留給用戶看的內容就好，程式技術細節不需要揭露」): the technologies relied upon, the check scripts and the manual checklist are written only here. The standards, the limitations and the dates must match the page.

**Statement date:** 2026-12-22
**Last review:** 2026-10-08 (the date of the evidence in `docs/a11y/evidence/`)

## Standards

安盈選股 is built to conform to:

- **WCAG 2.2 Level AA** (W3C Web Content Accessibility Guidelines 2.2, Level A and Level AA success criteria).
- **網站無障礙規範, Level AA** (Taiwan's Web Accessibility Guidelines, amended by the Ministry of Digital Affairs on 29 May 2026, 數位政府字第11540006711號, in force since 30 November 2026; 87 success criteria, aligned with WCAG 2.2). Until 2026-12-22 this statement named version 2.0, which that amendment had replaced.

## Scope

The whole site, public and signed-in: the landing page, 股東月曆 (shareholder calendar), the 普通股／特別股／ETF screeners and the 選股策略 (screening strategies) page, REITs 總覽 (the REIT list), every 個股 page family, the individual 特別股, ETF and REIT pages, 排行 (rankings), 集團股 (business groups), the market pages such as 注意與處置股票 (attention and disposition stocks), 新手專區 (lessons for beginners), 總經特區 (macro zone), the blog and 外觀設定 (appearance), and the signed-in 今日摘要 (daily digest), 持股管理 (holdings), 觀察清單 (watchlist) and 帳號 (account) pages. 產業索引 (industry index) and the sector pages are hidden since 2026-12-06 and are not part of the scope until they return.

**Third-party content:** the sign-in dialog is rendered by FirebaseUI. Its markup is Firebase's; the site overrides its colours where contrast required it and lists anything it cannot change under *Known limitations*.

## Technologies relied upon

HTML, CSS, JavaScript, WAI-ARIA, SVG. Charts are drawn with ECharts as SVG, each exposed as `role="img"` with an accessible name; each chart's main figures are also on the page as text or in an HTML table.

## Evaluation methods

1. **Automated, repeatable by anyone with the repository:** `node --env-file=.env scripts/check-a11y-pages.mjs` runs axe-core 4.13 (tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`) against one example of every kind of public page in light and dark mode at 375 px (touch) and 1440 px, checks the page title, a single `<h1>`, horizontal overflow, touch-target size (WCAG 2.5.8), and page errors, and writes `report.json` and `summary.md`. The same axe configuration runs in `scripts/check-stock-pages.mjs` (the 個股 metric and statement pages), `scripts/check-hub-pages.mjs` (ranking, lesson and macro pages) and `scripts/check-macro-rail.mjs`. The `A11Y_LOGIN=1` mode repeats the run signed in with a dedicated test account.
2. **Manual checklist:** `docs/a11y/conformance.md` lists every WCAG 2.2 A/AA success criterion with its method (which axe rules, or which manual procedure), its status and the sample pages used.
3. **Freego 2.0** (the Ministry of Digital Affairs' checker) is run against the deployed site before the AA mark application; its result PDF is kept in `docs/a11y/evidence/`.

## Keyboard shortcuts (accesskeys)

Following the Taiwan convention: **Alt+U** top area (home), **Alt+C** main content, **Alt+S** search, **Alt+L** left navigation (on pages that have one), **Alt+Z** footer. Firefox uses Shift+Alt+letter. The full list is on `/sitemap`.

## Known limitations

- **Sign-in dialog (FirebaseUI):** the widget's own markup is third-party. Colours that failed contrast have been overridden; anything found later is listed here with a date.
- **Touch targets between 24 px and 44 px:** a few text links in the header and footer, and the day cells of the shareholder calendar on a 375 px screen, measure 24–43 px. They meet WCAG 2.2 Level AA (2.5.8, 24 px) but not the AAA 44 px target (2.5.5). All form controls and buttons are at least 44 px on touch devices.
- **Charts:** a chart is described by its accessible name and by the text or table beside it, not by a narrated summary; a table may cover fewer years than its chart.

## Feedback

If any part of 安盈選股 is hard to use, write to **ian.chu@oingg.com**. Say which page and which assistive technology or browser you were using. We will reply as soon as we can.

## Formal approval

This statement is published by 蔓馥金融科技股份有限公司, the operator of 安盈選股.
