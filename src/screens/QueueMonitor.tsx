import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import RosterModal from '../components/RosterModal'
import LedgerChart from '../components/LedgerChart'
import QueueSelector from '../components/QueueSelector'
import Toast from '../components/Toast'
import { useToast } from '../components/useToast'
import { transfersInto, transfersOutOf, useQueueContext } from '../queueState'
import { RULES, formatThreshold } from '../data/rules'
import { NO_APPLIED_RULES, currentThreshold } from '../data/simulation'
import {
  getPeriodData, getRiskLine, getWorkloads,
  PERIOD_KEYS, type PeriodAlert, type PeriodChart, type PeriodData, type PeriodKey,
} from '../data/queues'
import { css, font } from '../theme'

// ─── Icons ───────────────────────────────────────────────────────────────────

function CaretDownIcon({ color }: { color?: string }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
      <path d="M3 4.5L6 7.5L9 4.5" stroke={color ?? css.textTertiary} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// Trend glyphs follow the metric's actual direction — an up-arrow beside a
// falling number contradicts the reader's mental model.
function TrendIcon({ color, trend }: { color: string; trend: 'up' | 'down' }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" style={{ transform: trend === 'down' ? 'scaleY(-1)' : undefined }}>
      <path d="M1 8L4 4.5L6.5 6.5L9 2" stroke={color} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}


function ShieldIcon({ color }: { color: string }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
      <path d="M5 1L8.5 2.5V5C8.5 7 5 9 5 9C5 9 1.5 7 1.5 5V2.5L5 1Z" stroke={color} strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  )
}

function AlertCriticalIcon({ color }: { color: string }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
      <circle cx="5" cy="5" r="4.5" stroke={color} strokeWidth="1.2" />
      <path d="M5 3V5.5" stroke={color} strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="5" cy="7" r="0.6" fill={color} />
    </svg>
  )
}

// ─── Header Bar ──────────────────────────────────────────────────────────────

function HeaderBar({ queue, activeTab, onTabChange, customLabel, customRange, showDatePicker, onDatePickerApply, onDatePickerCancel }: {
  queue: string
  activeTab: string
  onTabChange: (tab: string) => void
  customLabel: string | null
  customRange: { from: string; to: string } | null
  showDatePicker: boolean
  onDatePickerApply: (from: string, to: string) => void
  onDatePickerCancel: () => void
}) {
  const risk = getRiskLine(queue)
  return (
    <div className="screen-header" style={{
      background: css.surfacePage,
      border: `1px solid ${css.border}`,
      borderRadius: 10,
      padding: '16px 20px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <h1 style={{
            fontFamily: font.heading,
            fontWeight: 700,
            fontSize: 20,
            letterSpacing: '-0.08px',
            color: css.textPrimary,
            margin: 0,
          }}>
            Queue Monitor
          </h1>
          {/* Queue scope selector — switch queues in place or from Overview */}
          <QueueSelector />
        </div>
        <span style={{
          fontFamily: font.body,
          fontSize: 11,
          fontWeight: 500,
          color: risk.type === 'danger' ? css.danger : css.info,
          paddingLeft: 2,
        }}>
          {risk.label}
        </span>
      </div>

      <div style={{ position: 'relative', display: 'flex', height: 38 }} role="tablist" aria-label="Time range">
        {PERIOD_KEYS.map((tab, i) => {
          // While the date picker is open, Custom is the tab being chosen, so it is the one lit.
          const isActive = showDatePicker ? tab === 'Custom' : tab === activeTab
          const isRTTab = tab === 'Real Time'
          const isFirst = i === 0
          const isLast = i === PERIOD_KEYS.length - 1

          const bg = isActive ? (isRTTab ? css.brand : css.surface) : css.surface
          const textColor = isActive ? (isRTTab ? css.surface : css.textSecondary) : css.textTertiary
          const borderColor = isActive && !isRTTab ? css.textSecondary : css.border

          const displayLabel = (tab === 'Custom' && customLabel) ? customLabel : tab

          return (
            <button
              key={tab}
              onClick={() => onTabChange(tab)}
              role="tab"
              aria-selected={isActive}
              style={{
                background: bg,
                borderTop: `1px solid ${borderColor}`,
                borderBottom: `1px solid ${borderColor}`,
                borderLeft: (isFirst || isActive) ? `1px solid ${borderColor}` : 'none',
                borderRight: `1px solid ${borderColor}`,
                borderRadius: isFirst ? '4px 0 0 4px' : isLast ? '0 4px 4px 0' : 0,
                marginLeft: isActive && !isFirst ? '-1px' : 0,
                position: 'relative',
                zIndex: isActive ? 1 : 0,
                padding: '0 12px',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
              }}
            >
              <span style={{
                fontFamily: font.body,
                fontSize: 12,
                fontWeight: isActive ? 600 : 400,
                color: textColor,
                letterSpacing: '-0.012px',
                whiteSpace: 'nowrap',
              }}>
                {displayLabel}
              </span>
              {isLast && <CaretDownIcon />}
            </button>
          )
        })}
        {showDatePicker && (
          <CustomDatePicker initial={customRange} onApply={onDatePickerApply} onCancel={onDatePickerCancel} />
        )}
      </div>
    </div>
  )
}

