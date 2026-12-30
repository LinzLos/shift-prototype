import { Link, useLocation } from 'react-router-dom'
import Sidenave from './Sidenav'
import { isActivePath, navItems } from './navItems'
import { useTheme } from './useTheme'

export default function Shell({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  const { dark, toggle } = useTheme()
  return (
    <div style={{
      display: 'flex',
      minHeight: '100vh',
      background: 'var(--surface-page)'
    }}>

      {/* The rail: a floating card, on screens wide and tall enough for it. */}
      <div className="shell-rail">
        <Sidenave />
      </div>

      {/* MAIN CONTENT */}
      <main key={pathname} className="page-enter shell-main">
        {children}

        <footer className="tw-credit">
          This prototype uses generalized terminology. Internal system names have been changed, and all numbers are illustrative estimates, not real data. Visuals were built using{' '}
          <a href="https://linzlos.github.io/tiny-wire/" target="_blank" rel="noopener noreferrer">Tiny Wire</a>{' '}
          (<a href="https://github.com/LinzLos/tiny-wire" target="_blank" rel="noopener noreferrer">source</a>), a design system I created. The design decisions, constraints, and interactions shown are accurate representations of the work.
        </footer>
      </main>

      {/* The bar: the same screens along the bottom, on phones. */}
      <nav aria-label="Primary" className="shell-bar">
        {navItems.map(({ path, label, short, viewBox, d }) => {
          const isActive = isActivePath(path, pathname)
          return (
            <Link
              key={path}
              to={path}
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
              className={`shell-bar-item${isActive ? ' shell-bar-item--active' : ''}`}
            >
              <svg width="22" height="22" fill="none" viewBox={viewBox} aria-hidden="true">
                <path d={d} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
              </svg>
              <span className="shell-bar-label">{short}</span>
            </Link>
          )
        })}
        <button
          type="button"
          className="shell-bar-theme"
          onClick={toggle}
          aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-pressed={dark}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {dark ? (
              <>
                <circle cx="12" cy="12" r="4.5" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </>
            ) : (
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            )}
          </svg>
        </button>
      </nav>

    </div>
  )
}