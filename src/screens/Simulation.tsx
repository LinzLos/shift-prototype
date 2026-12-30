import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import QueueSelector from '../components/QueueSelector'
import Toast from '../components/Toast'
import { useToast } from '../components/useToast'
import { EMPTY_SCENARIO, useQueueContext } from '../queueState'
import { getMetrics, queues } from '../data/queues'
import { RULES, formatThreshold, getRule, normalizeThreshold, thresholdHint, type Rule } from '../data/rules'
import { NO_APPLIED_RULES, currentThreshold, insightFor, runSimulation, type ConditionData, type SimCondition, type SimResult } from '../data/simulation'
import { css, font } from '../theme'

// All Simulation copy derives from the selected queue's record so its numbers
// match the Overview card and Queue Monitor. `queue` / `metrics` are read from
// context inside the Simulation component and threaded down to sub-components.

// ─── Types ────────────────────────────────────────────────────────────────────
// ConditionData lives in data/simulation.ts so QueueContext can persist
// scenarios per queue (reversible-nav: a drill-down must not lose the work).

type Phase = 'build' | 'running' | 'results'

// ─── Icons ────────────────────────────────────────────────────────────────────

function ArrowRightIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      <path d="M4 10H16M16 10L11 5M16 10L11 15" stroke={css.textTertiary} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M4 4L12 12M12 4L4 12" stroke={css.textTertiary} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function ShieldIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
      <path d="M6 1L10 2.8V5.5C10 7.8 6 11 6 11C6 11 2 7.8 2 5.5V2.8L6 1Z" stroke={css.danger} strokeWidth="1.1" strokeLinejoin="round" />
    </svg>
  )
}

