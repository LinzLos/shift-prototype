// The screens in the nav: one list for the desktop rail and the phone bar, so they cannot drift.
import svgPaths from './svg-paths'

export const navItems = [
  { path: '/',              label: 'Overview',      short: 'Overview', viewBox: '0 0 20 20.9592', d: svgPaths.p9d7d500 },
  { path: '/queue-monitor', label: 'Queue Monitor', short: 'Monitor',  viewBox: '0 0 22 20',      d: 'M21 10H17L14 19L8 1L5 10H1' },
  { path: '/simulation',    label: 'Simulation',    short: 'Simulate', viewBox: '0 0 20 16',      d: svgPaths.p13148300 },
  { path: '/performance',   label: 'Performance',   short: 'Pace',     viewBox: '0 0 21 21',      d: svgPaths.p266d6340 },
  { path: '/roster',        label: 'Roster',        short: 'Roster',   viewBox: '0 0 22 22.0001', d: svgPaths.p383f7100 },
]

/** /loans is a Queue Monitor drill-down, so that nav item stays lit there. */
export function isActivePath(path: string, pathname: string) {
  return pathname === path || (path === '/queue-monitor' && pathname === '/loans')
}
