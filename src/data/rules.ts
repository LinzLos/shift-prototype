// The loan ranking rules, defined once. Queue Monitor's "What's driving
// rankings" card, the Simulation builder, and the ranking engine all read these.

import type { Loan } from './queues'

export type Rule = {
  label: string
  type: string        // builder pill
  attribute: string   // builder pill
  comparator: string  // builder pill
  noun: string        // short name for "Closing ≤ 30 days"
  op: '≤' | '≥' | '>'
  unit: string
  unitPattern: RegExp
  min: number
  max: number
  live: number        // threshold in force before anything is applied
  suggested: number   // prefilled proposal
  weight: number      // most points the rule can award; weights total 100
  span: number        // threshold change that counts as a full-weight shift
  value: (loan: Loan) => number
  strength: (loan: Loan) => number // share of the weight a matching loan earns, floor–1
  floor: number       // smallest share a matching loan earns
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

export const RULES: Rule[] = [
  {
    label: 'Closing Timeline', type: 'Timeframe', attribute: 'Closing Timeline', comparator: 'Closing Date Proximity',
    noun: 'Closing', op: '≤', unit: ' days', unitPattern: /^(d|days?)$/i, min: 1, max: 90,
    live: 30, suggested: 14, weight: 70, span: 30, floor: 0.2,
    value: (l) => l.daysToClose,
    // Loans closing within 5 days outscore any later loan, even one meeting
    // every other rule; after that, urgency tapers to the floor at 30 days.
    strength: (l) => l.daysToClose <= 5
      ? 1 - (l.daysToClose - 1) * 0.02
      : clamp(0.48 - (0.28 * (l.daysToClose - 6)) / 24, 0.2, 0.48),
  },
  {
    label: 'Processing Status', type: 'Timeframe', attribute: 'Processing Status', comparator: 'Time in Queue',
    noun: 'Time in queue', op: '>', unit: ' hours', unitPattern: /^(h|hrs?|hours?)$/i, min: 1, max: 168,
    live: 48, suggested: 24, weight: 12, span: 48, floor: 0.5,
    value: (l) => l.timeInQ,
    strength: (l) => clamp(0.5 + (l.timeInQ - 48) / 48, 0.5, 1),
  },
  {
    label: 'LTV Ratio', type: 'Numeric', attribute: 'Loan Risk Profile', comparator: 'LTV Ratio',
    noun: 'LTV', op: '≥', unit: '%', unitPattern: /^%$/, min: 1, max: 100,
    live: 80, suggested: 90, weight: 9, span: 20, floor: 0.5,
    value: (l) => l.ltv,
    strength: (l) => clamp(0.5 + (l.ltv - 80) / 40, 0.5, 1),
  },
  {
    label: 'DTI Ratio', type: 'Numeric', attribute: 'Debt-to-Income', comparator: 'DTI Ratio',
    noun: 'DTI', op: '≥', unit: '%', unitPattern: /^%$/, min: 1, max: 100,
    live: 43, suggested: 50, weight: 9, span: 15, floor: 0.5,
    value: (l) => l.dti,
    strength: (l) => clamp(0.5 + (l.dti - 43) / 30, 0.5, 1),
  },
]

export function getRule(label: string): Rule | undefined {
  return RULES.find((r) => r.label === label)
}

export function matches(rule: Rule, threshold: number, loan: Loan): boolean {
  const v = rule.value(loan)
  return rule.op === '≤' ? v <= threshold : rule.op === '≥' ? v >= threshold : v > threshold
}

export function formatThreshold(rule: Rule, n: number): string {
  return `${rule.op} ${n}${n === 1 ? rule.unit.replace(/s$/, '') : rule.unit}`
}

/** The number in a threshold, or null when the text isn't usable. */
export function parseThreshold(rule: Rule, raw: string): number | null {
  const m = raw.trim().match(/^(≤|≥|<=?|>=?)?\s*(\d+)\s*([a-z]+|%)?$/i)
  if (!m) return null
  const [, op, digits, unit] = m
  const isUpperBound = (o: string) => o === '≤' || o.startsWith('<')
  if (op && isUpperBound(op) !== isUpperBound(rule.op)) return null
  if (unit && !rule.unitPattern.test(unit)) return null
  const n = Number(digits)
  return n >= rule.min && n <= rule.max ? n : null
}

/** Typed input ("10", "10 days", "≤ 10 days") in the rule's standard form, or null. */
export function normalizeThreshold(label: string, raw: string): string | null {
  const rule = getRule(label)
  const n = rule ? parseThreshold(rule, raw) : null
  return rule && n !== null ? formatThreshold(rule, n) : null
}

/** What to tell the user when normalizeThreshold rejects their input. */
export function thresholdHint(label: string): string {
  const r = getRule(label)!
  return r.unit === '%'
    ? `Enter a whole percentage from ${r.min} to ${r.max}.`
    : `Enter a whole number of${r.unit} from ${r.min} to ${r.max}.`
}
