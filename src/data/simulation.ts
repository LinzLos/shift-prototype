// Simulation engine: the queue's current ranking scores every loan against the
// four live ranking factors at their CURRENT thresholds (the same rules the
// Queue Monitor "What's driving rankings" card describes). A simulation re-runs
// that scoring with the user's PROPOSED thresholds substituted for the
// conditions they added, then diffs the two rankings — so editing a threshold
// genuinely changes the results. The loan pool is a sample; headline counts are
// scaled to the queue's full active-loan population and labeled as estimates.

import { getLoans, getMetrics, type Loan } from './queues'

export type SimCondition = {
  label: string     // matches a ranking-factor label below
  proposed: string  // normalized text like "≤ 14 days" (see normalizeThreshold)
}

// A fully-specified builder condition — lives here (not in the screen) so
// QueueContext can persist scenarios per queue without importing React code.
export type ConditionData = {
  id: string
  label: string   // matches a Template.label for deduplication
  type: string
  attribute: string
  comparator: string
  current: string
  proposed: string
}

export type SimRow = {
  rank: number
  loan: string
  closing: string
  timeInQ: string
  ltv: string
  change: string
  changeType: 'positive' | 'negative' | 'neutral'
}

export type SimResult = {
  affected: number      // scaled to the queue's active count
  up: number
  down: number
  affectedPct: number   // % of active
  rows: SimRow[]
}

// How each factor's threshold is written, and the values it accepts.
const FORMATS: Record<string, { op: '≤' | '≥' | '>'; unit: string; unitPattern: RegExp; min: number; max: number }> = {
  'Closing Timeline':  { op: '≤', unit: ' days',  unitPattern: /^(d|days?)$/i,        min: 1,  max: 90 },
  'Processing Status': { op: '>', unit: ' hours', unitPattern: /^(h|hrs?|hours?)$/i,  min: 1,  max: 168 },
  'LTV Ratio':         { op: '≤', unit: '%',      unitPattern: /^%$/,                 min: 80, max: 100 },
  'DTI Ratio':         { op: '≥', unit: '%',      unitPattern: /^%$/,                 min: 1,  max: 100 },
}

/**
 * Validates typed input ("10", "10 days", "≤ 10 days") and returns it in the
 * factor's standard form, or null when it isn't a usable threshold.
 */
export function normalizeThreshold(label: string, raw: string): string | null {
  const f = FORMATS[label]
  const m = raw.trim().match(/^(≤|≥|<=?|>=?)?\s*(\d+)\s*([a-z]+|%)?$/i)
  if (!f || !m) return null
  const [, op, digits, unit] = m
  const isUpperBound = (o: string) => o === '≤' || o.startsWith('<')
  if (op && isUpperBound(op) !== isUpperBound(f.op)) return null
  if (unit && !f.unitPattern.test(unit)) return null
  const n = Number(digits)
  return n >= f.min && n <= f.max ? `${f.op} ${n}${f.unit}` : null
}

/** What to tell the user when normalizeThreshold rejects their input. */
export function thresholdHint(label: string): string {
  const f = FORMATS[label]
  return f.unit === '%'
    ? `Enter a whole percentage from ${f.min} to ${f.max}.`
    : `Enter a whole number of${f.unit} from ${f.min} to ${f.max}.`
}

// The live ranking rules — one threshold per factor. These match the template
// "current" values shown in the Condition Builder.
const CURRENT_THRESHOLDS: Record<string, number> = {
  'Closing Timeline': 30,  // closing within N days is prioritized
  'Processing Status': 48, // queued longer than N hours is prioritized
  'LTV Ratio': 80,         // LTV at or above 80 up to N% is prioritized
  'DTI Ratio': 43,         // DTI at or above N% is prioritized
}

/** First number in a threshold string; falls back to the current rule. */
export function parseThreshold(proposed: string, label: string): number {
  const m = proposed.match(/\d+(\.\d+)?/)
  return m ? parseFloat(m[0]) : CURRENT_THRESHOLDS[label] ?? 0
}

/** Whether a loan meets a factor's rule at a given threshold. */
function matchesRule(label: string, threshold: number, loan: Loan): boolean {
  switch (label) {
    case 'Closing Timeline':  return loan.daysToClose <= threshold
    case 'Processing Status': return loan.timeInQ > threshold
    case 'LTV Ratio':         return loan.ltv >= 80 && loan.ltv <= threshold
    case 'DTI Ratio':         return loan.dti >= threshold
    default:                  return false
  }
}

// Extra points for loans that still match when a rule is tightened.
const TIGHTEN_BOOST: Record<string, number> = {
  'Closing Timeline': 40,
  'Processing Status': 20,
  'LTV Ratio': 10,
  'DTI Ratio': 10,
}

/**
 * One factor's score under a proposed threshold. Only loans matching the
 * proposed rule gain points and no loan loses any, so a loan outside the rule
 * can never move up. (Zeroing the loans that drop out instead would cost an
 * 11-day loan more than a 29-day one, and lift the later closing above it.)
 */
function proposedScore(label: string, threshold: number, loan: Loan): number {
  const live = CURRENT_THRESHOLDS[label]
  const upperBound = label === 'Closing Timeline' || label === 'LTV Ratio'
  const tightened = upperBound ? threshold < live : threshold > live
  if (!tightened) return factorScore(label, threshold, loan)
  return factorScore(label, live, loan) + (matchesRule(label, threshold, loan) ? TIGHTEN_BOOST[label] : 0)
}

