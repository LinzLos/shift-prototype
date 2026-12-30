// Provider that holds the shared queue state (see queueState.ts) for the whole app.
import { useMemo, useState } from 'react'
import { queues } from './data/queues'
import type { SimCondition } from './data/simulation'
import { QueueContext, type MonitorPrefs, type SimScenario } from './queueState'
import type { Move } from './data/ledger'

export function QueueProvider({ children }: { children: React.ReactNode }) {
  const [selectedQueue, setSelectedQueue] = useState<string>('Refinance')
  const [favorites, setFavorites] = useState<string[]>(() => queues.filter((q) => q.favorite).map((q) => q.title))
  const [overviewFilter, setOverviewFilter] = useState('Favorites')
  const [reassignments, setReassignments] = useState<Move[]>([])
  const [monitorPrefs, setMonitorPrefsState] = useState<Record<string, MonitorPrefs>>({})
  const [simScenarios, setSimScenarios] = useState<Record<string, SimScenario>>({})
  const [appliedRules, setAppliedRules] = useState<Record<string, SimCondition[][]>>({})

  function toggleFavorite(queue: string) {
    setFavorites(prev => prev.includes(queue) ? prev.filter(q => q !== queue) : [...prev, queue])
  }
  function applyTransfer(names: string[], source: string, target: string) {
    setReassignments(prev => [
      // A person has one move from a given queue; a new one replaces it.
      ...prev.filter(m => !(m.from === source && names.includes(m.name))),
      ...names.map(name => ({ name, from: source, to: target })),
    ])
  }
  function setMonitorPrefs(queue: string, prefs: MonitorPrefs) {
    setMonitorPrefsState(prev => ({ ...prev, [queue]: prefs }))
  }
  function setSimScenario(queue: string, scenario: SimScenario) {
    setSimScenarios(prev => ({ ...prev, [queue]: scenario }))
  }
  function applyRules(queue: string, conditions: SimCondition[]) {
    setAppliedRules(prev => ({ ...prev, [queue]: [...(prev[queue] ?? []), conditions] }))
  }

  // A queue counts as actioned once people have been moved into it or rules
  // have been applied to it. Derived here so no screen has to remember to mark it.
  const actioned = useMemo(() => [...new Set([
    ...reassignments.filter(m => m.to !== m.from).map(m => m.to),
    ...Object.keys(appliedRules).filter(q => appliedRules[q].length > 0),
  ])], [reassignments, appliedRules])

  return (
    <QueueContext.Provider value={{
      selectedQueue, setSelectedQueue,
      actioned,
      favorites, toggleFavorite,
      overviewFilter, setOverviewFilter,
      reassignments, applyTransfer,
      monitorPrefs, setMonitorPrefs,
      simScenarios, setSimScenario,
      appliedRules, applyRules,
    }}>
      {children}
    </QueueContext.Provider>
  )
}
