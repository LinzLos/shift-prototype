import { Link, useLocation } from 'react-router-dom'
import svgPaths from './svg-paths'
import { isActivePath, navItems } from './navItems'
import { useTheme } from './useTheme'

function MenuBrand() {
  return (
    <div style={{
      width: 64,
      height: 80,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    }}>
      <svg width="24" height="24" fill="none" viewBox="0 0 26 26">
        <path d={svgPaths.p4be94d2} stroke="var(--logo)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
      </svg>
    </div>
  )
}

function Divider() {
  return (
    <div style={{ width: 64, height: 1, background: 'var(--border)', flexShrink: 0 }} />
  )
}

function IconSun() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  )
}
function IconMoon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  )
}

function ThemeToggle() {
  const { dark, toggle } = useTheme()
  return (
    <div className="nav-item-wrap" style={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
      <button
        type="button"
        onClick={toggle}
        aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
        aria-pressed={dark}
        style={{
          width: 40, height: 40, borderRadius: 8, border: 0, background: 'transparent',
          color: 'var(--text-tertiary)', cursor: 'pointer', display: 'flex',
          alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          transition: 'background 0.18s ease',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface-muted)' }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
      >
        {dark ? <IconSun /> : <IconMoon />}
      </button>
      <div className="nav-tooltip">{dark ? 'Switch to light' : 'Switch to dark'}</div>
    </div>
  )
}

export default function Sidenave() {
  const { pathname } = useLocation()

  return (
    <div style={{
      background: 'var(--surface-subtle)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      width: 64,
    }}>
      <MenuBrand />
      <Divider />

      {/* Nav items */}
      <nav aria-label="Primary" style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: '16px 8px',
        width: '100%',
        boxSizing: 'border-box',
      }}>
        {navItems.map(({ path, label, viewBox, d }) => {
          const isActive = isActivePath(path, pathname)
          const strokeColor = isActive ? 'var(--brand)' : 'var(--text-tertiary)'
          return (
            <div key={path} style={{ position: 'relative', display: 'flex', justifyContent: 'center' }} className="nav-item-wrap">
              <Link
                to={path}
                aria-label={label}
                aria-current={isActive ? 'page' : undefined}
                onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = 'var(--surface-muted)' }}
                onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent' }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 40,
                  height: 40,
                  borderRadius: 8,
                  background: isActive ? 'var(--surface-muted)' : 'transparent',
                  textDecoration: 'none',
                  flexShrink: 0,
                  transition: 'background 0.18s ease',
                }}
              >
                <svg width="20" height="20" fill="none" viewBox={viewBox} aria-hidden="true">
                  <path d={d} style={{ stroke: strokeColor }} strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                </svg>
              </Link>
              <div className="nav-tooltip">
                {label}
              </div>
            </div>
          )
        })}
      </nav>

      <Divider />
      <div style={{ padding: '8px 8px 12px', display: 'flex', justifyContent: 'center', width: '100%', boxSizing: 'border-box' }}>
        <ThemeToggle />
      </div>
    </div>
  )
}