// ─── Custom Date Picker ───────────────────────────────────────────────────────

function CustomDatePicker({ initial, onApply, onCancel }: {
  initial: { from: string; to: string } | null
  onApply: (from: string, to: string) => void
  onCancel: () => void
}) {
  // Opens showing the range already in force, if there is one.
  const [from, setFrom] = useState(initial?.from ?? '')
  const [to, setTo] = useState(initial?.to ?? '')
  const boxRef = useRef<HTMLDivElement>(null)

  // Escape, or a click anywhere outside the picker, closes it like Cancel does.
  // A click on a time tab is left to the tab, which closes the picker itself.
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onCancel() }
    function onPointer(e: PointerEvent) {
      const target = e.target as Element | null
      if (!target || boxRef.current?.contains(target) || target.closest('[role="tab"]')) return
      onCancel()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [onCancel])
  const canApply = from && to && from <= to

  const inputStyle: React.CSSProperties = {
    width: '100%', border: `1px solid ${css.border}`, borderRadius: 6,
    padding: '6px 8px', fontFamily: font.body, fontSize: 12,
    color: css.textPrimary, background: css.surface, outline: 'none',
    // iOS gives date fields their own width; these keep them inside the box.
    display: 'block', minWidth: 0, maxWidth: '100%', WebkitAppearance: 'none', appearance: 'none', minHeight: 30,
  }
  const labelStyle: React.CSSProperties = {
    fontFamily: font.body, fontSize: 9, fontWeight: 600,
    color: css.textTertiary, letterSpacing: '0.5px',
    textTransform: 'uppercase', display: 'block', marginBottom: 4,
  }

  return (
    <div style={{
      position: 'absolute', top: 'calc(100% + 8px)', right: 0,
      background: css.surface, border: `1px solid ${css.border}`,
      borderRadius: 10, padding: 16, zIndex: 300,
      boxShadow: 'var(--shadow-dropdown)',
      display: 'flex', flexDirection: 'column', gap: 12,
      minWidth: 240,
    }}
      ref={boxRef}
      className="modal-enter"
      onClick={(e) => e.stopPropagation()}
    >
      <span style={{ fontFamily: font.heading, fontWeight: 700, fontSize: 13, color: css.textPrimary }}>
        Custom range
      </span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div>
          <label style={labelStyle}>From</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={inputStyle} />
        </div>
        <div>
          <label style={labelStyle}>To</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={inputStyle} />
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button
          onClick={onCancel}
          style={{
            background: 'none', border: `1px solid ${css.border}`, borderRadius: 6,
            padding: '5px 12px', cursor: 'pointer',
            fontFamily: font.body, fontSize: 11, color: css.textSecondary,
          }}
        >
          Cancel
        </button>
        <button
          onClick={() => canApply && onApply(from, to)}
          style={{
            background: canApply ? css.brand : css.surfaceMuted,
            border: 'none', borderRadius: 6,
            padding: '5px 12px', cursor: canApply ? 'pointer' : 'default',
            fontFamily: font.body, fontSize: 11, fontWeight: 700,
            color: canApply ? 'var(--text-inverse)' : css.textTertiary,
          }}
        >
          Apply
        </button>
      </div>
    </div>
  )
}

// ─── Historical Mode Banner ────────────────────────────────────────────────────

