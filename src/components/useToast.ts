// One place for the "show a message for a few seconds" behaviour every screen uses.
import { useCallback, useEffect, useRef, useState } from 'react'

const TOAST_MS = 4000

/**
 * const { toast, showToast, dismissToast } = useToast()
 * showToast('Saved') shows the message, then clears it after four seconds.
 * A new message restarts the clock, so an older message cannot close a newer one early.
 */
export function useToast() {
  const [toast, setToast] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const dismissToast = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setToast(null)
  }, [])

  const showToast = useCallback((message: string) => {
    if (timer.current) clearTimeout(timer.current)
    setToast(message)
    timer.current = setTimeout(() => setToast(null), TOAST_MS)
  }, [])

  // Stop the clock if the screen goes away while a message is showing.
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  return { toast, showToast, dismissToast }
}
