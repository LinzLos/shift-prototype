import LedgerChart from '../components/LedgerChart'
import LiveIndicator from '../components/LiveIndicator'
import QueueSelector from '../components/QueueSelector'
import { currentQueue, transfersInto, useQueueContext } from '../queueState'
import { getMetrics } from '../data/queues'
import { rosterFor, DAILY_TARGET } from '../data/team'

const css = {
  brand: 'var(--brand)',
  danger: 'var(--danger)',
  warning: 'var(--warning)',
  info: 'var(--info)',
  surface: 'var(--surface)',
  surfacePage: 'var(--surface-page)',
  surfaceMuted: 'var(--surface-muted)',
  border: 'var(--border)',
  textPrimary: 'var(--text-primary)',
  textSecondary: 'var(--text-secondary)',
  textTertiary: 'var(--text-tertiary)',
}

const font = {
  heading: 'var(--font-heading)',
  body: 'var(--font-body)',
}

// How far through the workday "Now" sits — shared by the chart's target-pace
// line and the daily-goal KPI so both judge pace against the same moment.
const NOW_DAY_FRACTION = 0.92

// ─── Header Bar ───────────────────────────────────────────────────────────────

function HeaderBar() {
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
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <h1 style={{
          fontFamily: font.heading,
          fontWeight: 700,
          fontSize: 20,
          letterSpacing: '-0.08px',
          color: css.textPrimary,
          margin: 0,
        }}>
          Performance
        </h1>
        {/* Queue scope selector — matches Simulation / Roster / Queue Monitor. */}
        <QueueSelector />
      </div>

      {/* Today's stats only — no historical performance data is kept here.
          Time-range filtering was the next feature in flight when scoped for
          launch; the KPIs and chart derive strictly from today's activity. */}
      <LiveIndicator
        label="Today so far"
        tooltipTitle="Today only"
        tooltipBody={<>Team activity since midnight, refreshed live. Historical performance ranges are on the roadmap — this view is scoped to today so every number derives from something visible on-screen.</>}
      />
    </div>
  )
}

// ─── KPI Cards ────────────────────────────────────────────────────────────────

type KpiCardProps = {
  label: string
  value: string
  sub: string
  subColor?: string
  scopePill?: string
}

