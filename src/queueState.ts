// Shared queue state for every screen: the context, its types and defaults, and the hook that reads it.
import { createContext, useContext } from 'react'
import type { ConditionData, SimCondition } from './data/simulation'

// Which time range Queue Monitor shows for a queue. `customRange` holds the
// two picked days (YYYY-MM-DD) and exists only while the Custom tab is the
// active one; choosing any other tab clears it.
export type MonitorPrefs = { activeTab: string; customRange: { from: string; to: string } | null }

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
  actioned: string[]
  markActioned: (queue: string) => void
  // Overview's starred queues and chosen filter. Kept here so they last for the
  // session; kept on the screen they were lost every time you opened a queue.
  favorites: string[]
  toggleFavorite: (queue: string) => void
  overviewFilter: string
  setOverviewFilter: (filter: string) => void
  // Reassignment ledger: who moved where this session. Each entry is keyed by
  // the queue the person left plus their name (see moveKey), because the same
  // name can appear on several queues. One ledger drives every surface, so a
  // transfer adds to exactly its target queue and takes from exactly its source.
  reassignments: Record<string, string>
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
  markActioned: () => {},
  favorites: [],
  toggleFavorite: () => {},
  overviewFilter: 'Favorites',
  setOverviewFilter: () => {},
  reassignments: {},
  applyTransfer: () => {},
  monitorPrefs: {},
  setMonitorPrefs: () => {},
  simScenarios: {},
  setSimScenario: () => {},
  appliedRules: {},
  applyRules: () => {},
})

/** The ledger key for one person leaving one queue. */
export function moveKey(source: string, name: string): string {
  return `${source}::${name}`
}

/** Where `name` works now: the queue they were moved to, or `source` if they were not moved. */
export function currentQueue(reassignments: Record<string, string>, source: string, name: string): string {
  return reassignments[moveKey(source, name)] ?? source
}

/** Names transferred INTO `queue` this session, per the ledger. */
export function transfersInto(queue: string, reassignments: Record<string, string>): string[] {
  return Object.entries(reassignments)
    .filter(([, target]) => target === queue)
    .map(([key]) => key.slice(key.indexOf('::') + 2))
}

/** Names moved OUT of `queue` this session, per the ledger. */
export function transfersOutOf(queue: string, reassignments: Record<string, string>): string[] {
  const prefix = moveKey(queue, '')
  return Object.entries(reassignments)
    .filter(([key, target]) => key.startsWith(prefix) && target !== queue)
    .map(([key]) => key.slice(prefix.length))
}

export function useQueueContext() { return useContext(QueueContext) }
