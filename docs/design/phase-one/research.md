# Design research for the group ledger

Reviewed on 9 December 2026 for task 1A.2. The first question for a member returning to a trip is “Who owes whom, and which expense changed that?” Put the balance direction in words, align amounts by their final digit, and let a member open the underlying receipt. Group artwork can identify the trip without competing with its numbers.

## What the skill returned

I ran the pinned UI UX Pro Max search locally with the public query `expense sharing ledger`. It suggested a static product demo and a flat, typography-led interface. The former fits the landing page, where a legible example can explain how settlement works. The latter fits group history, where light row separators and aligned numerals help people compare transactions. The generated palette assigned the same red to CTA accents and destructive actions. Give “Add expense” a distinct brand color and reserve destructive styling for the action that removes a record. Spell out “You owe” and “Owed to you” alongside the amount. [Pinned skill and query instructions](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/9ea32acb021f2a8cc1389cc941f9219c75d16e8e/.claude/skills/ui-ux-pro-max/SKILL.md)

To reproduce, run the following from the upstream revision’s `src/ui-ux-pro-max` directory.

```sh
python scripts/search.py "expense sharing ledger" --design-system -p Split -f markdown
python scripts/search.py "error summary validation" --domain ux -n 1
python scripts/search.py "client components" --stack nextjs -n 1
python scripts/search.py "dynamic type" --stack swiftui -n 1
python scripts/search.py "window size class" --stack jetpack-compose -n 1
```

## Where the advice fits

| Platform and question         | Relevance of the match                                                                                                                                                                        | Decision for Split                                                                                                                                                                                                                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next.js expense form          | High. The UX result describes focus after failed submission. The stack result places client rendering around interactive controls.                                                            | Keep account and group summaries server-rendered where available. On failed submission, focus a summary linking to the invalid fields and preserve the entered amounts. Check the keyboard path from the summary to the first split error.                                         |
| SwiftUI ledger readability    | High for text sizing. The match explicitly recommends Dynamic Type. Material placement comes from Apple’s HIG.                                                                                | Use system text roles and let a long merchant name and amount stack at accessibility sizes. Put Liquid Glass on standard navigation and controls. Keep ledger text on a stable surface. Check large text, VoiceOver order and Reduce Transparency on the iOS 27 target.            |
| Compose group list and detail | Low for adaptive navigation. The first “adaptive window” match covered color schemes. The narrower query above covered layout constraints. Neither identified an adaptive navigation pattern. | Follow the current window size class when deciding whether group history and receipt detail fit side by side. Use Material 3 theme roles and verify balance direction in both dynamic and fallback colors. Check resize, Back, font scaling and TalkBack on the Android 17 target. |

These ratings describe the returned advice for each question. Native behavior and performance still need device measurements. Apple identifies Liquid Glass as a functional layer for navigation above content. Android provides window size classes for layout decisions and Compose Material 3 for component and color roles. Use these platform sources to settle implementation details. [Apple HIG materials](https://developer.apple.com/design/human-interface-guidelines/materials) · [Android window size classes](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes) · [Material 3 in Compose](https://developer.android.com/develop/ui/compose/designsystems/material3)