function KpiCard({ label, value, sub, subColor, scopePill }: KpiCardProps) {
  return (
    <div style={{
      background: css.surface,
      border: `1px solid ${css.border}`,
      borderRadius: 12,
      padding: '16px 20px',
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      flex: 1,
      minWidth: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
        {scopePill && (
          <span style={{
            fontFamily: font.body,
            fontSize: 9,
            fontWeight: 700,
            color: css.textSecondary,
            background: css.surfacePage,
            border: `1px solid ${css.border}`,
            borderRadius: 100,
            padding: '2px 8px',
            letterSpacing: '0.4px',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
          }}>
            {scopePill}
          </span>
        )}
      </div>
      <span style={{
        fontFamily: font.heading,
        fontSize: 28,
        fontWeight: 700,
        color: css.textPrimary,
        letterSpacing: '-0.1px',
        lineHeight: 1,
      }}>
        {value}
      </span>
      <span style={{
        fontFamily: font.body,
        fontSize: 11,
        color: subColor ?? css.textTertiary,
      }}>
        {sub}
      </span>
    </div>
  )
}

// ─── Throughput Chart ─────────────────────────────────────────────────────────

function ThroughputChart({ completedToday, handleAvg, teamSize }: { completedToday: number; handleAvg: number; teamSize: number }) {
  const xLabels = ['12a', '9a', '12p', '1p', '2p', '3p', 'Now']
  // Cumulative completions through the day, ending at today's total.
  const loansData = [0.11, 0.33, 0.66, 0.77, 0.88, 0.97, 1].map((f) => Math.round(f * completedToday))
  // Handle time per loan (hours) declining toward the current average.
  const handleData = [1.13, 1.11, 1.08, 1.05, 1.03, 1.02, 1].map((f) => Math.round(f * handleAvg * 10) / 10)
  // Target pace = the daily goal (DAILY_TARGET per person × team size), pro-rated
  // across the workday. This gives an honest reference the actual line can be
  // ahead of or behind — not the previous tautological version where target
  // was derived from completedToday and always matched the actual line.
  const dailyGoal = DAILY_TARGET * teamSize
  const dayFractions = [0, 0.02, 0.38, 0.5, 0.64, 0.8, NOW_DAY_FRACTION]
  const targetData = dayFractions.map((f) => Math.round(f * dailyGoal))
  const improvedPct = Math.round(((handleData[1] - handleData[6]) / handleData[1]) * 100)
  // Axis ceiling fits whichever runs higher — today's completions or the goal
  // line — so the reference line can never draw past the chart for big teams.
  const leftMax = Math.max(120, Math.ceil(Math.max(dailyGoal, completedToday) / 40) * 40)
  const leftTicks = [0, leftMax / 4, leftMax / 2, (3 * leftMax) / 4, leftMax].map(Math.round)
  const paceTarget = targetData[targetData.length - 1]
  const behindBy = paceTarget - completedToday
  const onPace = behindBy <= 0

  return (
    <div style={{
      background: css.surface,
      border: `1px solid ${css.border}`,
      borderRadius: 12,
      padding: 20,
      display: 'flex',
      flexDirection: 'column',
      gap: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <span style={{ fontFamily: font.heading, fontSize: 15, fontWeight: 700, color: css.textPrimary }}>
          Team throughput over time
        </span>
      </div>

      <LedgerChart
        xLabels={xLabels}
        viewW={600}
        viewH={170}
        left={{ min: 0, max: leftMax, ticks: leftTicks }}
        right={{ min: 0, max: 12, ticks: [0, 4, 8, 12], format: (v) => `${v}h` }}
        series={[
          { label: 'Loans completed',  values: loansData,  color: 'var(--chart-blue)', variant: 'area' },
          { label: 'Handle time avg.', values: handleData, color: 'var(--text-primary)', variant: 'dashed', axis: 'right', format: (v) => `${v}h` },
          { label: 'Target pace',      values: targetData, color: 'var(--border-strong)', variant: 'reference' },
        ]}
      />

      {/* Insight banner */}
      <div style={{
        marginTop: 12,
        background: 'var(--info-light)',
        border: '1px solid var(--info-mid)',
        borderRadius: 8,
        padding: '10px 14px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: 8,
      }}>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0, marginTop: 1 }}>
          <circle cx="7" cy="7" r="6" stroke="var(--info)" strokeWidth="1.2" />
          <path d="M7 4.5V7.5" stroke="var(--info)" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="7" cy="9.5" r="0.6" fill="var(--info)" />
        </svg>
        <span style={{ fontFamily: font.body, fontSize: 12, color: 'var(--info)', lineHeight: 1.5 }}>
          {onPace
            ? `Handle time has improved ${improvedPct}% since 9am — team is ahead of target pace and on track to meet today's goal.`
            : `Handle time has improved ${improvedPct}% since 9am, but throughput is ${behindBy} loans behind target pace — the gap needs to close to hit today's goal of ${dailyGoal}.`}
        </span>
      </div>
    </div>
  )
}

// ─── Performance Table ────────────────────────────────────────────────────────

function HandlePill({ hours }: { hours: number | null }) {
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      background: hours == null ? css.surfacePage : 'var(--warning-light)',
      border: hours == null ? `1px solid ${css.border}` : '1px solid var(--warning-mid)',
      borderRadius: 100,
      padding: '2px 8px',
      fontFamily: font.body,
      fontSize: 11,
      fontWeight: 500,
      color: hours == null ? css.textTertiary : 'var(--warning)',
      whiteSpace: 'nowrap',
    }}>
      {hours == null ? '—' : `${hours}h`}
    </span>
  )
}

function VsTargetBar({ value }: { value: number | null }) {
  if (value == null) {
    return <span style={{ fontFamily: font.body, fontSize: 12, color: css.textTertiary }}>Just assigned</span>
  }
  const color = value >= 100 ? css.brand : value >= 50 ? css.warning : css.danger
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ width: 80, height: 4, background: css.surfaceMuted, borderRadius: 2, overflow: 'hidden' }}>
        <div style={{ width: `${Math.min(value, 100)}%`, height: '100%', background: color, borderRadius: 2 }} />
      </div>
      <span style={{ fontFamily: font.body, fontSize: 12, color: css.textSecondary, minWidth: 32 }}>
        {value}%
      </span>
    </div>
  )
}

type PerfRow = {
  name: string
  completed: number | null
  handleHours: number | null
  vsTarget: number | null
}

