// Ranking engine. Every loan in a queue is scored against the shared rules
// (rules.ts). Applying a scenario adds a step on top; Loans, Queue Monitor and
// Simulation all pass the queue's applied steps, so they agree on the order.
//
// The model: a loan always keeps the points it earns under the original rules.
// A changed threshold never takes points away; it adds a boost to the loans
// that meet the new threshold. So a loan outside a proposed rule can never
// move up, and applying the original value again does not undo an earlier step.

import { getLoans, type Loan } from './queues'
import { RULES, formatThreshold, getRule, matches, parseThreshold, type Rule } from './rules'

export type SimCondition = {
  label: string     // matches a Rule.label
  proposed: string  // normalized text like "≤ 14 days"
}

// A builder condition — lives here (not in the screen) so QueueContext can
// persist scenarios per queue without importing React code.
export type ConditionData = SimCondition & {
  id: string
  type: string
  attribute: string
  comparator: string
}

export type SimRow = {
  rank: number
  loan: string
  closing: string
  timeInQ: string
  ltv: string
  change: string
  changeType: 'positive' | 'negative'
}

export type SimResult = {
  affected: number
  up: number
  down: number
  affectedPct: number   // % of the queue
  rows: SimRow[]
}

/** Stable empty value for queues with nothing applied. */
export const NO_APPLIED_RULES: SimCondition[][] = []

export type RankedLoan = Loan & { rank: number }

/** The threshold in force for a rule once the applied steps are counted. */
export function currentThreshold(rule: Rule, applied: SimCondition[][]): number {
  return applied.flat().reduce((t, c) => (c.label === rule.label ? parseThreshold(rule, c.proposed) ?? t : t), rule.live)
}

/**
 * Points a loan gains when a rule moves from one threshold to another. Only
 * loans matching the new threshold gain and none lose, so a loan outside the
 * rule can never move up. Bigger moves count for more.
 */
function shiftPoints(rule: Rule, from: number, to: number, loan: Loan): number {
  if (from === to || !matches(rule, to, loan)) return 0
  const shift = rule.weight * Math.min(1, Math.abs(to - from) / rule.span)
  const tightened = rule.op === '≤' ? to < from : to > from
  if (tightened) return shift
  if (matches(rule, from, loan)) return 0
  // Newly included. Loans the original rule never covered join at the bottom.
  return matches(rule, rule.live, loan) ? shift : Math.min(shift, rule.weight * rule.floor)
}

function score(loan: Loan, steps: SimCondition[][]): number {
  let total = 0
  for (const rule of RULES) {
    if (matches(rule, rule.live, loan)) total += rule.weight * rule.strength(loan)
    let from = rule.live
    for (const step of steps) {
      const c = step.find((s) => s.label === rule.label)
      const to = c ? parseThreshold(rule, c.proposed) : null
      if (to === null) continue
      total += shiftPoints(rule, from, to, loan)
      from = to
    }
  }
  // Rounded so that equal scores compare as equal and fall through to the tiebreak.
  return Math.round(total * 1e6) / 1e6
}

/** Every loan in the queue in priority order, with applied scenarios counted. */
export function rankLoans(queue: string, applied: SimCondition[][]): RankedLoan[] {
  return getLoans(queue)
    .map((loan) => ({ loan, points: score(loan, applied) }))
    .sort((a, b) =>
      b.points - a.points
      || a.loan.daysToClose - b.loan.daysToClose
      || a.loan.id.localeCompare(b.loan.id)
    )
    .map(({ loan }, i) => ({ ...loan, rank: i + 1 }))
}

/** How the order would change if `conditions` were applied on top of `applied`. */
export function runSimulation(queue: string, conditions: SimCondition[], applied: SimCondition[][]): SimResult {
  const before = new Map(rankLoans(queue, applied).map((l) => [l.id, l.rank]))
  const after = rankLoans(queue, [...applied, conditions])
  const moved = after
    .map((loan) => ({ loan, change: before.get(loan.id)! - loan.rank }))
    .filter((c) => c.change !== 0)
  const up = moved.filter((c) => c.change > 0).length

  // "Top 10 Rank Changes" = the biggest climbs and the biggest drops, five of
  // each where there are enough, best new rank first.
  const bySize = [...moved].sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.loan.rank - b.loan.rank)
  const climbs = bySize.filter((c) => c.change > 0)
  const drops = bySize.filter((c) => c.change < 0)
  const climbCount = Math.min(climbs.length, Math.max(5, 10 - drops.length))
  const rows: SimRow[] = [...climbs.slice(0, climbCount), ...drops.slice(0, 10 - climbCount)]
    .sort((a, b) => a.loan.rank - b.loan.rank)
    .map(({ loan, change }) => ({
      rank: loan.rank,
      loan: loan.id,
      closing: `${loan.daysToClose} days`,
      timeInQ: `${loan.timeInQ} hrs`,
      ltv: `${loan.ltv}%`,
      change: change > 0 ? `+${change}` : `${change}`,
      changeType: change > 0 ? 'positive' : 'negative',
    }))

  return {
    affected: moved.length,
    up,
    down: moved.length - up,
    affectedPct: Math.round((moved.length / after.length) * 1000) / 10,
    rows,
  }
}

/** One sentence on what a proposed threshold does, counted over the whole queue. */
export function insightFor(queue: string, label: string, proposed: string, applied: SimCondition[][]): string {
  const rule = getRule(label)
  const to = rule ? parseThreshold(rule, proposed) : null
  if (!rule || to === null) return ''
  const from = currentThreshold(rule, applied)
  if (to === from) return 'Same as the current rule, so rankings stay as they are.'

  const loans = getLoans(queue)
  const count = (t: number) => loans.filter((l) => matches(rule, t, l)).length
  const now = count(from)
  const next = count(to)
  const n = (x: number) => `${x.toLocaleString('en-US')} loan${x === 1 ? '' : 's'}`
  const text = formatThreshold(rule, to)
  if (next === 0) return `No loans in this queue are ${text}, so rankings stay as they are.`
  if (runSimulation(queue, [{ label, proposed }], applied).affected === 0) return `${n(next)} meet ${text}, but no loan changes rank.`
  if (next === now) return `The same ${n(now)} meet this rule.`
  return next < now
    ? `${n(next)} meet ${text} and gain priority. ${n(now - next)} that meet the current rule don't.`
    : `${(next - now).toLocaleString('en-US')} more loan${next - now === 1 ? '' : 's'} meet ${text} and gain priority.`
}
