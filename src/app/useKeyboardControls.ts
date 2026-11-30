import { useEffect } from 'react'
import { store } from '../simulation/missionStore'

const STEP = 0.1 // seconds of motion applied per 100 ms interval while a key is held

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el.isContentEditable === true
}

function applyKey(key: string): void {
  switch (key) {
    case 'w': store.move('forward', STEP); break
    case 's': store.move('backward', STEP); break
    case 'q': store.move('strafeLeft', STEP); break
    case 'e': store.move('strafeRight', STEP); break
    case 'a': store.rotate('ccw', STEP); break
    case 'd': store.rotate('cw', STEP); break
  }
}

/**
 * W/S move, A/D turn, Q/E strafe, SPACE toggles the emergency stop.
 * Movement keys are ignored while an approval modal is open. SPACE always works.
 */
export function useKeyboardControls(): void {
  useEffect(() => {
    const held = new Set<string>()
    const approvalOpen = () => store.getState().approvalRequest.pending

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Space') {
        e.preventDefault() // also stops a focused button from "clicking" on Space
        if (e.repeat) return
        const r = store.getState().robot
        if (r.stopped || r.fault) store.releaseStop()
        else store.emergencyStop()
        return
      }
      const k = e.key.toLowerCase()
      if (k.length === 1 && 'wasdqe'.includes(k)) {
        e.preventDefault()
        if (approvalOpen()) return
        if (!held.has(k)) {
          held.add(k)
          applyKey(k) // immediate response, then the interval keeps it going
        }
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') e.preventDefault()
      held.delete(e.key.toLowerCase())
    }
    const onBlur = () => held.clear()

    const id = setInterval(() => {
      if (approvalOpen()) return
      held.forEach(applyKey)
    }, 100)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      clearInterval(id)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])
}

