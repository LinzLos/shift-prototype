// Provider that holds the shared queue state (see queueState.ts) for the whole app.
import { useState } from 'react'
import { queues } from './data/queues'
import type { SimCondition } from './data/simulation'
import { QueueContext, moveKey, type MonitorPrefs, type SimScenario } from './queueState'

export function QueueProvider({ children }: { children: React.ReactNode }) {
  const [selectedQueue, setSelectedQueue] = useState<string>('Refinance')
  const [actioned, setActioned] = useState<string[]>([])
  const [favorites, setFavorites] = useState<string[]>(() => queues.filter((q) => q.favorite).map((q) => q.title))
  const [overviewFilter, setOverviewFilter] = useState('Favorites')
  const [reassignments, setReassignments] = useState<Record<string, string>>({})
  const [monitorPrefs, setMonitorPrefsState] = useState<Record<string, MonitorPrefs>>({})
  const [simScenarios, setSimScenarios] = useState<Record<string, SimScenario>>({})
  const [appliedRules, setAppliedRules] = useState<Record<string, SimCondition[][]>>({})

  function toggleFavorite(queue: string) {
    setFavorites(prev => prev.includes(queue) ? prev.filter(q => q !== queue) : [...prev, queue])
  }
  function markActioned(queue: string) {
    setActioned(prev => prev.includes(queue) ? prev : [...prev, queue])
  }
  function applyTransfer(names: string[], source: string, target: string) {
    setReassignments(prev => {
      const next = { ...prev }
      for (const n of names) next[moveKey(source, n)] = target
      return next
    })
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

  return (
    <QueueContext.Provider value={{
      selectedQueue, setSelectedQueue,
      actioned, markActioned,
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