/** One factor's score contribution for one loan. Positive promotes. */
function factorScore(label: string, threshold: number, loan: Loan): number {
  switch (label) {
    case 'Closing Timeline':
      // Flat points for being in the window, plus a fixed urgency gradient.
      return loan.daysToClose <= threshold ? 40 + Math.max(0, 31 - loan.daysToClose) * 2 : 0
    case 'Processing Status':
      return loan.timeInQ > threshold ? Math.min(40, loan.timeInQ - threshold) : 0
    case 'LTV Ratio':
      return loan.ltv >= 80 && loan.ltv <= threshold ? loan.ltv - 79 : 0
    case 'DTI Ratio':
      return loan.dti >= threshold ? loan.dti - threshold + 5 : 0
    default:
      return 0
  }
}

/** Full ranking score under a given set of per-factor thresholds. */
function totalScore(loan: Loan, thresholds: Record<string, number>): number {
  return Object.entries(thresholds).reduce((s, [label, t]) => s + proposedScore(label, t, loan), 0)
}

function rankBy(pool: Loan[], thresholds: Record<string, number>): Map<string, number> {
  const sorted = [...pool].sort((a, b) =>
    totalScore(b, thresholds) - totalScore(a, thresholds)
    || a.daysToClose - b.daysToClose
    || a.id.localeCompare(b.id)
  )
  return new Map(sorted.map((l, i) => [l.id, i + 1]))
}

export function runSimulation(queue: string, conditions: SimCondition[]): SimResult {
  const metrics = getMetrics(queue)
  const pool = getLoans(queue)

  const proposedThresholds = { ...CURRENT_THRESHOLDS }
  for (const c of conditions) {
    if (c.label in proposedThresholds) proposedThresholds[c.label] = parseThreshold(c.proposed, c.label)
  }

  const baseRank = rankBy(pool, CURRENT_THRESHOLDS)
  const newRank = rankBy(pool, proposedThresholds)

  const changes = pool
    .map((loan) => ({ loan, rank: newRank.get(loan.id)!, change: baseRank.get(loan.id)! - newRank.get(loan.id)! }))

  const movedUp = changes.filter((c) => c.change > 0).length
  const movedDown = changes.filter((c) => c.change < 0).length
  const scale = metrics.active / pool.length

  // "Top 10 Rank Changes" = up to ten biggest movers, best new rank first.
  const movers = changes
    .filter((c) => c.change !== 0)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.rank - b.rank)
    .slice(0, 10)
    .sort((a, b) => a.rank - b.rank)

  const rows: SimRow[] = movers.map((c) => ({
    rank: c.rank,
    loan: c.loan.id,
    closing: `${c.loan.daysToClose} days`,
    timeInQ: `${c.loan.timeInQ} hrs`,
    ltv: `${c.loan.ltv}%`,
    change: c.change > 0 ? `+${c.change}` : `${c.change}`,
    changeType: c.change > 0 ? 'positive' : 'negative',
  }))

  const affected = Math.round((movedUp + movedDown) * scale)
  return {
    affected,
    up: Math.round(movedUp * scale),
    down: Math.round(movedDown * scale),
    affectedPct: Math.round((affected / metrics.active) * 1000) / 10,
    rows,
  }
}

/** Live per-condition insight — the count is computed, not asserted. */
export function insightFor(queue: string, label: string, proposed: string): string {
  const metrics = getMetrics(queue)
  const pool = getLoans(queue)
  const threshold = parseThreshold(proposed, label)
  const current = CURRENT_THRESHOLDS[label] ?? threshold
  const scaled = (n: number) => Math.round(n * (metrics.active / pool.length)).toLocaleString('en-US')
  const count = (t: number) => pool.filter((l) => matchesRule(label, t, l)).length
  const delta = Math.abs(count(threshold) - count(current))
  switch (label) {
    case 'Closing Timeline':
      return threshold < current
        ? `Tightening to ${threshold} days pulls priority off ~${scaled(delta)} loans closing later — the closest deadlines rise.`
        : `Widening to ${threshold} days spreads priority across ~${scaled(count(threshold))} loans in the window.`
    case 'Processing Status':
      return threshold < current
        ? `Lowering the cutoff promotes ~${scaled(delta)} additional stalled loans past ${threshold} hours in queue.`
        : `Raising the cutoff to ${threshold} hours drops ~${scaled(delta)} loans out of the stalled tier.`
    case 'LTV Ratio':
      return threshold > current
        ? `Raising the ceiling to ${threshold}% pulls ~${scaled(delta)} higher-LTV loans up the ranking.`
        : `Lowering the ceiling to ${threshold}% releases ~${scaled(delta)} loans from the high-LTV tier.`
    case 'DTI Ratio':
      return threshold > current
        ? `Tightening to ${threshold}% DTI drops ~${scaled(delta)} borderline loans from priority range.`
        : `Expanding to ${threshold}% DTI elevates ~${scaled(delta)} additional loans into priority range.`
    default:
      return `~${scaled(count(threshold))} loans match this condition.`
  }
}
