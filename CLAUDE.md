# Project rules: Shift

Global rules in `~/.claude/CLAUDE.md` apply. This file is what is specific to Shift. The brief is `spec/BRIEF.md`; read it before changing behaviour.

- **Design system:** Tiny Wire, tokens and fonts only, vendored in `src/lib/` and pinned by `src/lib/.tinywire-version`. Never edit those files; run `scripts/sync-tinywire.sh` to update. App tokens and overrides go in `src/index.css`.
- **Colour:** read a Tiny Wire token (`var(--…)`). No hex or `rgba` in screens or components. Two known exceptions with no token: the dialog's dimmed layer and the nav rail's shadow.
- **Where things live:** screens in `src/screens/`, shared parts in `src/components/`, simulated data and the ranking engine in `src/data/` (`rules.ts` holds the one rule set, `simulation.ts` ranks loans), the move ledger in `src/data/ledger.ts`, shared queue state in `src/queueState.ts` and `src/QueueContext.tsx`.
- **State: one source per fact.** These rules exist because the same bug kept returning when each screen worked a fact out for itself.
  - *Who is on a queue* comes only from `teamNow(queue, moves)` in `src/data/team.ts`. Who could still be moved in comes from `availableFor`, and the Roster screen's list from `rosterNow`, both built on it. No screen filters a roster or the move ledger itself; other ledger questions, and the rule for recording a move, are in `src/data/ledger.ts`. The one deliberate exception: a historical range on Queue Monitor shows the team as it was.
  - *Never store what can be worked out.* A label, count, badge or flag that follows from other state is worked out by one named function and read wherever it is shown (`actioned`, the custom range label, capacity load and gap are all derived).
  - *State that belongs to a queue:* inside a component that can be rebuilt, give the component `key={queue}`; in a screen root, store the queue it belongs to and compare (`pickerQueue`, `runningQueue`); if it must survive leaving the screen, put it in `QueueContext`, keyed by queue.
  - *Closing things:* every menu, picker and list closes through `useDismiss` (Escape or a press outside). Do not hand-write document listeners for this. The move dialog itself is the exception: it keeps its own Escape handling and focus trap.
  - *Known gap:* how many loans each person carries after a move is still worked out separately by Loans and by the Capacity and Roster lists.
  - Fix a state bug at its source, not on the screen where it was noticed.
- **Styling is inline** (style objects per screen). Anything that must change on a phone needs a class, because inline styles cannot take media queries. Phone rules sit in one block at the end of `src/index.css`, under `@media (max-width: 768px), (max-height: 500px)`.
- **Dialogs and toasts** render on `document.body` with `createPortal`, because the screen wrapper is animated and would trap anything `position: fixed`.
- **All numbers are illustrative estimates.** Never describe them as real or as abstracted business figures. No real names.
- **Do not add content, screens or copy** without a yes. Ranking stays driven by the weights in `rules.ts`.
- **Check:** `npm run check` (typecheck, lint, Tiny Wire drift check, build). The drift check needs the `tiny-wire` repo beside this one.
- **Deploy:** Netlify site `shift-prototype`. It is not linked to GitHub, so nothing deploys on push. `/ship` makes a preview; `/launch` from `main` is the only way to production.
- **Phone check:** the browser pane cannot go narrower than the page, so test phone widths in a same-origin iframe at 320, 375 and 430px, and check that no card is hiding content, not only that the page does not scroll sideways.