function HistoricalBanner({ tab }: { tab: string }) {
  return (
    <div style={{
      background: 'var(--info-light)',
      border: '1px solid var(--info-mid)',
      borderRadius: 8,
      padding: '9px 14px',
      display: 'flex',
      alignItems: 'center',
      gap: 8,
    }}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <circle cx="7" cy="7" r="6" stroke="var(--info)" strokeWidth="1.2" />
        <path d="M7 4V7.5L9 9" stroke="var(--info)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span style={{ fontFamily: font.body, fontSize: 12, fontWeight: 500, color: 'var(--info)' }}>
        Viewing {tab} data · Staffing actions unavailable — loan details stay viewable
      </span>
    </div>
  )
}

// ─── KPI Cards ────────────────────────────────────────────────────────────────

type BadgeVariant = 'warning' | 'danger' | 'none'
type KpiCardProps = {
  label: string
  value: string
  sub: string
  badge?: { text: string; variant: BadgeVariant }
  trend: 'up' | 'down'
}

const badgeStyles: Record<BadgeVariant, { bg: string; color: string }> = {
  warning: { bg: 'var(--warning-light)', color: css.warning },
  danger:  { bg: 'var(--danger-light)', color: css.danger },
  none:    { bg: 'transparent', color: 'transparent' },
}