function PlusIcon({ color }: { color?: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path d="M7 2V12M2 7H12" stroke={color ?? css.textTertiary} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

function ArrowUpIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
      <path d="M5 8V2M2 5L5 2L8 5" stroke={css.textSecondary} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function DotIcon({ color }: { color: string }) {
  return (
    <svg width="8" height="8" viewBox="0 0 8 8">
      <circle cx="4" cy="4" r="3" fill={color} />
    </svg>
  )
}

function BackArrowIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
      <path d="M8 6H4M4 6L6.5 3.5M4 6L6.5 8.5" stroke={css.textTertiary} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function EditIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
      <path d="M8.5 1.5L10.5 3.5L4 10H2V8L8.5 1.5Z" stroke={css.brand} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// ─── Header Bar ──────────────────────────────────────────────────────────────

function HeaderBar() {
  return (
    <div className="screen-header" style={{
      background: css.surfacePage,
      border: `1px solid ${css.border}`,
      borderRadius: 10,
      padding: '16px 20px',
      display: 'flex',
      alignItems: 'center',
      gap: 4,
    }}>
      <h1 style={{ fontFamily: font.heading, fontWeight: 700, fontSize: 20, letterSpacing: '-0.08px', color: css.textPrimary, margin: 0 }}>
        Simulation
      </h1>
      {/* Queue scope selector — switching here reruns the simulation against the new queue */}
      <QueueSelector />
    </div>
  )
}

// ─── Condition Card ───────────────────────────────────────────────────────────

function TypePill({ label }: { label: string }) {
  return (
    <span style={{
      fontFamily: font.body, fontSize: 9, fontWeight: 700, letterSpacing: '0.45px',
      color: css.warning, background: 'var(--warning-light)', border: '0.8px solid var(--warning-mid)',
      borderRadius: 6, padding: '4px 12px', whiteSpace: 'nowrap',
    }}>
      {label}
    </span>
  )
}

function AttributePill({ label }: { label: string }) {
  return (
    <span style={{
      fontFamily: font.body, fontSize: 9, fontWeight: 700, letterSpacing: '0.45px',
      color: css.textTertiary, background: css.surfacePage, border: '0.8px solid var(--border-light)',
      borderRadius: 6, padding: '4px 12px', whiteSpace: 'nowrap',
    }}>
      {label}
    </span>
  )
}

function InsightBanner({ text }: { text: string }) {
  return (
    <div style={{
      background: 'var(--info-light)', border: '1px solid var(--info-mid)', borderRadius: 10,
      padding: '8px 12px', fontFamily: font.body, fontSize: 13, color: css.info, lineHeight: 1.4,
    }}>
      {text}
    </div>
  )
}

function ThresholdError({ label }: { label: string }) {
  return (
    <div role="alert" style={{
      background: 'var(--danger-light)', border: '1px solid var(--danger-mid)', borderRadius: 10,
      padding: '8px 12px', fontFamily: font.body, fontSize: 13, color: css.danger, lineHeight: 1.4,
    }}>
      {thresholdHint(label)}
    </div>
  )
}

function ConditionCard({
  condition, index, queue, base, onRemove, onUpdateProposed, onInvalidChange,
}: {
  condition: ConditionData
  index: number
  queue: string
  base: SimCondition[][]
  onRemove: () => void
  onUpdateProposed: (val: string) => void
  onInvalidChange: (id: string, invalid: boolean) => void
}) {
  const [editing, setEditing] = useState(false)
  const [editVal, setEditVal] = useState(condition.proposed)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { if (editing) inputRef.current?.focus() }, [editing])

  const normalized = normalizeThreshold(condition.label, editVal)
  const rule = getRule(condition.label)!

  // A card that goes away (removed, or its queue switched out) takes its flag with it.
  useEffect(() => () => onInvalidChange(condition.id, false), [onInvalidChange, condition.id])

  function startEditing() {
    setEditVal(condition.proposed)
    setEditing(true)
    onInvalidChange(condition.id, false)
  }

  // An invalid value stays in the field with its error, so Run can't use the old one unseen.
  function save() {
    if (!normalized) return
    setEditing(false)
    onUpdateProposed(normalized)
  }

  function cancel() {
    setEditing(false)
    onInvalidChange(condition.id, false)
  }

  return (
    <div
      className="fade-up"
      style={{
        background: css.surface, border: `1px solid ${css.border}`,
        borderRadius: 16, overflow: 'hidden',
        animationDelay: `${index * 60}ms`,
      }}
    >
      <div style={{
        background: css.surfacePage, padding: '10px 18px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <TypePill label={condition.type} />
          <span style={{ fontFamily: font.body, fontWeight: 700, fontSize: 16, color: css.textSecondary }}>
            Condition {index + 1}
          </span>
        </div>
        <button onClick={onRemove} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}>
          <CloseIcon />
        </button>
      </div>

      <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 12 }}>
          <AttributePill label={condition.attribute} />
          <AttributePill label={condition.comparator} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Current */}
          <div style={{
            background: css.surface, border: `1px solid ${css.border}`,
            borderRadius: 16, padding: 12, minWidth: 120,
          }}>
            <div style={{ fontFamily: font.body, fontSize: 10, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: css.textTertiary, marginBottom: 6, paddingLeft: 6 }}>
              Current
            </div>
            <div style={{ fontFamily: font.heading, fontSize: 20, fontWeight: 700, color: css.textPrimary, letterSpacing: '-0.08px', lineHeight: 1, paddingLeft: 6 }}>
              {formatThreshold(rule, currentThreshold(rule, base))}
            </div>
          </div>

          <ArrowRightIcon />

          {/* Proposed — click or Enter/Space to edit (keyboard-reachable) */}
          <div
            onClick={() => !editing && startEditing()}
            role="button"
            tabIndex={editing ? -1 : 0}
            aria-label={`Edit proposed ${condition.label} threshold, currently ${condition.proposed}`}
            onKeyDown={(e) => {
              if (!editing && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault()
                startEditing()
              }
            }}
            style={{
              background: 'var(--brand-light)', border: `1px solid ${editing ? 'var(--brand)' : 'var(--brand-mid)'}`,
              borderRadius: 16, padding: 12, minWidth: 120, cursor: editing ? 'default' : 'pointer',
              transition: 'border-color 0.15s ease',
              position: 'relative',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 6, marginBottom: 6 }}>
              <span style={{ fontFamily: font.body, fontSize: 10, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: css.brand }}>
                Proposed
              </span>
              {!editing && <EditIcon />}
            </div>
            {editing ? (
              <input
                ref={inputRef}
                value={editVal}
                onChange={e => {
                  setEditVal(e.target.value)
                  onInvalidChange(condition.id, !normalizeThreshold(condition.label, e.target.value))
                }}
                onBlur={save}
                onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel() }}
                aria-label={`Proposed ${condition.label} threshold`}
                aria-invalid={!normalized}
                style={{
                  fontFamily: font.heading, fontSize: 20, fontWeight: 700, color: css.brand,
                  background: 'transparent', border: 'none', outline: 'none',
                  width: '100%', letterSpacing: '-0.08px', lineHeight: 1, paddingLeft: 6,
                }}
              />
            ) : (
              <div style={{ fontFamily: font.heading, fontSize: 20, fontWeight: 700, color: css.brand, letterSpacing: '-0.08px', lineHeight: 1, paddingLeft: 6 }}>
                {condition.proposed}
              </div>
            )}
          </div>
        </div>

        {editing && !normalized
          ? <ThresholdError label={condition.label} />
          : <InsightBanner text={insightFor(queue, condition.label, condition.proposed, base)} />}
      </div>
    </div>
  )
}

// ─── Add Condition Form ───────────────────────────────────────────────────────