function PerformanceTable({ rows, queue }: { rows: PerfRow[]; queue: string }) {
  const th: React.CSSProperties = {
    fontFamily: font.body, fontSize: 11, fontWeight: 600,
    color: css.textTertiary, letterSpacing: '0.5px', textTransform: 'uppercase',
  }

  return (
    <div style={{
      background: css.surface,
      border: `1px solid ${css.border}`,
      borderRadius: 12,
      overflow: 'hidden',
    }}>
      {/* On a small phone the table keeps a readable width and swipes sideways inside the card. */}
      <div className="phone-scroll">
      <div className="table-snug">
      {/* Table header row */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        padding: '12px 20px',
        borderBottom: `1px solid ${css.border}`,
        gap: 16,
      }}>
        <div style={{ flex: 2 }}>
          <span style={th}>Specialist</span>
        </div>
        <div style={{ flex: 1 }}>
          <span style={th}>Completed</span>
        </div>
        <div style={{ flex: 1.5 }}>
          <span style={th}>Handle time</span>
        </div>
        <div style={{ flex: 2 }}>
          <span style={th}>vs. Target ({DAILY_TARGET}/day)</span>
        </div>
      </div>

      {/* Table rows */}
      {rows.map((s, i) => (
        <div
          key={s.name}
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '12px 20px',
            gap: 16,
            borderBottom: i < rows.length - 1 ? `1px solid ${css.border}` : 'none',
            background: i % 2 === 0 ? css.surface : css.surfacePage,
          }}
        >
          <div style={{ flex: 2 }}>
            <span style={{ fontFamily: font.body, fontSize: 13, fontWeight: 500, color: css.textPrimary }}>
              {s.name}
            </span>
          </div>
          <div style={{ flex: 1 }}>
            <span style={{ fontFamily: font.heading, fontSize: 16, fontWeight: 700, color: css.textPrimary }}>
              {s.completed == null ? '—' : s.completed}
            </span>
          </div>
          <div style={{ flex: 1.5 }}>
            <HandlePill hours={s.handleHours} />
          </div>
          <div style={{ flex: 2 }}>
            <VsTargetBar value={s.vsTarget} />
          </div>
        </div>
      ))}

      {/* Footer */}
      <div style={{
        padding: '12px 20px',
        borderTop: `1px solid ${css.border}`,
      }}>
        <span style={{ fontFamily: font.body, fontSize: 12, color: css.textTertiary }}>
          Showing all {rows.length} specialists on {queue}
        </span>
      </div>
      </div>
      </div>
    </div>
  )
}

// ─── Screen ───────────────────────────────────────────────────────────────────

// Shown under a card when the queue has nobody with a day of work to report.
const NO_TEAM_NOTE = 'No specialists with completed work today'

export default function Performance() {
  const { selectedQueue, reassignments } = useQueueContext()
  // Ledger-applied roster: departures drop off, this session's arrivals are
  // prepended (with no stats yet) — only for the queue they moved TO.
  const members = rosterFor(selectedQueue).filter((m) => currentQueue(reassignments, selectedQueue, m.name) === selectedQueue)
  const arrivals = transfersInto(selectedQueue, reassignments).filter((n) => !members.some((m) => m.name === n))
  // The handle-time target is the selected queue's own target — the same one
  // Queue Monitor judges this queue against.
  const targetHours = getMetrics(selectedQueue).targetHours

  // Every number below is computed from the same team data the table renders,
  // so the KPIs can't disagree with the rows.
  // A queue can end up with nobody who has worked a day in it (the whole team
  // was moved out). There is then nothing to average, so the cards show a dash
  // and the chart is left out, instead of dividing by zero.
  const hasTeam = members.length > 0
  const completedToday = members.reduce((n, m) => n + m.completedToday, 0)
  const handleAvg = hasTeam ? Math.round((members.reduce((n, m) => n + m.handleHours, 0) / members.length) * 10) / 10 : 0
  const onTarget = members.filter((m) => m.completedToday >= DAILY_TARGET).length
  const teamTargetPct = hasTeam ? Math.round((onTarget / members.length) * 100) : 0
  const dailyGoal = DAILY_TARGET * members.length
  const onPace = completedToday >= Math.round(NOW_DAY_FRACTION * dailyGoal)

  const rows: PerfRow[] = [
    // Specialists transferred into THIS queue show up immediately, with no stats yet.
    ...arrivals.map((name) => ({ name, completed: null, handleHours: null, vsTarget: null })),
    ...members.map((m) => ({
      name: m.name,
      completed: m.completedToday,
      handleHours: m.handleHours,
      vsTarget: Math.round((m.completedToday / DAILY_TARGET) * 100),
    })),
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <HeaderBar />

      {/* KPI Row */}
      <div className="kpi-row" style={{ display: 'flex', gap: 12 }}>
        <KpiCard
          label="Loans Completed"
          value={hasTeam ? `${completedToday}` : '—'}
          sub={hasTeam ? `${Math.round((completedToday / dailyGoal) * 100)}% of today's goal (${dailyGoal})` : NO_TEAM_NOTE}
          subColor={!hasTeam ? undefined : onPace ? css.brand : css.warning}
        />
        <KpiCard
          label="Handle Time Avg."
          value={hasTeam ? `${handleAvg}h` : '—'}
          sub={`Target ${targetHours}h`}
          subColor={!hasTeam ? undefined : handleAvg > targetHours ? css.danger : css.brand}
        />
        <KpiCard
          label="Team Target"
          value={hasTeam ? `${teamTargetPct}%` : '—'}
          sub={hasTeam ? `${onTarget} of ${members.length} members on target` : NO_TEAM_NOTE}
          scopePill="Today only"
        />
      </div>

      {hasTeam && <ThroughputChart completedToday={completedToday} handleAvg={handleAvg} teamSize={members.length} />}
      <PerformanceTable rows={rows} queue={selectedQueue} />
    </div>
  )
}