function KpiCard({ label, value, sub, badge, trend }: KpiCardProps) {
  const bv = badge?.variant ?? 'none'
  const bs = badgeStyles[bv]
  return (
    <div style={{
      background: css.surface,
      border: `1px solid ${css.border}`,
      borderRadius: 16,
      padding: 12,
      flex: 1,
      minWidth: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: 10,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{
          fontFamily: font.body,
          fontSize: 10,
          fontWeight: 600,
          color: css.textTertiary,
          letterSpacing: '0.7px',
          textTransform: 'uppercase',
        }}>
          {label}
        </span>
        {badge && bv !== 'none' && (
          <span style={{
            fontFamily: font.body,
            fontSize: 9,
            fontWeight: 700,
            letterSpacing: '0.45px',
            color: bs.color,
            background: bs.bg,
            borderRadius: 100,
            padding: '4px 6px',
          }}>
            {badge.text}
          </span>
        )}
      </div>
      <div>
        <div style={{
          fontFamily: font.heading,
          fontSize: 20,
          fontWeight: 700,
          color: css.textPrimary,
          letterSpacing: '-0.08px',
          lineHeight: 1,
          marginBottom: 4,
        }}>
          {value}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <TrendIcon color={css.textTertiary} trend={trend} />
          <span style={{ fontFamily: font.body, fontSize: 9, color: css.textTertiary }}>
            {sub}
          </span>
        </div>
      </div>
    </div>
  )
}

// ─── Chart ────────────────────────────────────────────────────────────────────

function InflowOutflowChart({ data }: { data: PeriodChart }) {
  const { xLabels, outflow, inflow, target, bannerText, bannerStat, bannerTone } = data
  const danger = bannerTone === 'danger'

  return (
    <div>
      {/* Inflow first so the legend reads in the same order as the section
          heading above it ("Inflow vs. Outflow") and as net = in − out.
          Layering is unaffected — LedgerChart z-orders by variant, not by
          array position, so Outflow stays the area-primary on top. */}
      <LedgerChart
        xLabels={xLabels}
        viewW={480}
        viewH={188}
        series={[
          { label: 'Inflow',      values: inflow,  color: 'var(--chart-azure)', variant: 'dashed' },
          { label: 'Outflow',     values: outflow, color: 'var(--chart-blue)',  variant: 'area' },
          { label: 'Target pace', values: target,  color: 'var(--border-strong)', variant: 'reference' },
        ]}
      />

      <div style={{
        marginTop: 12,
        background: danger ? 'var(--danger-light)' : 'var(--info-light)',
        border: danger ? '1px solid var(--danger-mid)' : '1px solid var(--info-mid)',
        borderRadius: 8,
        padding: '8px 12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <span style={{ fontFamily: font.body, fontSize: 11, fontWeight: 500, color: danger ? css.danger : css.info }}>
          {bannerText}
        </span>
        <span style={{ fontFamily: font.body, fontSize: 11, fontWeight: 500, color: danger ? css.danger : css.info, whiteSpace: 'nowrap' }}>
          {bannerStat}
        </span>
      </div>
    </div>
  )
}

// ─── Alerts Card ─────────────────────────────────────────────────────────────

const alertVariantStyles = {
  critical: { bg: 'var(--danger-light)', border: 'var(--danger-mid)', titleColor: css.danger  },
  warning:  { bg: 'var(--warning-light)', border: 'var(--warning-mid)', titleColor: css.warning },
}

function AlertsCard({ onReassign, onRoster, onLoans, transferred, isRealTime, periodAlerts, chartData }: { onReassign: () => void; onRoster: () => void; onLoans: () => void; transferred: string[]; isRealTime: boolean; periodAlerts: PeriodAlert[]; chartData: PeriodChart }) {
  const staffActioned = transferred.length > 0

  return (
    <div style={{
      background: css.surface,
      border: `1px solid ${css.border}`,
      borderRadius: 12,
      padding: 16,
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
    }}>
      <span style={{ fontFamily: font.heading, fontWeight: 700, fontSize: 14, color: css.textPrimary }}>
        Alerts
      </span>


      {periodAlerts.map((a) => {
        const isResolved = a.cta?.action === 'reassign' && staffActioned
        const s = alertVariantStyles[a.variant]
        const ctaColor = a.variant === 'critical' ? css.danger : css.warning
        const handleCta = a.cta?.action === 'reassign' ? onReassign : a.cta?.action === 'loans' ? onLoans : onRoster
        // Loans drill-down is read-only — available in every time range; staffing actions stay real-time only.
        const showCta = !!a.cta && (isRealTime || a.cta.action === 'loans')

        if (isResolved) {
          return (
            <div
              key={a.title}
              className="fade-up"
              style={{
                background: 'var(--success-light)',
                border: '1px solid var(--brand-mid)',
                borderRadius: 10,
                padding: '8px 12px',
                display: 'flex',
                gap: 8,
                alignItems: 'flex-start',
              }}
            >
              <div style={{ marginTop: 2, flexShrink: 0 }}>
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                  <circle cx="5" cy="5" r="4.5" fill="var(--success)" />
                  <path d="M3 5L4.5 6.5L7.5 3.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{
                  fontFamily: font.body, fontSize: 13, fontWeight: 700,
                  color: 'var(--brand-dark)', lineHeight: 1.25, marginBottom: 2,
                }}>
                  {a.title}
                </div>
                <div style={{ fontFamily: font.body, fontSize: 12, color: 'var(--brand-dark)', lineHeight: 1.5 }}>
                  Specialist load rebalanced — monitoring
                </div>
                <span style={{
                  display: 'inline-block', marginTop: 6,
                  fontFamily: font.body, fontSize: 10, fontWeight: 600,
                  color: 'var(--brand)', letterSpacing: '0.3px',
                }}>
                  Actioned · just now
                </span>
              </div>
            </div>
          )
        }

        return (
          <div
            key={a.title}
            style={{
              background: s.bg,
              border: `1px solid ${s.border}`,
              borderRadius: 10,
              padding: '8px 12px',
              display: 'flex',
              gap: 8,
              alignItems: 'flex-start',
            }}
          >
            <div style={{ marginTop: 2, flexShrink: 0 }}>
              {a.variant === 'critical' ? <AlertCriticalIcon color={css.danger} /> : <ShieldIcon color={css.warning} />}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{
                fontFamily: font.body, fontSize: 13, fontWeight: 700,
                color: s.titleColor, lineHeight: 1.25, marginBottom: 2,
              }}>
                {a.title}
              </div>
              <div style={{ fontFamily: font.body, fontSize: 13, color: css.textSecondary, lineHeight: 1.5 }}>
                {a.body}
              </div>
              {a.cta && showCta && (
                <button
                  onClick={handleCta}
                  style={{
                    marginTop: 8, background: 'none',
                    border: `1px solid ${ctaColor}`, borderRadius: 6,
                    padding: '4px 10px', cursor: 'pointer',
                    fontFamily: font.body, fontSize: 11, fontWeight: 700,
                    color: ctaColor, display: 'flex', alignItems: 'center', gap: 4,
                  }}
                >
                  {a.cta.label}
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path d="M2 5H8M8 5L5.5 2.5M8 5L5.5 7.5" stroke={ctaColor} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        )
      })}

      {/* Chart — evidence for the inflow/outflow alert */}
      <div style={{ borderTop: `1px solid ${css.border}`, paddingTop: 12 }}>
        <span style={{ fontFamily: font.heading, fontWeight: 700, fontSize: 13, color: css.textPrimary }}>
          Inflow vs. Outflow
        </span>
        <div style={{ marginTop: 10 }}>
          <InflowOutflowChart data={chartData} />
        </div>
      </div>
    </div>
  )
}

// ─── Rankings Card ────────────────────────────────────────────────────────────

function ProgressBar({ fill }: { fill: number }) {
  return (
    <div style={{
      height: 4,
      background: 'var(--border)',
      borderRadius: 12,
      overflow: 'hidden',
      position: 'relative',
    }}>
      <div style={{
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        width: `${fill * 100}%`,
        background: 'linear-gradient(to right, var(--cobalt-200), var(--cobalt-400))',
        borderRadius: 12,
      }} />
    </div>
  )
}


function RankingsCard({ queue }: { queue: string }) {
  const [open, setOpen] = useState(false)
  const { appliedRules } = useQueueContext()
  const applied = appliedRules[queue] ?? NO_APPLIED_RULES

  return (
    <div style={{
      background: css.surface,
      border: `1px solid ${css.border}`,
      borderRadius: 12,
      padding: 16,
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
    }}>
      {/* Header — always visible, click to toggle */}
      <button
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'none', border: 'none', cursor: 'pointer', padding: 0, width: '100%',
        }}
      >
        <span style={{ fontFamily: font.heading, fontWeight: 700, fontSize: 14, color: css.textPrimary }}>
          What's driving rankings
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontFamily: font.body, fontSize: 11, color: css.textTertiary }}>Ranking rules</span>
          <svg
            width="12" height="12" viewBox="0 0 12 12" fill="none"
            style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.15s ease' }}
          >
            <path d="M3 4.5L6 7.5L9 4.5" stroke={css.textTertiary} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </button>

      {/* Summary banner — always visible */}
      <div style={{
        background: css.surfacePage,
        border: `1px solid ${css.border}`,
        borderRadius: 8,
        padding: '10px 12px',
      }}>
        <span style={{ fontFamily: font.body, fontSize: 12, fontWeight: 500, color: css.textSecondary, lineHeight: 1.5 }}>
          <strong style={{ color: css.textPrimary }}>{RULES.length} conditions</strong> actively pushing loans to the top of this queue
        </span>
      </div>

      {/* Ranking factors — only when expanded */}
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {RULES.map((r) => (
            <div key={r.label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontFamily: font.body, fontSize: 13, fontWeight: 700, color: css.textPrimary }}>
                {r.label}
              </span>
              <span style={{ fontFamily: font.body, fontSize: 11, color: css.textTertiary }}>
                {r.weight}% ranking influence
              </span>
              <div style={{ display: 'flex' }}>
                <span style={{
                  fontFamily: font.body, fontSize: 9, fontWeight: 700,
                  letterSpacing: '0.45px', color: 'var(--brand-dark)', background: 'var(--brand-light)',
                  border: '0.8px solid var(--brand-mid)', borderRadius: 6,
                  padding: '4px 8px', whiteSpace: 'nowrap',
                }}>
                  {r.noun} {formatThreshold(r, currentThreshold(r, applied))}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Capacity Card ────────────────────────────────────────────────────────────

function SpecialistRow({ name, loans, fill, queue, isNew = false }: { name: string; loans: string; fill: number; queue: string; isNew?: boolean }) {
  return (
    <div className={isNew ? 'fade-up' : undefined} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{
            fontFamily: font.body, fontSize: 13, fontWeight: 600,
            color: isNew ? 'var(--brand-dark)' : css.textPrimary,
          }}>
            {name}
          </span>
          {isNew && (
            <span style={{
              fontFamily: font.body, fontSize: 9, fontWeight: 700,
              color: 'var(--brand-dark)', background: 'var(--brand-light)',
              border: '0.8px solid var(--brand-mid)', borderRadius: 6,
              padding: '2px 6px', letterSpacing: '0.4px',
            }}>
              NEW
            </span>
          )}
        </div>
        <span style={{ fontFamily: font.body, fontSize: 9, color: css.textTertiary }}>
          {isNew ? 'Just assigned' : loans}
        </span>
      </div>
      <ProgressBar fill={isNew ? 0.05 : fill} />
      <span style={{ fontFamily: font.body, fontSize: 12, fontWeight: 500, color: css.textSecondary }}>
        Assigned: {queue}
      </span>
    </div>
  )
}

// The load each specialist is meant to carry. The capacity gap is measured against it.
const TARGET_LOAD = 85

function CapacityCard({ queue, onReassign, transferred, movedAway, isRealTime, capacityData, highlight, cardRef, buttonRef }: { queue: string; onReassign: () => void; transferred: string[]; movedAway: string[]; isRealTime: boolean; capacityData: PeriodData['capacity']; highlight: boolean; cardRef: React.Ref<HTMLDivElement>; buttonRef: React.Ref<HTMLButtonElement> }) {
  const [search, setSearch] = useState('')
  // One list, worked out from the move ledger: people moved away drop off, and
  // this session's arrivals are pinned on top as NEW. Arrivals belong to the
  // live view only; a historical range shows the team as it was.
  const base = getWorkloads(queue)
  const arrivals = isRealTime ? transferred : []
  const stayed = isRealTime ? base.filter((w) => !movedAway.includes(w.name)) : base
  const people = [
    ...arrivals.map((name) => ({ name, loans: null as number | null, fill: 0, isNew: true })),
    ...stayed.map((w) => ({ name: w.name, loans: w.loans as number | null, fill: w.fill, isNew: false })),
  ]
  const activeCount = people.length
  // Load and gap follow the headcount: the same loans spread over the people
  // here now. capacityData.load is the figure for the original team.
  const load = activeCount > 0 ? Math.round((capacityData.load * base.length) / activeCount) : null
  const capacityGap = load === null ? 0 : Math.max(0, load - TARGET_LOAD)
  const gapAtRisk = capacityGap > 30
  const filtered = people.filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <div ref={cardRef} style={{
      background: css.surface,
      border: `1px solid ${highlight ? css.brand : css.border}`,
      boxShadow: highlight ? '0 0 0 2px var(--brand-mid)' : 'none',
      transition: 'border-color 0.3s ease, box-shadow 0.3s ease',
      borderRadius: 12,
      padding: 16,
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontFamily: font.heading, fontWeight: 700, fontSize: 14, color: css.textPrimary }}>
          Capacity vs. Load
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontFamily: font.body, fontSize: 11, color: css.textTertiary }}>{activeCount} active</span>
          {isRealTime && (
            <button
              ref={buttonRef}
              onClick={onReassign}
              style={{
                background: css.brand, border: 'none', borderRadius: 6,
                padding: '5px 10px', cursor: 'pointer',
                fontFamily: font.body, fontSize: 11, fontWeight: 700,
                color: 'var(--text-inverse)', whiteSpace: 'nowrap',
              }}
            >
              Reassign Staff
            </button>
          )}
        </div>
      </div>

      {/* Stat row — gap cell turns danger when at risk */}
      <div style={{ display: 'flex', border: `1px solid ${css.border}`, borderRadius: 8, overflow: 'hidden' }}>
        {[
          { label: 'Queue load / Specialist', value: load === null ? '—' : `${load}`, danger: false },
          { label: 'Target load / Specialist', value: `${TARGET_LOAD}`,          danger: false },
          { label: 'Capacity gap',             value: `${capacityGap > 0 ? '+' : ''}${capacityGap}`, danger: gapAtRisk },
        ].map(({ label, value, danger }, i) => (
          <div
            key={label}
            style={{
              flex: 1, padding: '8px 10px',
              borderLeft: i > 0 ? `1px solid ${css.border}` : 'none',
              background: danger ? 'var(--danger-light)' : 'transparent',
            }}
          >
            <div style={{
              fontFamily: font.body, fontSize: 8, letterSpacing: '0.3px',
              textTransform: 'uppercase', marginBottom: 4,
              color: danger ? css.danger : css.textTertiary,
            }}>
              {label}
            </div>
            <div style={{
              fontFamily: font.heading, fontWeight: 700, fontSize: 16, lineHeight: 1,
              color: danger ? css.danger : css.textPrimary,
            }}>
              {value}
            </div>
          </div>
        ))}
      </div>

      {/* ── Post-transfer banner — always visible after reassignment ── */}
      {arrivals.length > 0 && (
        <div style={{
          background: 'var(--success-light)', border: '1px solid var(--brand-mid)',
          borderRadius: 8, padding: '7px 10px',
          display: 'flex', alignItems: 'flex-start', gap: 7,
        }}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0, marginTop: 1 }}>
            <circle cx="7" cy="7" r="6" fill="var(--success)" />
            <path d="M4.5 7L6.5 9L9.5 5" stroke="white" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{ fontFamily: font.body, fontSize: 11, fontWeight: 500, color: 'var(--brand-dark)', lineHeight: 1.5 }}>
            {arrivals.length} specialist{arrivals.length !== 1 ? 's' : ''} transferred in — {arrivals.join(', ')}
          </span>
        </div>
      )}

      {/* Search — always visible */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 6,
        background: css.surfacePage, border: `0.8px solid ${css.border}`,
        borderRadius: 6, padding: '0 10px', height: 32,
      }}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <circle cx="5" cy="5" r="3.5" stroke={css.textTertiary} strokeWidth="1.2" />
          <path d="M8 8L10.5 10.5" stroke={css.textTertiary} strokeWidth="1.2" strokeLinecap="round" />
        </svg>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name..."
          aria-label="Search specialists by name"
          style={{
            border: 'none', background: 'transparent', outline: 'none',
            fontFamily: font.body, fontSize: 11, color: css.textPrimary, width: '100%',
          }}
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            aria-label="Clear search"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
              <path d="M2 2L8 8M8 2L2 8" stroke={css.textTertiary} strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      {/* ── Scrollable specialist list — NEW pinned at top, existing below ── */}
      <div style={{ position: 'relative' }}>
        <div
          className="scroll-hidden"
          style={{
            maxHeight: 280,
            overflowY: 'scroll',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {filtered.length > 0
            ? filtered.map((s) => s.isNew
                ? <SpecialistRow key={`new-${s.name}`} name={s.name} loans="" fill={0} queue={queue} isNew />
                : <SpecialistRow key={s.name} name={s.name} loans={`${s.loans} loans`} fill={s.fill} queue={queue} />
              )
            : (
              <span style={{ fontFamily: font.body, fontSize: 12, color: css.textTertiary, padding: '4px 0' }}>
                {people.length === 0 ? 'No specialists assigned' : `No specialists match "${search}"`}
              </span>
            )
          }
        </div>

        {/* Bottom fade — signals more content below */}
        <div style={{
          position: 'absolute',
          bottom: 0, left: 0, right: 0,
          height: 48,
          background: `linear-gradient(to bottom, transparent, ${css.surface})`,
          pointerEvents: 'none',
          borderRadius: '0 0 4px 4px',
        }} />
      </div>
    </div>
  )
}

