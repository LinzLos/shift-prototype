// Shared queue state for every screen: the context, its types and defaults, and the hook that reads it.
import { createContext, useContext } from 'react'
import type { Move } from './data/ledger'
import type { PeriodKey } from './data/queues'
import type { ConditionData, SimCondition } from './data/simulation'

// Which time range Queue Monitor shows for a queue. The two picked days
// (YYYY-MM-DD) can only exist together with the Custom tab: the type itself
// rules out a range that outlives its tab.
export type MonitorPrefs =
  | { activeTab: Exclude<PeriodKey, 'Custom'>; customRange: null }
  | { activeTab: 'Custom'; customRange: { from: string; to: string } }

// A saved Simulation scenario — kept per queue so drilling into Loans (or any
// navigation) and coming back never destroys the user's in-progress work.
// 'running' is deliberately not a persisted phase: pressing Run records
// 'results' straight away and the progress bar is only shown on top of it, so
// a run in flight resumes as its result.
export type SimScenario = {
  conditions: ConditionData[]
  phase: 'build' | 'results'
  saved: boolean
  applied: boolean
}

export const EMPTY_SCENARIO: SimScenario = { conditions: [], phase: 'build', saved: false, applied: false }

export type QueueContextType = {
  // Global "queue in focus" shared by Simulation, Performance, and Roster so
  // picking a queue on Overview / Queue Monitor keeps every other surface
  // scoped to the same one. Loans keeps route-state for drill-down semantics
  // but syncs this on mount.
  selectedQueue: string
  setSelectedQueue: (queue: string) => void
  // Queues that have been acted on this session. Worked out from the move
  // ledger and the applied rules, never stored, so it cannot disagree with them.
  actioned: string[]
  // Overview's starred queues and chosen filter. Kept here so they last for the
  // session; kept on the screen they were lost every time you opened a queue.
  favorites: string[]
  toggleFavorite: (queue: string) => void
  overviewFilter: string
  setOverviewFilter: (filter: string) => void
  // The move ledger: who was moved where this session (see data/ledger.ts).
  // Screens do not read this list themselves; they ask teamNow() or a ledger helper.
  reassignments: Move[]
  applyTransfer: (names: string[], source: string, target: string) => void
  // Queue Monitor view state (time range) per queue — leaving and coming back
  // must not silently reset the user's selection.
  monitorPrefs: Record<string, MonitorPrefs>
  setMonitorPrefs: (queue: string, prefs: MonitorPrefs) => void
  // Simulation scenarios per queue — same reversible-nav guarantee as
  // monitorPrefs: a drill-down out of Simulation must not lose the scenario.
  simScenarios: Record<string, SimScenario>
  setSimScenario: (queue: string, scenario: SimScenario) => void
  // Scenarios applied to each queue this session, oldest first. Loans, Queue
  // Monitor and Simulation rank with these on top of the original rules.
  appliedRules: Record<string, SimCondition[][]>
  applyRules: (queue: string, conditions: SimCondition[]) => void
}

export const QueueContext = createContext<QueueContextType>({
  selectedQueue: 'Refinance',
  setSelectedQueue: () => {},
  actioned: [],
  favorites: [],
  toggleFavorite: () => {},
  overviewFilter: 'Favorites',
  setOverviewFilter: () => {},
  reassignments: [],
  applyTransfer: () => {},
  monitorPrefs: {},
  setMonitorPrefs: () => {},
  simScenarios: {},
  setSimScenario: () => {},
  appliedRules: {},
  applyRules: () => {},
})

export function useQueueContext() { return useContext(QueueContext) }
