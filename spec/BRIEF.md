<!-- BRIEF.md: what Shift is, who it is for, and what done means. DRAFT written 2026-12-29 from the build itself; lines marked (check) are for Lindsay to confirm or change. -->

# Shift

## 1. Intent and users

Shift is a rebuild, for the portfolio, of the loan-allocation operations console Lindsay designed (the RocketGO case study). It shows how an operations lead keeps loan queues moving: watching live demand, moving specialists between queues, and changing how loans are ranked so the ones at risk of missing closing are worked first.

It has two audiences. In the story, the user is an operations lead. In practice, the reader is a hiring manager or reviewer clicking through from zunigo.net, who will pick any queue and try any control.

Internal system names have been changed, and all numbers are illustrative estimates, not real data.

## 2. Design system

Tiny Wire, vendored at v1.7 (`src/lib/tokens.css`, `src/lib/fonts.css`, pin in `src/lib/.tinywire-version`), synced with `scripts/sync-tinywire.sh`. Tokens and fonts only; the components are the prototype's own, written against those tokens.

## 3. Timebox

- **Decider:** me.
- **Cadence or deadline:** no fixed release. Changes go out when an interview or a reviewer's note calls for one. (check)

## 4. Acceptance criteria

1. Every screen works for every one of the 34 queues: no blank states, `NaN` or dead controls, whichever queue is picked.
2. A result follows its rule. In Simulation, tightening a threshold only moves up loans that meet it; a loan outside the rule never rises.
3. Inputs refuse what makes no sense (text, negatives, out-of-range) and say why, without losing what was typed.
4. Every screen fits a phone from 320px wide: nothing runs off the side, tables swipe, menus and dialogs stay on screen.
5. `npm run check` passes: typecheck, lint, Tiny Wire drift check, build.

**Evidence each change arrives with:** a Netlify preview URL and a screenshot of the changed screen.

## 5. Guardrails and out of scope

- **Guardrails:**
  - No real data, client names or internal system names.
  - Rank is driven by weighted sub-attributes (closing 70%, time in queue 12%, LTV 9%, DTI 9%). That weighting is a design position, not a bug.
  - Do not present the prototype as exactly what shipped. See "Decided" below.
  - No content, screens or copy added without Lindsay's yes.
  - Vendored Tiny Wire files are never hand-edited.
- **Out of scope:**
  - A back end, sign-in or saved data. Everything is simulated in the browser and resets on reload.
  - A full redesign of the screens for phones. They fit and work; they are not reworked.
  - "Documentation Status" as a ranking rule. It was never in the real work.

## 6. Success signal

- **Product:** a reviewer can click through any queue without finding a broken state. (Proxy: reviewer notes received after a walkthrough.)
- **AI-assisted process:** a fix lands right the first time, checked on the live site, with no line added to `~/Dev/active/ide-setup/misses.md`.

## 7. Ledger

| Idea | First preview | Launched | Outcome |
| --- | --- | --- | --- |
| Reviewer's fixes: text accepted as a closing timeline; loans outside a rule rising | 2026-12-28 | 2026-12-29 | Fixed and confirmed on the live site; reply sent to the reviewer |
| Works on a phone: bottom bar, swiping tables, menus, dialog | 2026-12-29 | 2026-12-29 | Live |
| Viz Lab archived; colours moved onto Tiny Wire tokens | 2026-12-29 | not yet | On a preview |

## Decided / Open questions

**Decided**
- 2026-12-28: The footer and README say names are changed and numbers are illustrative estimates.
- 2026-12-28: The rule weights are 70 / 12 / 9 / 9. Loan closing dates spread to 45 days.
- 2026-12-29: What shipped. Everything shown shipped except (1) the condition builder in Simulation as shown; a table-based condition simulation shipped instead, and (2) moving team members, which was designed but not built before Lindsay left.
- 2026-12-29: Apply is a forward change. You cannot undo in a live production line, so the lack of an undo is not a gap.
- 2026-12-29: Production goes out one way only, by `/launch`.
- 2026-12-29: Viz Lab is archived at the git tag `archive/viz-lab`.

**Open**
- The scoring model. Base rank comes from the weights, but applying a changed threshold adds a points boost on top, so re-applying the original value does not restore the original order. The cleaner version (score from current thresholds and weights only) is about half a day and changes the demo numbers.
- Moving a whole team shows `NaN` on Performance.
- The critical alert shows on all 34 queues.
