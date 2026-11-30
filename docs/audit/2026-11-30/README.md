# Responsive workspace validation

Checked on 30 November 2026 using a production Next.js build and Chromium. See
[responsive-report.json](responsive-report.json) for fixture sizes, checks, and limits.
The signed-in checks used normal database sessions in disposable local Postgres.
No production authentication bypass, production data, or schema change was used.

| View          | Mobile                      | Desktop                         |
| ------------- | --------------------------- | ------------------------------- |
| Landing       | [390px](landing-mobile.png) | [1440px](landing-desktop.png)   |
| Group         | [390px](group-mobile.png)   | [1440px](group-desktop.png)     |
| Shared dialog | [390px](dialog-mobile.png)  | [1440px](dialog-desktop.png)    |
| Analytics     | —                           | [1440px](analytics-desktop.png) |

Landing and analytics screenshots include the complete document. Group and dialog
screenshots show the viewport; the 51-member fixture continues below it. All names,
amounts, and transactions shown are synthetic fixtures. Screenshots were visually
reviewed as well as checking document overflow and automated accessibility rules.

The local Playwright checks covered public/protected routes, CSS breakpoints, dialog
focus and draft preservation, form errors, actual expense/payment writes, offline
save/reconnect/reload, expanded chart tables, and reduced motion. Real Chromium zoom
used host zoom preferences: a 1280px browser had 640/320 CSS-pixel viewports at 200/400%.
A smaller viewport height checks reflow but does not reproduce a phone's virtual keyboard.

These are local audit results, not a committed browser CI suite or a WCAG certification.
CI continues to run the financial/auth/replay regressions, TypeScript, and production
build. Real-device PWA checks, Google OAuth, and manual screen-reader review remain open.
Analytics settlement/timezone correctness is the next roadmap step; the chart tables
present the existing dataset and do not change its calculation semantics.

The subsequent [analytics and date audit](analytics-notes.md) records the settlement,
period-opening, and timezone fixes after the responsive audit above.

The subsequent [expense search audit](search-notes.md) records pagination, filters,
authorization, offline limits, and indexed query measurements.

The [native foundation report](native-foundation-report.json) records the subsequent
shared-service extraction, draft command/portable fixtures, frozen receipt compatibility,
and production-browser expense/payment/offline smoke checks. This does not establish
native authentication, builds or device performance.

The [isolated authentication proof](auth-proof-report.json) subsequently records
candidate password/recovery, OAuth and virtual-browser passkey checks, with its
[scope and staging gaps](../../authentication-proof-results.md).
