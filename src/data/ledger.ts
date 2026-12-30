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

/** True when a queue has had anyone moved into it. */
export function hasArrivals(queue: string, moves: Move[]): boolean {
  return arrivalsTo(queue, moves).length > 0
}
