# Expense search validation

Checked on 30 November 2026 against a production Next.js build, Chromium, and
disposable PostgreSQL 17. [search-report.json](search-report.json) records the
checks, representative query plans, and limits. All users and ledger data shown
are synthetic; signed-in checks use ordinary local database sessions.

| State                                                                  | Screenshot                     |
| ---------------------------------------------------------------------- | ------------------------------ |
| Desktop description search, 50 of 63 results                           | [1440px](search-desktop.png)   |
| Phone description search                                               | [390px](search-mobile.png)     |
| Combined literal description, category, payer, date and amount filters | [Desktop](search-filtered.png) |

The browser fixture contains 127 expenses. Checks covered pagination, browser
Back, shareable URL state, invalid ranges, empty results, reset, invalid cursor
recovery, and unchanged full-ledger balances. The collapsed and expanded filter
forms fit all 12 tested widths from 320px through 1440px. Three axe scans found no
violations; screenshots were also visually reviewed. Offline search and reset
explicitly cover the loaded page; reconnect and reapply restore server search.
Reloading offline still shows the public fallback without private cached history.

All 179 tests passed, including real Postgres action tests for authorization,
removed membership, exact amounts, literal wildcard characters, all sort orders,
concurrent insertion, and microsecond cursor precision. Frozen dependency install,
TypeScript, production build, and changed-file formatting also passed.

Representative date and amount page queries against 10,000 fixture expenses used
their respective composite indexes and read 51 rows (50 results plus a lookahead).
These local SQL timings exclude network and are not production latency promises.
Counts, payer options, and leading-wildcard substring search can still scan group
data. Cross-group activity, a full private offline index, physical-device checks,
Google OAuth, and manual screen-reader review remain outside this change.

Migration `0003_expense_history_indexes.sql` adds two indexes without changing
financial rows. Ordinary `CREATE INDEX` can block writes on populated databases;
review and schedule its production rollout. Search remains correct before those
indexes are applied. No production migration was run.

The separate [native apps and authentication proposal](https://github.com/EvolutionX-10/split/pull/7)
plans SwiftUI, Compose, passwords, and passkeys. This search PR does not implement
those future clients or authentication changes.
