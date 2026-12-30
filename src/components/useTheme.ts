// The light/dark theme: whether dark is on, and a switch. Every toggle on the page stays in step.
import { useEffect, useState } from 'react'

const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark'

export function useTheme() {
  const [dark, setDark] = useState(isDark)

  // The rail and the phone bar each have a toggle; watch the page so both show the same state.
  useEffect(() => {
    const watcher = new MutationObserver(() => setDark(isDark()))
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => watcher.disconnect()
  }, [])

  const toggle = () => {
    const next = !isDark()
    if (next) document.documentElement.setAttribute('data-theme', 'dark')
    else document.documentElement.removeAttribute('data-theme')
    try { localStorage.setItem('tw-theme', next ? 'dark' : 'light') } catch { /* ignore */ }
  }

  return { dark, toggle }
}
