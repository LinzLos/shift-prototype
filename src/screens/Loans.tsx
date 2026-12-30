import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { LOAN_STAGES, poolHash } from '../data/queues'
import { RULES, formatThreshold } from '../data/rules'
import { NO_APPLIED_RULES, currentThreshold, rankLoans } from '../data/simulation'
import { transfersInto, transfersOutOf, useQueueContext } from '../queueState'
import { css, font } from '../theme'

// ─── Icons ────────────────────────────────────────────────────────────────────

function BackIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path d="M8.5 3L4.5 7L8.5 11" stroke={css.textSecondary} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
      <circle cx="5.5" cy="5.5" r="4" stroke={css.textTertiary} strokeWidth="1.2" />
      <path d="M8.5 8.5L11.5 11.5" stroke={css.textTertiary} strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

function CloseIcon({ color }: { color?: string }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
      <path d="M2 2L8 8M8 2L2 8" stroke={color ?? css.textTertiary} strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

function SortArrow({ dir }: { dir: 'asc' | 'desc' }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" style={{ transform: dir === 'desc' ? 'rotate(180deg)' : 'none' }}>
      <path d="M5 8V2M5 2L2.5 4.5M5 2L7.5 4.5" stroke={css.textSecondary} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function formatAmount(n: number) {
  return `$${(n / 1000).toFixed(0)}k`
}

// ─── Filter primitives ────────────────────────────────────────────────────────

const DAY_BUCKETS = [5, 14, 30]

// Rows drawn at once; filters and search still cover the whole queue.
const MAX_ROWS = 100

const GRID_COLUMNS = '0.5fr 0.9fr 1.3fr 1fr 0.8fr 1.2fr 1.3fr'

type SortKey = 'rank' | 'days' | 'amount'

function urgencyColor(days: number) {
  if (days <= 5) return css.danger
  if (days <= 14) return css.warning
  return css.textSecondary
}

function Chip({ label, active, onClick, removable }: {
  label: string
  active?: boolean
  onClick: () => void
  removable?: boolean
}) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 6,
        background: active ? 'var(--brand-light)' : css.surface,
        border: `1px solid ${active ? 'var(--brand-mid)' : css.border}`,
        borderRadius: 100, padding: '5px 12px', cursor: 'pointer',
        fontFamily: font.body, fontSize: 12, fontWeight: active ? 700 : 500,
        color: active ? 'var(--brand-dark)' : css.textSecondary,
        whiteSpace: 'nowrap',
      }}
    >
      {label}
      {removable && active && <CloseIcon color="var(--brand-dark)" />}
    </button>
  )
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function Loans() {
  const location = useLocation()
  const navigate = useNavigate()
  const { selectedQueue, setSelectedQueue, appliedRules, reassignments } = useQueueContext()
  const state = (location.state as { queue?: string; days?: number; label?: string; source?: string; from?: string } | null) ?? null
  const queue = state?.queue ?? selectedQueue
  const sourceLabel = state?.source ?? null
  // Reversible nav: the back control returns to the screen that opened this
  // drill-down — a Simulation user must not be stranded on Queue Monitor.
  const cameFromSimulation = state?.from === 'simulation'
  const backLabel = cameFromSimulation ? 'Back to Simulation' : 'Back to Queue Monitor'
  const backPath = cameFromSimulation ? '/simulation' : '/queue-monitor'
  // Keep the global queue in sync so backing out to Simulation / Performance /
  // Roster shows the same queue we drilled into.
  useEffect(() => {
    if (queue !== selectedQueue) setSelectedQueue(queue)
  }, [queue, selectedQueue, setSelectedQueue])

  const [search, setSearch] = useState('')
  const [dayBucket, setDayBucket] = useState<number | null>(state?.days ?? null)
  const [stage, setStage] = useState<string | null>(null)
  const [sortKey, setSortKey] = useState<SortKey>('rank')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  // Every loan in the queue that opened this drill-down, in the same priority
  // order Simulation uses — so an applied scenario reorders this table.
  const applied = appliedRules[queue] ?? NO_APPLIED_RULES
  const ranked = useMemo(() => rankLoans(queue, applied), [queue, applied])
  // Loans follow the move ledger: when someone is moved off this queue, their
  // loans pass to the people working it now (arrivals included).
  const LOANS = useMemo(() => {
    const gone = new Set(transfersOutOf(queue, reassignments))
    if (gone.size === 0) return ranked
    const names = [...new Set(ranked.map((l) => l.specialist))]
    const here = [...names.filter((n) => !gone.has(n)), ...transfersInto(queue, reassignments)]
    // The new owner is chosen from the loan's own id, not its place in the
    // list, so a loan keeps the same owner when the ranking changes.
    return ranked.map((l) => gone.has(l.specialist)
      ? { ...l, specialist: here.length > 0 ? here[poolHash(l.id) % here.length] : 'Unassigned' }
      : l)
  }, [ranked, queue, reassignments])
  const changedRules = RULES.filter((r) => currentThreshold(r, applied) !== r.live)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const rows = LOANS.filter((l) => {
      if (dayBucket != null && l.daysToClose > dayBucket) return false
      if (stage && l.stage !== stage) return false
      if (q && !l.borrower.toLowerCase().includes(q) && !l.id.toLowerCase().includes(q)) return false
      return true
    })
    const dir = sortDir === 'asc' ? 1 : -1
    return rows.sort((a, b) =>
      (sortKey === 'rank' ? a.rank - b.rank : sortKey === 'days' ? a.daysToClose - b.daysToClose : a.amount - b.amount) * dir
    )
  }, [LOANS, search, dayBucket, stage, sortKey, sortDir])

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir(key === 'amount' ? 'desc' : 'asc')
    }
  }

  const hasActiveFilters = dayBucket != null || stage != null || search.trim() !== ''

  const columns: { key: string; label: string; sortable?: SortKey; align?: 'right' }[] = [
    { key: 'rank', label: 'Rank', sortable: 'rank' },
    { key: 'id', label: 'Loan ID' },
    { key: 'borrower', label: 'Borrower' },
    { key: 'days', label: 'Days to close', sortable: 'days' },
    { key: 'amount', label: 'Amount', sortable: 'amount', align: 'right' },
    { key: 'stage', label: 'Stage' },
    { key: 'specialist', label: 'Specialist' },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Back + heading */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button
          onClick={() => navigate(backPath, { state: { queue } })}
          style={{
            display: 'flex', alignItems: 'center', gap: 5, alignSelf: 'flex-start',
            background: 'none', border: 'none', cursor: 'pointer', padding: 0,
            fontFamily: font.body, fontSize: 12, fontWeight: 600, color: css.textSecondary,
          }}
        >
          <BackIcon />
          {backLabel}
        </button>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontFamily: font.heading, fontWeight: 700, fontSize: 20, letterSpacing: '-0.08px', color: css.textPrimary }}>
            Loans
          </span>
          <span style={{ fontFamily: font.heading, fontWeight: 600, fontSize: 16, letterSpacing: '-0.048px', color: css.textTertiary }}>
            {queue}
          </span>
        </div>
        {sourceLabel && (
          <span style={{ fontFamily: font.body, fontSize: 11, fontWeight: 500, color: css.textTertiary }}>
            Opened from {sourceLabel}
          </span>
        )}
      </div>

      {/* Sticky filter bar */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 20,
        background: css.surfacePage,
        paddingTop: 4, paddingBottom: 12,
        display: 'flex', flexDirection: 'column', gap: 12,
      }}>
        {/* Search */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          background: css.surface, border: `1px solid ${css.border}`,
          borderRadius: 8, padding: '0 12px', height: 38, maxWidth: 360,
        }}>
          <SearchIcon />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by loan ID or borrower..."
            style={{
              border: 'none', background: 'transparent', outline: 'none', width: '100%',
              fontFamily: font.body, fontSize: 13, color: css.textPrimary,
            }}
          />
          {search && (
            <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}>
              <CloseIcon />
            </button>
          )}
        </div>

        {/* Quick filters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontFamily: font.body, fontSize: 10, fontWeight: 700, letterSpacing: '0.5px', textTransform: 'uppercase', color: css.textTertiary, marginRight: 2 }}>
            Closing in
          </span>
          {DAY_BUCKETS.map((b) => (
            <Chip
              key={b}
              label={`≤${b} days`}
              active={dayBucket === b}
              removable
              onClick={() => setDayBucket((cur) => (cur === b ? null : b))}
            />
          ))}
          <div style={{ width: 1, height: 18, background: css.border, margin: '0 4px' }} />
          <span style={{ fontFamily: font.body, fontSize: 10, fontWeight: 700, letterSpacing: '0.5px', textTransform: 'uppercase', color: css.textTertiary, marginRight: 2 }}>
            Stage
          </span>
          {LOAN_STAGES.map((s) => (
            <Chip
              key={s}
              label={s}
              active={stage === s}
              removable
              onClick={() => setStage((cur) => (cur === s ? null : s))}
            />
          ))}
        </div>

        {/* Count + clear */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontFamily: font.body, fontSize: 12, color: css.textSecondary }}>
            Showing <strong style={{ color: css.textPrimary }}>{Math.min(filtered.length, MAX_ROWS).toLocaleString('en-US')}</strong> of {filtered.length.toLocaleString('en-US')} loans in {queue}
            {changedRules.length > 0 && ` · Ranked with ${changedRules.map((r) => `${r.noun} ${formatThreshold(r, currentThreshold(r, applied))}`).join(', ')}`}
          </span>
          {hasActiveFilters && (
            <button
              onClick={() => { setSearch(''); setDayBucket(null); setStage(null) }}
              style={{
                display: 'flex', alignItems: 'center', gap: 5,
                background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                fontFamily: font.body, fontSize: 11, fontWeight: 600, color: css.textTertiary,
              }}
            >
              <CloseIcon /> Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div style={{
        background: css.surface, border: `1px solid ${css.border}`,
        borderRadius: 12, overflow: 'hidden',
      }}>
        {/* On a phone the columns keep a readable width and the table swipes sideways inside the card. */}
        <div className="phone-scroll">
        <div className="table-wide">
        {/* Header row */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: GRID_COLUMNS,
          gap: 12, padding: '10px 16px',
          borderBottom: `1px solid ${css.border}`, background: css.surfacePage,
        }}>
          {columns.map((c) => (
            <button
              key={c.key}
              onClick={() => c.sortable && toggleSort(c.sortable)}
              disabled={!c.sortable}
              style={{
                display: 'flex', alignItems: 'center', gap: 4,
                justifyContent: c.align === 'right' ? 'flex-end' : 'flex-start',
                background: 'none', border: 'none', padding: 0,
                cursor: c.sortable ? 'pointer' : 'default',
                fontFamily: font.body, fontSize: 10, fontWeight: 700,
                letterSpacing: '0.5px', textTransform: 'uppercase',
                color: c.sortable && sortKey === c.sortable ? css.textPrimary : css.textTertiary,
              }}
            >
              {c.label}
              {c.sortable && sortKey === c.sortable && <SortArrow dir={sortDir} />}
            </button>
          ))}
        </div>

        {/* Body */}
        {filtered.length > 0 ? (
          <div className="scroll-hidden" style={{ maxHeight: 540, overflowY: 'auto' }}>
            {filtered.slice(0, MAX_ROWS).map((l, idx) => (
              <div
                key={l.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: GRID_COLUMNS,
                  gap: 12, padding: '12px 16px', alignItems: 'center',
                  borderBottom: idx < Math.min(filtered.length, MAX_ROWS) - 1 ? `1px solid ${css.border}` : 'none',
                }}
              >
                <span style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: css.textPrimary }}>{l.rank}</span>
                <span style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: css.textSecondary }}>{l.id}</span>
                <span style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: css.textPrimary }}>{l.borrower}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 6, height: 6, borderRadius: 100, background: urgencyColor(l.daysToClose), flexShrink: 0 }} />
                  <span style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: urgencyColor(l.daysToClose) }}>
                    {l.daysToClose}d
                  </span>
                </span>
                <span style={{ fontFamily: font.body, fontSize: 13, color: css.textPrimary, textAlign: 'right' }}>{formatAmount(l.amount)}</span>
                <span style={{ fontFamily: font.body, fontSize: 12, color: css.textSecondary }}>{l.stage}</span>
                <span style={{ fontFamily: font.body, fontSize: 12, color: css.textSecondary }}>{l.specialist}</span>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ padding: '40px 16px', textAlign: 'center' }}>
            <span style={{ fontFamily: font.body, fontSize: 13, color: css.textTertiary }}>
              No loans match the current filters.
            </span>
          </div>
        )}
        </div>
        </div>
      </div>
    </div>
  )
}