function AddConditionForm({
  usedLabels, queue, base, onAdd, onCancel,
}: {
  usedLabels: string[]
  queue: string
  base: SimCondition[][]
  onAdd: (c: ConditionData) => void
  onCancel: () => void
}) {
  const available = RULES.filter(t => !usedLabels.includes(t.label))
  const [selected, setSelected] = useState<Rule | null>(null)
  const [proposed, setProposed] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const normalized = selected ? normalizeThreshold(selected.label, proposed) : null

  function selectTemplate(t: Rule) {
    setSelected(t)
    setProposed(formatThreshold(t, t.suggested))
    setTimeout(() => inputRef.current?.focus(), 50)
  }

  function handleAdd() {
    if (!selected || !normalized) return
    onAdd({
      id: `${selected.label}-${Date.now()}`,
      label: selected.label,
      type: selected.type,
      attribute: selected.attribute,
      comparator: selected.comparator,
      proposed: normalized,
    })
  }

  return (
    <div className="fade-up" style={{
      background: css.surface,
      border: `1.5px dashed ${css.brand}`,
      borderRadius: 16, padding: '16px 18px',
      display: 'flex', flexDirection: 'column', gap: 16,
    }}>
      {/* Step 1: Pick attribute */}
      <div>
        <span style={{ fontFamily: font.body, fontSize: 10, fontWeight: 600, color: css.textTertiary, letterSpacing: '0.7px', textTransform: 'uppercase' }}>
          Select attribute
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {available.map(t => {
            const active = selected?.label === t.label
            return (
              <button
                key={t.label}
                onClick={() => selectTemplate(t)}
                style={{
                  fontFamily: font.body, fontSize: 12, fontWeight: 600,
                  color: active ? 'var(--brand-dark)' : css.textSecondary,
                  background: active ? 'var(--brand-light)' : css.surface,
                  border: `1px solid ${active ? 'var(--brand)' : css.border}`,
                  borderRadius: 8, padding: '6px 14px', cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {t.label}
              </button>
            )
          })}
          {available.length === 0 && (
            <span style={{ fontFamily: font.body, fontSize: 12, color: css.textTertiary }}>All available conditions added.</span>
          )}
        </div>
      </div>

      {/* Step 2: Set proposed value */}
      {selected && (
        <div className="fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Current */}
            <div style={{ background: css.surfacePage, border: `1px solid ${css.border}`, borderRadius: 12, padding: '10px 14px', minWidth: 110 }}>
              <div style={{ fontFamily: font.body, fontSize: 9, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: css.textTertiary, marginBottom: 4 }}>Current</div>
              <div style={{ fontFamily: font.heading, fontSize: 18, fontWeight: 700, color: css.textPrimary, letterSpacing: '-0.08px' }}>{formatThreshold(selected, currentThreshold(selected, base))}</div>
            </div>
            <ArrowRightIcon />
            {/* Proposed input */}
            <div style={{ background: 'var(--brand-light)', border: `1.5px solid var(--brand)`, borderRadius: 12, padding: '10px 14px', minWidth: 110 }}>
              <div style={{ fontFamily: font.body, fontSize: 9, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: css.brand, marginBottom: 4 }}>Proposed</div>
              <input
                ref={inputRef}
                value={proposed}
                onChange={e => setProposed(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAdd()}
                aria-label={`Proposed ${selected.label} threshold`}
                aria-invalid={!normalized}
                style={{
                  fontFamily: font.heading, fontSize: 18, fontWeight: 700, color: css.brand,
                  background: 'transparent', border: 'none', outline: 'none',
                  width: '100%', letterSpacing: '-0.08px',
                }}
              />
            </div>
          </div>
          {normalized
            ? <InsightBanner text={insightFor(queue, selected.label, normalized, base)} />
            : <ThresholdError label={selected.label} />}
        </div>
      )}

      {/* Actions */}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button
          onClick={onCancel}
          style={{
            height: 34, padding: '0 16px', background: 'transparent',
            border: `1px solid ${css.border}`, borderRadius: 6,
            fontFamily: font.body, fontSize: 12, fontWeight: 600,
            color: css.textTertiary, cursor: 'pointer',
          }}
        >
          Cancel
        </button>
        <button
          onClick={handleAdd}
          disabled={!normalized}
          style={{
            height: 34, padding: '0 16px',
            background: normalized ? css.brand : 'var(--border-light)',
            border: 'none', borderRadius: 6,
            fontFamily: font.body, fontSize: 12, fontWeight: 700,
            color: normalized ? 'var(--text-inverse)' : css.textTertiary,
            cursor: normalized ? 'pointer' : 'not-allowed',
            transition: 'background 0.15s ease, color 0.15s ease',
          }}
        >
          Add condition
        </button>
      </div>
    </div>
  )
}

// ─── Condition Builder Panel ──────────────────────────────────────────────────

function ConditionBuilder({
  conditions, phase, queue, base, urgentCount, hasInvalid, onAdd, onRemove, onUpdateProposed, onInvalidChange, onRun, onReset,
}: {
  conditions: ConditionData[]
  phase: Phase
  queue: string
  base: SimCondition[][]
  urgentCount: number
  hasInvalid: boolean
  onAdd: (c: ConditionData) => void
  onRemove: (id: string) => void
  onUpdateProposed: (id: string, val: string) => void
  onInvalidChange: (id: string, invalid: boolean) => void
  onRun: () => void
  onReset: () => void
}) {
  const navigate = useNavigate()
  const [addingNew, setAddingNew] = useState(false)
  const isRunning = phase === 'running'
  const canRun = conditions.length > 0 && !isRunning && !hasInvalid

  function handleAdd(c: ConditionData) {
    if (isRunning) return   // the keyboard can still reach the form during a run
    onAdd(c)
    setAddingNew(false)
  }

  return (
    <div style={{
      background: css.surfacePage, borderRadius: 10, padding: 24,
      display: 'flex', flexDirection: 'column', gap: 20,
      flex: '0 0 380px',
      opacity: isRunning ? 0.5 : 1,
      pointerEvents: isRunning ? 'none' : 'auto',
      transition: 'opacity 0.3s ease',
    }}>
      {/* Header */}
      <div>
        <div style={{ fontFamily: font.body, fontWeight: 700, fontSize: 16, color: css.textSecondary, marginBottom: 6 }}>
          Condition Builder
        </div>
        <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 500, color: css.textTertiary, lineHeight: 1.4 }}>
          Test how sub-attribute changes shift loan rankings before applying anything
        </div>
      </div>

      {/* Alert banner */}
      <div style={{
        background: 'var(--danger-light)', border: '1px solid var(--danger-mid)', borderRadius: 10,
        padding: '8px 12px', display: 'flex', gap: 8, alignItems: 'flex-start',
      }}>
        <div style={{ marginTop: 1, flexShrink: 0 }}><ShieldIcon /></div>
        <div>
          <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 700, color: css.danger, lineHeight: 1.25 }}>{queue}</div>
          <div style={{ fontFamily: font.body, fontSize: 13, color: css.danger, lineHeight: 1.4 }}>
            has{' '}
            <button
              type="button"
              onClick={() => navigate('/loans', { state: { queue, days: 5, label: '≤5 days to close', source: 'closing-risk alert', from: 'simulation' } })}
              style={{
                background: 'none', border: 'none', padding: 0, margin: 0,
                font: 'inherit', color: 'inherit', cursor: 'pointer',
                textDecoration: 'underline', textUnderlineOffset: 2, fontWeight: 700,
              }}
            >
              {urgentCount} loans
            </button>
            {' '}within 5 days of closing. Testing time-based conditions may help reprioritize before cutoff.
          </div>
        </div>
      </div>

      {/* Empty state or condition cards */}
      {conditions.length === 0 && !addingNew ? (
        <div style={{
          border: `1.5px dashed ${css.border}`, borderRadius: 12,
          padding: '32px 24px', display: 'flex', flexDirection: 'column',
          alignItems: 'center', gap: 12, textAlign: 'center',
        }}>
          <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 700, color: css.textSecondary }}>
            No conditions yet
          </div>
          <div style={{ fontFamily: font.body, fontSize: 12, color: css.textTertiary, lineHeight: 1.5, maxWidth: 220 }}>
            Add a condition to start testing how loan rankings would shift
          </div>
          <button
            onClick={() => setAddingNew(true)}
            style={{
              marginTop: 4, height: 36, padding: '0 20px',
              background: css.brand, border: 'none', borderRadius: 6,
              fontFamily: font.body, fontSize: 12, fontWeight: 700,
              color: 'var(--text-inverse)', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 8,
            }}
          >
            <PlusIcon color="var(--text-inverse)" />
            Add first condition
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {conditions.map((c, i) => (
            <ConditionCard
              key={c.id}
              condition={c}
              index={i}
              queue={queue}
              base={base}
              onRemove={() => onRemove(c.id)}
              onUpdateProposed={val => onUpdateProposed(c.id, val)}
              onInvalidChange={onInvalidChange}
            />
          ))}

          {addingNew ? (
            <AddConditionForm
              usedLabels={conditions.map(c => c.label)}
              queue={queue}
              base={base}
              onAdd={handleAdd}
              onCancel={() => setAddingNew(false)}
            />
          ) : conditions.length < RULES.length ? (
            <button
              onClick={() => setAddingNew(true)}
              style={{
                width: '100%', height: 48, background: 'transparent',
                border: `1.5px dashed ${css.border}`, borderRadius: 8,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                gap: 8, cursor: 'pointer',
                fontFamily: font.body, fontSize: 13, color: css.textTertiary,
              }}
            >
              <PlusIcon />
              Add another condition
            </button>
          ) : null}
        </div>
      )}

      {/* Run / Reset */}
      {conditions.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <button
            onClick={onRun}
            disabled={!canRun}
            style={{
              width: '100%', height: 48, border: 'none', borderRadius: 6,
              background: canRun ? css.brand : 'var(--border-light)',
              fontFamily: font.body, fontSize: 12, fontWeight: 700,
              color: canRun ? 'var(--text-inverse)' : css.textTertiary,
              cursor: canRun ? 'pointer' : 'not-allowed',
              transition: 'background 0.2s ease',
            }}
          >
            Run simulation
          </button>
          <button
            onClick={onReset}
            style={{
              width: '100%', height: 36, background: 'transparent',
              border: 'none', borderRadius: 6,
              fontFamily: font.body, fontSize: 12, fontWeight: 600,
              color: css.textTertiary, cursor: 'pointer',
            }}
          >
            Reset all conditions
          </button>
        </div>
      )}
    </div>
  )
}

