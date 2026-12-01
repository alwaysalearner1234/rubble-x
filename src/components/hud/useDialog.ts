import { useEffect, useRef } from 'react'

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Keyboard behaviour for a modal. Focus starts on [data-autofocus] (or the first control),
 * Tab stays inside, and focus goes back where it was on close. Escape closes the modal
 * only if `onEscape` is given. Approvals leave it out so each decision is explicit.
 */
export function useDialog(open: boolean, onEscape?: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const escapeRef = useRef(onEscape)
  escapeRef.current = onEscape

  useEffect(() => {
    const dialog = ref.current
    if (!open || !dialog) return
    const previous = document.activeElement
    const controls = () => Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
    ;(dialog.querySelector<HTMLElement>('[data-autofocus]') ?? controls()[0])?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && escapeRef.current) {
        e.preventDefault()
        escapeRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const items = controls()
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (!dialog.contains(active) || (e.shiftKey ? active === first : active === last)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (previous instanceof HTMLElement) previous.focus()
    }
  }, [open])

  return ref
}
