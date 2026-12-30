// The move ledger: the one record of who was moved between queues this session,
// and the few questions every screen asks of it. No screen reads the list directly.

/** One person moved from one queue to another. */
export type Move = { name: string; from: string; to: string }

/** Where someone whose home queue is `home` works now: where they were moved to, or `home` if they were not moved. */
export function whereNow(moves: Move[], home: string, name: string): string {
  return moves.find((m) => m.from === home && m.name === name)?.to ?? home
}

/** True once this person has been moved off their home queue. */
export function hasMoved(moves: Move[], home: string, name: string): boolean {
  return whereNow(moves, home, name) !== home
}

/** The moves that brought someone INTO `queue`. */
export function arrivalsTo(queue: string, moves: Move[]): Move[] {
  return moves.filter((m) => m.to === queue && m.from !== queue)
}

/** Names of the people moved OUT of `queue`. */
export function leftFrom(queue: string, moves: Move[]): string[] {
  return moves.filter((m) => m.from === queue && m.to !== queue).map((m) => m.name)
}

/** The queues that have had anyone moved into them. */
export function queuesWithArrivals(moves: Move[]): string[] {
  return [...new Set(moves.filter((m) => m.to !== m.from).map((m) => m.to))]
}

/** The ledger after moving `names` from `from` to `to`. A person has one move from a given queue; a new one replaces it. */
export function withMoves(moves: Move[], names: string[], from: string, to: string): Move[] {
  return [
    ...moves.filter((m) => !(m.from === from && names.includes(m.name))),
    ...names.map((name) => ({ name, from, to })),
  ]
}
