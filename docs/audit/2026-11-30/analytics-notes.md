# Analytics and date validation

Checked on 30 November 2026 against a production Next.js build. The
[structured report](analytics-report.json) records checks and limits, and
[calculation results](analytics-benchmark.json) record fixture sizes and timings.

The signed-in browser used standard database sessions and synthetic data in disposable
local Postgres. The initial example has an old ₹100 expense, an older ₹40 payment, and a
₹15 payment in the selected week: opening debt is ₹60, closing debt ₹45, and period
spending ₹0. Recording the remaining ₹45 makes both the chart and dashboard show zero.

| State                            | Screenshot                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| Payments without period expenses | [Desktop](analytics-payment-only-desktop.png), [mobile](analytics-payment-only-mobile.png) |
| Remaining payment recorded       | [Fully settled](analytics-fully-settled.png)                                               |
| Device-local expense input       | [New York input](expense-device-time.png)                                                  |

Browser checks also save the same fixed instant from Kolkata and New York, reject a
nonexistent DST time without a write, preserve the later occurrence and milliseconds
for an untouched repeated-hour default, and choose the earlier occurrence after editing
an ambiguous local time. Ledger display remains on the Kolkata day in both browsers.
The report includes future-dated expenses explicitly rather than dropping recorded debt.

Tests cover authorization, repeatable snapshots during concurrent writes, exact signed
balances, former payers, legacy settled flags, large SQL totals, calendar boundaries,
and 100 seeded ledgers. Historical flags/timestamps are not repaired. A legacy notice
explains that earlier changes to settled flags are not reconstructed as historical events.

The benchmark preserves the old nested lookup as a comparison. It omits payments,
opening balances, and summaries that the new reducer computes. Small fixtures can be
slower with the additional work; large nested scans improve substantially. Nine samples
and an uncontrolled shared host are limited evidence. These are server calculation
measurements, excluding database, transport, client rendering, and field Core Web Vitals.
No client worker, runtime dependency, schema migration, or browser CI suite is added.
Real-device, OAuth, manual screen-reader, and broader performance work remain open.

Research checked for this change:

- [MDN datetime-local](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/datetime-local)
  explains that the field carries no timezone. The app therefore converts device wall
  time into an explicit instant and labels the entry/reporting zones.
- [MDN Date](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date)
  describes repeated-hour selection and normalization across gaps. The app rejects
  edited gap times and preserves the original instant for an untouched default.
- [PostgreSQL 17 repeatable reads](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-REPEATABLE-READ)
  explain the stable snapshot used for the related analytics queries.