// ─── Loan Table Pills ─────────────────────────────────────────────────────────

const changePillStyles = {
  positive: { bg: 'var(--accent-light)',             border: 'var(--chart-azure)',              color: css.info    },
  negative: { bg: 'var(--danger-light)', border: 'var(--danger-mid)', color: css.danger  },
}

function ClosingPill({ label }: { label: string }) {
  return (
    <span style={{
      fontFamily: font.body, fontSize: 9, fontWeight: 700, color: css.textTertiary,
      background: css.surfacePage, border: `0.8px solid ${css.border}`,
      borderRadius: 6, padding: '3px 8px', whiteSpace: 'nowrap',
    }}>{label}</span>
  )
}

function ChangePill({ value, type }: { value: string; type: SimResult['rows'][number]['changeType'] }) {
  const s = changePillStyles[type]
  return (
    <span style={{
      fontFamily: font.body, fontSize: 9, fontWeight: 700, letterSpacing: '0.45px',
      color: s.color, background: s.bg, border: `0.8px solid ${s.border}`,
      borderRadius: 6, padding: '4px 10px', whiteSpace: 'nowrap',
    }}>{value}</span>
  )
}

// ─── Simulation Results Panel ─────────────────────────────────────────────────

function SimulationResults({
  phase, progress, conditionCount, queue, activeFmt, onModify, resultsKey, saved, applied, blocked, onSave, onShare, onApply, onSeeLoans, result,
}: {
  phase: Phase
  progress: number
  conditionCount: number
  queue: string
  activeFmt: string
  onModify: () => void
  resultsKey: number
  saved: boolean
  applied: boolean
  blocked: boolean   // a threshold field holds an invalid value
  onSave: () => void
  onShare: () => void
  onApply: () => void
  onSeeLoans: () => void
  result: SimResult
}) {
  const cell: React.CSSProperties = {
    padding: '10px 12px', borderBottom: `1px solid ${css.border}`,
    fontFamily: font.body, fontSize: 12, color: css.textPrimary, verticalAlign: 'middle',
  }
  const th: React.CSSProperties = {
    padding: '8px 12px', fontFamily: font.body, fontSize: 10, fontWeight: 600,
    color: css.textTertiary, letterSpacing: '0.4px', textTransform: 'uppercase',
    borderBottom: `1px solid ${css.border}`, whiteSpace: 'nowrap', textAlign: 'left',
  }

  // Progress label
  const runLabel = progress < 40
    ? `Scanning ${activeFmt} loans in ${queue}…`
    : progress < 80
      ? `Computing rank changes across ${conditionCount} condition${conditionCount !== 1 ? 's' : ''}…`
      : 'Finalizing simulation results…'

  return (
    <div style={{
      background: css.surfacePage, borderRadius: 10, padding: 24,
      display: 'flex', flexDirection: 'column', gap: 20,
      flex: 1, minWidth: 0,
    }}>

      {/* ── Idle state ── */}
      {phase === 'build' && (
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          padding: '80px 40px', textAlign: 'center', gap: 12,
        }}>
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
            <rect x="6" y="18" width="28" height="16" rx="3" stroke={css.border} strokeWidth="1.5" />
            <path d="M13 18V14a7 7 0 0114 0v4" stroke={css.border} strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="20" cy="26" r="2.5" fill={css.border} />
          </svg>
          <div style={{ fontFamily: font.body, fontWeight: 700, fontSize: 14, color: css.textSecondary }}>
            Configure conditions to run a simulation
          </div>
          <div style={{ fontFamily: font.body, fontSize: 12, color: css.textTertiary, lineHeight: 1.6, maxWidth: 280 }}>
            Add at least one condition on the left to see how loan rankings in {queue} would shift — without touching the live queue.
          </div>
        </div>
      )}

      {/* ── Running state ── */}
      {phase === 'running' && (
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          padding: '80px 40px', gap: 24,
        }}>
          {/* Animated progress ring / bar */}
          <div style={{ width: '100%', maxWidth: 340, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontFamily: font.body, fontSize: 13, fontWeight: 700, color: css.textSecondary }}>
                Running simulation
              </span>
              <span style={{ fontFamily: font.body, fontSize: 12, color: css.textTertiary }}>
                {Math.round(progress)}%
              </span>
            </div>
            {/* Track */}
            <div style={{ height: 6, background: css.surfaceMuted, borderRadius: 99, overflow: 'hidden' }}>
              <div style={{
                height: '100%', borderRadius: 99,
                background: `linear-gradient(to right, var(--brand), var(--brand-dark))`,
                width: `${progress}%`,
                transition: 'width 0.18s ease',
              }} />
            </div>
            <span style={{ fontFamily: font.body, fontSize: 12, color: css.textTertiary, textAlign: 'center' }}>
              {runLabel}
            </span>
          </div>

          {/* Condition pills being "evaluated" */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            {Array.from({ length: conditionCount }).map((_, i) => {
              const done = progress > 30 + i * 25
              return (
                <div
                  key={i}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '5px 12px', borderRadius: 99,
                    border: `1px solid ${done ? 'var(--brand-mid)' : css.border}`,
                    background: done ? 'var(--brand-light)' : css.surface,
                    transition: 'all 0.3s ease',
                  }}
                >
                  {done ? (
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                      <circle cx="5" cy="5" r="4.5" fill="var(--success)" />
                      <path d="M3 5l1.5 1.5L7 3.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    <div style={{ width: 10, height: 10, borderRadius: '50%', border: `1.5px solid ${css.border}` }} />
                  )}
                  <span style={{ fontFamily: font.body, fontSize: 11, fontWeight: 600, color: done ? 'var(--brand-dark)' : css.textTertiary }}>
                    Condition {i + 1}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Results state ── */}
      {phase === 'results' && (
        <div key={resultsKey} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Header */}
          <div className="fade-up">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontFamily: font.body, fontWeight: 700, fontSize: 16, color: css.textSecondary }}>
                  Simulation results
                </span>
                <span style={{
                  fontFamily: font.body, fontSize: 12, fontWeight: 700, color: 'var(--brand-dark)',
                  background: 'var(--brand-light)', border: `1px solid var(--brand-mid)`, borderRadius: 100, padding: '4px 12px',
                }}>
                  Scenario preview
                </span>
              </div>
              <button
                onClick={onModify}
                style={{
                  display: 'flex', alignItems: 'center', gap: 5,
                  background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                  fontFamily: font.body, fontSize: 12, color: css.textTertiary,
                }}
              >
                <BackArrowIcon />
                Modify conditions
              </button>
            </div>
            <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 500, color: css.textTertiary }}>
              Based on {activeFmt} loans · {queue} · {applied ? 'Applied' : 'Simulated, not applied'}
            </div>
          </div>

          {/* KPI row — computed by the simulation engine from the conditions */}
          <div style={{ display: 'flex', gap: 16 }}>
            {[
              { label: 'loans affected', value: result.affected.toLocaleString('en-US'), sub: `of ${activeFmt} total, ${result.affectedPct}%`, delay: 60 },
              { label: 'rank increases', value: `+${result.up.toLocaleString('en-US')}`, sub: 'moved higher in priority',  delay: 130 },
              { label: 'rank decreases', value: `-${result.down.toLocaleString('en-US')}`, sub: 'moved lower in priority',   delay: 200 },
            ].map(({ label, value, sub, delay }) => (
              <div
                key={label}
                className="fade-up"
                style={{
                  flex: 1, background: css.surface, border: `1px solid ${css.border}`,
                  borderRadius: 16, padding: 12, animationDelay: `${delay}ms`,
                }}
              >
                <div style={{ fontFamily: font.body, fontSize: 10, fontWeight: 600, color: css.textTertiary, letterSpacing: '0.7px', textTransform: 'uppercase', marginBottom: 6 }}>
                  {label}
                </div>
                <div style={{ fontFamily: font.heading, fontSize: 20, fontWeight: 700, color: css.textPrimary, letterSpacing: '-0.08px', lineHeight: 1, marginBottom: 4 }}>
                  {value}
                </div>
                <div style={{ fontFamily: font.body, fontSize: 9, color: css.textTertiary }}>{sub}</div>
              </div>
            ))}
          </div>

          {/* Table */}
          <div
            className="fade-up"
            style={{ background: css.surface, border: `1px solid ${css.border}`, borderRadius: 12, overflow: 'hidden', animationDelay: '260ms' }}
          >
            <div style={{
              padding: '10px 16px', display: 'flex', alignItems: 'center',
              justifyContent: 'space-between', borderBottom: `1px solid ${css.border}`,
            }}>
              <span style={{ fontFamily: font.body, fontWeight: 700, fontSize: 13, color: css.textPrimary }}>
                {result.rows.length === 10 ? 'Top 10 Rank Changes' : 'Rank Changes'}
              </span>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {[
                  { label: 'Promoted',  color: 'var(--chart-azure)'       },
                  { label: 'Demoted',   color: css.danger       },
                ].map(({ label, color }) => (
                  <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <DotIcon color={color} />
                    <span style={{ fontFamily: font.body, fontSize: 12, color: css.textSecondary }}>{label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* On a phone the table keeps its columns and swipes sideways inside the card. */}
            <div className="phone-scroll">
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: css.surfacePage }}>
                  <th style={th}><div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>New Rank <ArrowUpIcon /></div></th>
                  <th style={th}>Loan</th>
                  <th style={th}>Closing</th>
                  <th style={th}>Time in Q</th>
                  <th style={th}>LTV</th>
                  <th style={th}>Change</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 && (
                  <tr><td colSpan={6} style={{ ...cell, color: css.textSecondary }}>No loans change rank.</td></tr>
                )}
                {result.rows.map((row, i) => (
                  <tr
                    key={row.rank}
                    className="fade-up"
                    style={{ animationDelay: `${300 + i * 40}ms` }}
                  >
                    <td style={{ ...cell, color: css.textSecondary, fontWeight: 600 }}>{row.rank}</td>
                    <td style={{ ...cell, fontWeight: 600 }}>{row.loan}</td>
                    <td style={cell}><ClosingPill label={row.closing} /></td>
                    <td style={cell}>{row.timeInQ}</td>
                    <td style={cell}>{row.ltv}</td>
                    <td style={cell}><ChangePill value={row.change} type={row.changeType} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>

          {/* Footer CTA */}
          {applied ? (
            <div
              className="fade-up"
              style={{
                background: 'var(--success-light)', border: '1px solid var(--brand-mid)',
                borderRadius: 10, padding: '12px 16px',
                display: 'flex', alignItems: 'center', gap: 10,
              }}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
                <circle cx="8" cy="8" r="6.5" fill="var(--success)" />
                <path d="M5 8L7 10L11 6" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <div>
                <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 700, color: 'var(--brand-dark)', marginBottom: 2 }}>
                  Conditions applied to {queue}
                </div>
                <div style={{ fontFamily: font.body, fontSize: 12, color: 'var(--brand-dark)' }}>
                  Loans now follow this order, and the queue is marked as actioned on Overview.{' '}
                  <button
                    type="button"
                    onClick={onSeeLoans}
                    style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 700, color: 'inherit', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 2 }}
                  >
                    See loan order
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              className="fade-up"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', animationDelay: '700ms' }}
            >
              <div>
                <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 700, color: css.textPrimary, marginBottom: 2 }}>
                  Happy with these results?
                </div>
                <div style={{ fontFamily: font.body, fontSize: 12, color: css.textTertiary }}>
                  Save as a scenario to apply or share with your team.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={onSave}
                  disabled={saved || blocked}
                  style={{
                    opacity: blocked ? 0.5 : 1,
                    height: 34, padding: '0 16px', background: saved ? 'var(--brand-light)' : css.surface,
                    border: `1px solid ${saved ? 'var(--brand-mid)' : css.border}`, borderRadius: 6,
                    fontFamily: font.body, fontSize: 12, fontWeight: 600,
                    color: saved ? 'var(--brand-dark)' : css.textSecondary, cursor: blocked ? 'not-allowed' : saved ? 'default' : 'pointer',
                  }}
                >
                  {saved ? 'Saved ✓' : 'Save'}
                </button>
                <button
                  onClick={onShare}
                  disabled={blocked}
                  style={{
                    opacity: blocked ? 0.5 : 1,
                    height: 34, padding: '0 16px', background: css.surface,
                    border: `1px solid ${css.border}`, borderRadius: 6,
                    fontFamily: font.body, fontSize: 12, fontWeight: 600,
                    color: css.textSecondary, cursor: blocked ? 'not-allowed' : 'pointer',
                  }}
                >
                  Share
                </button>
                <button
                  onClick={onApply}
                  disabled={blocked}
                  style={{
                    height: 34, padding: '0 16px', background: blocked ? 'var(--border-light)' : css.brand, border: 'none',
                    borderRadius: 6, fontFamily: font.body, fontSize: 12, fontWeight: 700,
                    color: blocked ? css.textTertiary : 'var(--text-inverse)', cursor: blocked ? 'not-allowed' : 'pointer',
                  }}
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function Simulation() {
  const { selectedQueue, setSelectedQueue, markActioned, simScenarios, setSimScenario, appliedRules, applyRules } = useQueueContext()
  const location = useLocation()
  const navigate = useNavigate()
  const queue = selectedQueue
  const metrics = useMemo(() => getMetrics(queue), [queue])
  const activeFmt = useMemo(() => metrics.active.toLocaleString('en-US'), [metrics])

  // The scenario (conditions, phase, saved/applied) lives in context, keyed by
  // queue — drilling into Loans and coming back restores exactly where you
  // were, and each queue keeps its own work-in-progress. Only the transient
  // run animation stays local.
  const scenario = simScenarios[queue] ?? EMPTY_SCENARIO
  const { conditions, saved, applied } = scenario
  // A run belongs to the queue it was started on. Switching queue mid-run shows
  // that other queue as it is; coming back starts the run over from zero. Only
  // one run exists at a time, so starting a run on another queue replaces it.
  const [runningQueue, setRunningQueue] = useState<string | null>(null)
  const running = runningQueue === queue
  const [progress, setProgress] = useState(0)
  const [resultsKey, setResultsKey] = useState(0)
  const { toast, showToast, dismissToast } = useToast()
  const phase: Phase = running ? 'running' : scenario.phase

  function patchScenario(patch: Partial<typeof scenario>) {
    setSimScenario(queue, { ...scenario, ...patch })
  }

  // Hydrate a shared scenario from the URL (?scenario=...) — the Share button
  // encodes the conditions, so the link actually reproduces the setup.
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const param = params.get('scenario')
    if (!param) return
    // The link names its queue. Older links, or a queue that no longer exists, open on the current one.
    const linked = params.get('queue')
    const target = linked && queues.some((q) => q.title === linked) ? linked : queue
    try {
      const parsed = JSON.parse(param) as { label: string; proposed: string }[]
      const hydrated: ConditionData[] = parsed
        .map((c, i) => {
          const t = RULES.find((tpl) => tpl.label === c.label)
          const proposed = t && typeof c.proposed === 'string' ? normalizeThreshold(t.label, c.proposed) : null
          if (!t || !proposed) return null
          return {
            id: `${t.label}-shared-${i}`,
            label: t.label, type: t.type, attribute: t.attribute,
            comparator: t.comparator,
            proposed,
          }
        })
        .filter((c): c is ConditionData => c !== null)
      if (hydrated.length > 0) {
        if (target !== queue) setSelectedQueue(target)
        setSimScenario(target, { conditions: hydrated, phase: 'build', saved: false, applied: false })
      }
    } catch { /* malformed scenario param — ignore */ }
    navigate('/simulation', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // What the scenario is compared against: everything applied to this queue so
  // far, minus this scenario once it has been applied itself — so its results
  // stay on screen after Apply.
  const appliedSteps = appliedRules[queue] ?? NO_APPLIED_RULES
  const base = useMemo(() => (applied ? appliedSteps.slice(0, -1) : appliedSteps), [applied, appliedSteps])

  const result = useMemo(() => runSimulation(queue, conditions, base), [queue, conditions, base])

  // Conditions whose threshold field holds a value that isn't usable yet. Run,
  // Save, Share and Apply wait until it is fixed or cancelled.
  const [invalidIds, setInvalidIds] = useState<string[]>([])
  const hasInvalid = conditions.some((c) => invalidIds.includes(c.id))
  const setConditionInvalid = useCallback((id: string, invalid: boolean) => {
    setInvalidIds((ids) => (ids.includes(id) === invalid ? ids : invalid ? [...ids, id] : ids.filter((x) => x !== id)))
  }, [])

  function handleSave() {
    patchScenario({ saved: true })
    showToast('Scenario saved to your drafts')
  }

  function handleShare() {
    // Encode the scenario into the link so the recipient opens the same setup.
    const payload = JSON.stringify(conditions.map((c) => ({ label: c.label, proposed: c.proposed })))
    const url = `${window.location.origin}/simulation?queue=${encodeURIComponent(queue)}&scenario=${encodeURIComponent(payload)}`
    try { navigator.clipboard?.writeText(url) } catch { /* clipboard unavailable */ }
    showToast('Scenario link copied to clipboard')
  }

  function handleApplyConditions() {
    applyRules(queue, conditions.map(({ label, proposed }) => ({ label, proposed })))
    patchScenario({ applied: true })
    markActioned(queue)
    showToast(`Conditions applied to ${queue}`)
  }

  // Progress animation when running
  useEffect(() => {
    if (!running) return
    const milestones = [14, 27, 39, 52, 63, 74, 83, 91, 97, 100]
    const gaps       = [200, 180, 210, 160, 190, 230, 170, 200, 260, 420]
    const ts: ReturnType<typeof setTimeout>[] = []
    // Start the bar from zero each time, including when coming back to a run.
    ts.push(setTimeout(() => setProgress(0), 0))
    let cumulative = 0
    milestones.forEach((pct, i) => {
      cumulative += gaps[i]
      const t = setTimeout(() => setProgress(pct), cumulative)
      ts.push(t)
    })
    // The result was recorded when the run started (see handleRun); all that is
    // left when the bar finishes is to stop showing it.
    const done = setTimeout(() => {
      setRunningQueue(null)
      setResultsKey(k => k + 1)
    }, cumulative + 500)
    ts.push(done)
    return () => ts.forEach(clearTimeout)
  }, [running])

  function handleRun() {
    // Record the result now. The bar is only the wait for it, so leaving the
    // screen mid-run and coming back shows the result instead of losing the run.
    // `applied` is left alone: editing a condition clears it, so a re-run of an
    // applied scenario is still the applied one.
    patchScenario({ phase: 'results', saved: false })
    setProgress(0)
    setRunningQueue(queue)
  }

  function handleModify() {
    patchScenario({ phase: 'build' })
  }

  // While a run is in flight the conditions are fixed, so the result matches what was run.
  function handleReset() {
    if (running) return
    setSimScenario(queue, EMPTY_SCENARIO)
  }

  function addCondition(c: ConditionData) {
    if (running) return
    patchScenario({ conditions: [...conditions, c], phase: 'build', saved: false, applied: false })
  }

  function removeCondition(id: string) {
    if (running) return
    patchScenario({ conditions: conditions.filter(c => c.id !== id), phase: 'build', saved: false, applied: false })
  }

  function updateProposed(id: string, val: string) {
    if (running) return
    if (conditions.some(c => c.id === id && c.proposed === val)) return
    patchScenario({ conditions: conditions.map(c => c.id === id ? { ...c, proposed: val } : c), phase: 'build', saved: false, applied: false })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <HeaderBar />
      <div className="phone-stack" style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
        {/* Keyed by queue, so a half-filled add-condition form does not follow you to another queue. */}
        <ConditionBuilder
          key={queue}
          conditions={conditions}
          phase={phase}
          queue={queue}
          base={base}
          urgentCount={metrics.urgent}
          hasInvalid={hasInvalid}
          onAdd={addCondition}
          onRemove={removeCondition}
          onUpdateProposed={updateProposed}
          onInvalidChange={setConditionInvalid}
          onRun={handleRun}
          onReset={handleReset}
        />
        <SimulationResults
          phase={phase}
          progress={progress}
          conditionCount={conditions.length}
          queue={queue}
          activeFmt={activeFmt}
          onModify={handleModify}
          resultsKey={resultsKey}
          saved={saved}
          applied={applied}
          blocked={hasInvalid}
          onSave={handleSave}
          onShare={handleShare}
          onApply={handleApplyConditions}
          onSeeLoans={() => navigate('/loans', { state: { queue, source: 'applied simulation', from: 'simulation' } })}
          result={result}
        />
      </div>
      {toast && <Toast message={toast} onDismiss={dismissToast} />}
    </div>
  )
}