// ─── Screen ───────────────────────────────────────────────────────────────────

/** "Mar 10" for a picked day. */
function formatDate(iso: string) {
  // A date field gives a plain day (YYYY-MM-DD), which JavaScript reads as UTC.
  // Format it in UTC too, or the label shows the day before in US time zones.
  const d = new Date(iso)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export default function QueueMonitor() {
  const location = useLocation()
  const navigate = useNavigate()
  const { selectedQueue, setSelectedQueue, markActioned, reassignments, applyTransfer, monitorPrefs, setMonitorPrefs } = useQueueContext()
  // Context is the sole source of truth for the queue in view — that keeps the
  // header QueueSelector, Simulation, Performance, and Roster in lockstep.
  // Route state (from Overview's card click or Loans' back button) seeds
  // context exactly once, then is cleared from history — so a later dropdown
  // pick is never overridden by the stale hitchhiker value.
  const routeQueue = (location.state as { queue?: string } | null)?.queue
  const queue: string = selectedQueue
  useEffect(() => {
    if (routeQueue) {
      setSelectedQueue(routeQueue)
      navigate(location.pathname, { replace: true, state: null })
    }
    // Consuming route state must not re-run when the selection changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeQueue])
  const [showModal, setShowModal] = useState(false)
  const { toast, showToast, dismissToast } = useToast()
  // The date picker belongs to the queue it was opened on, so switching queue closes it.
  const [pickerQueue, setPickerQueue] = useState<string | null>(null)
  // Closing it on a queue switch is done here, not by a click handler, so it
  // also covers switching queue from the keyboard.
  const [queueSeen, setQueueSeen] = useState(queue)
  if (queueSeen !== queue) {
    setQueueSeen(queue)
    setPickerQueue(null)
  }
  const [capacityHighlight, setCapacityHighlight] = useState(false)
  const capacityCardRef = useRef<HTMLDivElement>(null)
  const reassignButtonRef = useRef<HTMLButtonElement>(null)
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Time-range selection lives in context so leaving for a drill-down and
  // coming back doesn't reset it.
  const prefs = monitorPrefs[queue] ?? { activeTab: 'Real Time', customRange: null }
  const activeTab = prefs.activeTab
  const showDatePicker = pickerQueue === queue
  // The range and its label exist only while Custom is the active tab.
  const customRange = activeTab === 'Custom' ? prefs.customRange : null
  const customLabel = customRange ? `${formatDate(customRange.from)} – ${formatDate(customRange.to)}` : null
  const isRealTime = activeTab === 'Real Time'
  // Only this queue's arrivals show here — the ledger keys transfers by target.
  const transferred = transfersInto(queue, reassignments)
  const movedAway = transfersOutOf(queue, reassignments)

  const period = getPeriodData(queue, (PERIOD_KEYS as string[]).includes(activeTab) ? activeTab as PeriodKey : 'Custom')

  function handleTabChange(tab: string) {
    if (tab === 'Custom') {
      // Clicking Custom while its picker is open closes it again.
      setPickerQueue(showDatePicker ? null : queue)
    } else {
      // Any other tab closes the picker and drops the custom range.
      setPickerQueue(null)
      setMonitorPrefs(queue, { activeTab: tab, customRange: null })
    }
  }

  function handleDateApply(from: string, to: string) {
    setPickerQueue(null)
    setMonitorPrefs(queue, { activeTab: 'Custom', customRange: { from, to } })
  }

  const closeDatePicker = useCallback(() => setPickerQueue(null), [])

  // The alert CTA points at the canonical control instead of duplicating it:
  // scroll the Capacity card into view, flash it, and put focus on its
  // Reassign Staff button.
  function pointToReassign() {
    capacityCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setCapacityHighlight(true)
    if (highlightTimer.current) clearTimeout(highlightTimer.current)
    setTimeout(() => reassignButtonRef.current?.focus({ preventScroll: true }), 400)
    highlightTimer.current = setTimeout(() => setCapacityHighlight(false), 1800)
  }

  function handleApply(count: number, source: string, names: string[]) {
    setShowModal(false)
    applyTransfer(names, source, queue)
    markActioned(queue)
    showToast(`${count} specialist${count !== 1 ? 's' : ''} moved from ${source} to ${queue}`)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <HeaderBar
        queue={queue}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        customLabel={customLabel}
        customRange={customRange}
        showDatePicker={showDatePicker}
        onDatePickerApply={handleDateApply}
        onDatePickerCancel={closeDatePicker}
      />
      {!isRealTime && <HistoricalBanner tab={customLabel ?? activeTab} />}

      {/* KPI row */}
      <div className="kpi-row" style={{ display: 'flex', gap: 16 }}>
        {period.kpis.map((c) => <KpiCard key={c.label} {...c} />)}
      </div>

      {/* Main row: left col (alerts + chart) | right col (capacity + rankings) */}
      <div className="phone-stack" style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <AlertsCard onReassign={pointToReassign} onRoster={() => navigate('/roster')} onLoans={() => navigate('/loans', { state: { queue, days: 5, label: '≤5 days to close', source: 'closing-risk alert', from: 'queue-monitor' } })} transferred={transferred} isRealTime={isRealTime} periodAlerts={period.alerts} chartData={period.chart} />
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Keyed by queue, so its search box and scroll start fresh on each queue. */}
          <CapacityCard key={queue} queue={queue} onReassign={() => setShowModal(true)} transferred={transferred} movedAway={movedAway} isRealTime={isRealTime} capacityData={period.capacity} highlight={capacityHighlight} cardRef={capacityCardRef} buttonRef={reassignButtonRef} />
          <RankingsCard queue={queue} />
        </div>
      </div>

      {showModal && (
        <RosterModal
          target={queue}
          onClose={() => setShowModal(false)}
          onApply={handleApply}
        />
      )}
      {toast && <Toast message={toast} onDismiss={dismissToast} />}
    </div>
  )
}
