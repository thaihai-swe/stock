# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Vietnamese retail and semi-professional stock investors trading on HOSE, HNX, and UPCoM who manage personal portfolios, track FIFO realized/unrealized P&L, and perform fundamental + macro valuation. Product is evolving toward a commercial-grade multi-user platform for Vietnamese retail investors.

## Product Purpose

Provide a single operational workspace for Vietnamese equity investors to:
- Track real-time portfolio holdings, FIFO trade ledger, corporate actions, dividends, cash balance, and capital-turnover ROI.
- Benchmark portfolio performance against VN-Index, VN30, and Vietnamese ETFs/open-end funds, and export periodic (monthly/quarterly/yearly) tear-sheet reports.
- Run deep single-stock valuation (10 quantitative models, 7 value traps, 3-statement VAS TT200 financials, historical P/E & P/B bands, classic philosophies) and Vietnam macro/sector rotation analysis.

Success means an investor can check portfolio health, record a trade or corporate action, or evaluate a Vietnamese stock's margin of safety within seconds with institutional clarity and zero data ambiguity.

## Positioning

Purpose-built for the Vietnamese stock market's specific accounting and market mechanics (VAS TT200 statements, 6 Vietnam data traps such as parent-company net income and stock-dividend share dilution, 5-phase Vietnam macro regime, HNX 10Y bond yields, SJC/PNJ gold spreads, and FIFO tax/fee rules), combining local-JSON 0ms market analytics with ACID SQLite/Turso transaction storage.

## Operating Context

- Used daily during Vietnam market hours (09:00–15:00 ICT, Mon–Fri) for quick portfolio/price checks and order logging, and on evenings/weekends for deep financial research, DCA planning, and periodic performance review.
- Primary device: desktop/laptop browser (1280px–1920px), with responsive mobile web support for on-the-go portfolio checks.
- Supports Vietnamese language UI, VND currency formatting, Privacy Mode (masking sensitive balances), and Light/Dark ambient environments.

## Capabilities and Constraints

- **4 Core Navigation Pillars (max 2 levels):** `Danh Mục` (default), `Giao Dịch`, `Nghiên Cứu`, `Thị Trường` + `Cài Đặt` + `Cmd/Ctrl + K` command palette.
- **Tech Stack:** React 18, Vite, Tailwind CSS, Recharts, Lucide icons, `@tanstack/react-query`, Express + SQLite/Turso backend, Python 3.11 data pipeline.
- **Strict Data Separation:** User transactions in ACID SQLite/Turso; market/macro/financials in static JSON snapshots for 0ms reads.
- **AI Governance:** Real-time AI Copilot exclusively through `POST /api/ai/copilot` with heuristic fallback; deep-dive reports generated offline via GitHub Actions.
- **Verification Gate:** Every UI change must pass `npm test && npm run build`.

## Evidence on Hand

- Live React SPA codebase in `src/` with 13 passing JS test suites (`scripts/run_all_js_tests.mjs`).
- Real Vietnam market & fundamental datasets in `data/` (`fundamentals_cache.json`, `macro_valuation.json`, `macro_indicators.json`, `financials/*.json`).
- Technical architecture and data catalog in `AGENTS.md` and `docs/DATA_CATALOG.md`.

## Product Principles

- **Precision before decoration:** Financial numbers (VND, %, P/E, MoS, FIFO P/L) must be immediately scannable with tabular numerals, unambiguous positive/negative semantics, and zero visual noise.
- **Calm operational density:** Present high-value portfolio and valuation data cleanly without nested-card clutter, loud gradients, or AI-generic purple/cyan chrome.
- **Progressive disclosure:** Surface core decisions (NAV, P/L, Margin of Safety, Regime) immediately; keep advanced forensic/sandbox/DCF tools one click away.
- **Vietnamese-first clarity:** Copy, labels, dates, currency, and market conventions speak natural Vietnamese investor language.
- **Trustworthy transparency:** Always distinguish real audited data, live quotes, heuristic fallbacks, and user-entered transactions.

## Accessibility & Inclusion

- WCAG AA contrast (≥ 4.5:1 body text, ≥ 3:1 large text/UI controls) in both Light and Dark modes.
- Full keyboard accessibility (`Cmd/Ctrl + K` command palette, focus rings, accessible form labels) and tabular figures for numeric tables.
