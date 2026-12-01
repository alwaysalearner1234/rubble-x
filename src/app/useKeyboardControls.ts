import { useEffect, useRef } from 'react'
import { store } from '../simulation/missionStore'
import { canMove } from '../simulation/safety'

const FIRST_STEP_MS = 100 // moved as soon as a key is pressed
const INTERVAL_MS = 100
const MAX_STEP_MS = 500 // limits the catch-up step after the page stalls

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el.isContentEditable === true
}

function applyKey(key: string, ms: number): void {
  const dt = ms / 1000
  switch (key) {
    case 'w': store.move('forward', dt); break
    case 's': store.move('backward', dt); break
    case 'q': store.move('strafeLeft', dt); break
    case 'e': store.move('strafeRight', dt); break
    case 'a': store.rotate('ccw', dt); break
    case 'd': store.rotate('cw', dt); break
  }
}

/**
 * W/S move, A/D turn, Q/E strafe, SPACE toggles the emergency stop.
 * Movement follows real elapsed time, so it doesn't slow down on a busy page.
 * Anything that blocks movement (a dialog, stop, fault or transformation) also releases
 * held keys. Moving again needs a new key press. SPACE works even while a dialog is open.
 */
export function useKeyboardControls(dialogOpen: boolean): void {
  const dialogRef = useRef(dialogOpen)
  const releaseRef = useRef<() => void>(() => {})
  dialogRef.current = dialogOpen

  useEffect(() => {
    if (dialogOpen) releaseRef.current()
  }, [dialogOpen])

  useEffect(() => {
    // Each held key and the time up to which its movement has been applied.
    const held = new Map<string, number>()
    const release = () => held.clear()
    releaseRef.current = release
    const blocked = () => {
      const s = store.getState()
      return dialogRef.current || s.approvalRequest.pending || !canMove(s.robot)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      // macOS sends no keyup for a letter released while Cmd is held, so let go of everything.
      if (e.ctrlKey || e.metaKey || e.altKey) {
        release()
        return
      }
      if (isTyping(e.target)) return
      if (e.code === 'Space') {
        e.preventDefault() // also stops a focused button from "clicking" on Space
        if (e.repeat) return
        release()
        const r = store.getState().robot
        if (r.stopped || r.fault) store.releaseStop()
        else store.emergencyStop()
        return
      }
      const k = e.key.toLowerCase()
      if (k.length === 1 && 'wasdqe'.includes(k)) {
        e.preventDefault()
        if (e.repeat || blocked() || held.has(k)) return
        held.set(k, performance.now() + FIRST_STEP_MS)
        applyKey(k, FIRST_STEP_MS)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') e.preventDefault()
      held.delete(e.key.toLowerCase())
    }

    const id = setInterval(() => {
      const now = performance.now()
      for (const [key, appliedUntil] of [...held]) {
        const elapsed = now - appliedUntil
        if (elapsed <= 0 || !held.has(key)) continue
        held.set(key, now)
        applyKey(key, Math.min(elapsed, MAX_STEP_MS))
      }
    }, INTERVAL_MS)
    // Released on the state change itself, so even a brief stop counts.
    const unsubscribe = store.subscribe(() => {
      if (held.size > 0 && blocked()) release()
    })

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', release)
    return () => {
      clearInterval(id)
      unsubscribe()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', release)
    }
  }, [])
}
