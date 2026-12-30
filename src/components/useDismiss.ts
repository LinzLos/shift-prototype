// The one rule for closing a menu, picker or list: Escape, or a press outside it.
import { useEffect } from 'react'

type Options = {
  /** Listen only while this is true (pass the "is it open" flag). Defaults to true. */
  enabled?: boolean
  /** A CSS selector for things outside the box that should NOT close it, e.g. the tab that opened it. */
  ignore?: string
  /** For something open inside a dialog: take the Escape so the dialog behind it stays open. */
  insideDialog?: boolean
}

/**
 * useDismiss(boxRef, close, { enabled: open })
 * Calls `close` on Escape or on a press anywhere outside `boxRef`.
 * `close` should be a stable function (useCallback), or the listeners are rebuilt on every render.
 */
export function useDismiss(
  boxRef: React.RefObject<HTMLElement | null>,
  close: () => void,
  { enabled = true, ignore, insideDialog = false }: Options = {},
) {
  useEffect(() => {
    if (!enabled) return
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (insideDialog) e.stopPropagation()
      close()
    }
    function onPointer(e: PointerEvent) {
      const target = e.target as Element | null
      if (!target || boxRef.current?.contains(target)) return
      if (ignore && target.closest(ignore)) return
      close()
    }
    // insideDialog listens in the capture phase, so it runs before the dialog's own Escape handler.
    document.addEventListener('keydown', onKey, insideDialog)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey, insideDialog)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [boxRef, close, enabled, ignore, insideDialog])
}
