# Split design brief

9 December 2026 · Phase 1 · Baseline c4576a5

The group page should answer three questions at a glance. Who paid? What was my share? How much still needs settling? Use the same figures and names in each concept so reviewers can judge the layout independently of the example.

## Two ways to read the same trip

| Notebook · recommended                                                                 | Board                                                                            |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| ![Notebook group ledger on desktop](concepts/notebook-1280.png)                        | ![Board group ledger on desktop](concepts/board-1280.png)                        |
| [Phone preview](concepts/notebook-390.png) · [Responsive HTML](concepts/notebook.html) | [Phone preview](concepts/board-390.png) · [Responsive HTML](concepts/board.html) |

Choose Notebook for the first group-page implementation. A receipt beside the dated entries explains the balance with two numbers: ₹4,960 paid less a ₹1,820 share leaves ₹3,140 owed to you. Its stacked phone layout keeps that explanation together. Board's compact rows suit a frequent user scanning history. Both concepts use the same synthetic trip and were checked for overflow at 320, 390, 768 and 1280 CSS pixels. This recommendation is a design judgment pending user feedback. The proposed production palette below retains Split’s indigo action color while borrowing Notebook’s paper, rules and type hierarchy.

## Where the design changes first

| Screen               | Current experience                                                                                                       | Proposed change                                                                                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing              | The headline, two calls to sign in and feature cards surround a Goa trip example.                                        | Bring the example up alongside the headline. Give one hotel row enough space to show payer, bill and personal share. Keep one primary action within thumb reach.                                                       |
| Dashboard            | Group cards fill a responsive grid. The first group and the fiftieth get the same visual weight.                         | Keep the group name and personal balance on one reading line where they fit. Use a small group mark for recognition. Let long names wrap before the amount wraps.                                                      |
| Group                | Expenses and balances sit side by side on desktop. On phones every member balance precedes the expense list.             | Lead with the viewer’s balance and Add expense. Put individual balances behind a named disclosure on compact screens. Keep the date, payer and amount visible while scanning history.                                  |
| Add expense          | Changing the amount or participants recalculates shares immediately. Errors and offline confirmation appear in the form. | Keep amount, description and payer in reading order. Align the shares to a common right edge. Keep the submit control in flow above the keyboard and show any remaining allocation next to the split.                  |
| Profile and security | Profile exposes Google account details, saved changes and sign-out. Password and passkey management are planned.         | Keep saved changes reachable. When enrollment ships, show the method, device label, and recovery action in plain language. Dismissing a system prompt returns to the same screen with other sign-in methods available. |

## Proposed working palette and type

Use a warm paper surface (#FAF7EF), near-black ink (#252722), secondary ink (#545950), and a deep indigo action (#393883) for the notebook direction. Reverse to charcoal (#20221F), pale ink (#F3F1E9), muted ink (#B9BDB2), and lavender (#BBB7FF) in dark appearance. Use an underline and a shape change for selection. Reserve group color for the group's own mark. Use written “You owe”, “You’re owed” or “Settled” wherever money changes hands.

Use the existing sans or system sans at 16px for body and controls. Give the group name a native serif title, 28px compact and 40px wide, and use tabular numerals for amounts. Use platform text styles with Dynamic Type and scalable Compose units on mobile. Align currency and decimals without truncating them. Keep native text selection available for transaction details.

Use existing line icons with visible names on consequential actions. Try initials or a user-selected motif for group identity. Let ledger rows share a divider with 12px vertical padding. Start compact content at a 16px inset and expand to 32px where space allows. Preserve at least 44px interactive targets on web/iOS and 48dp on Android.

## Feedback and accessibility

| Situation                      | What people see or hear                                                                                                                       |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| First expense                  | “No expenses yet” and Add expense.                                                                                                            |
| Filter has no matches          | Keep the query visible and offer Clear filters.                                                                                               |
| Offline write recorded locally | “Saved on this device” with a link to saved changes. Keep the displayed projection labeled pending until acknowledged.                        |
| Save fails                     | Keep the draft. Describe which field needs attention or how to retry. For an expired session, explain how to sign back into the same account. |
| Payment acknowledged           | Announce the resulting balance once. Preserve focus on the initiating action or return it to a predictable heading if the action disappears.  |

Use a brief opacity transition (about 140ms) for state changes and immediate feedback under reduced motion. Test reading order with VoiceOver and TalkBack, text enlargement, keyboard navigation and real device keyboards during implementation. Check muted text, icons, focus indicators and selected states against their actual backgrounds. Keep transaction amounts on an opaque surface in the SwiftUI Liquid Glass implementation. On Android, let Material navigation adapt to available width. The first implementation slice should be the group header and ledger list, with before/after measurements on the same fixture.

Calculated WCAG contrast for primary ink, secondary ink and action text against paper is 14.09:1, 6.71:1 and 9.49:1 respectively. Against charcoal the corresponding ratios are 14.18:1, 8.39:1 and 8.65:1. These values cover solid color pairs. Overlays, focus rings, disabled states and the final native materials need checks on rendered surfaces.

## Evidence for the next change

- [Research and pinned design-skill queries](research.md)
- [Production performance baseline and budgets](performance.md)
- [Authentication staging inventory](staging.md)
