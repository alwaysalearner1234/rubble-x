// The only source of survivor-signal wording, so panels cannot contradict each other.
import type { MissionState } from '../types/rubblex'
import { SIGNAL_CONFIDENCE_PCT } from '../sensors/sensorModel'

export interface SurvivorStatus {
  level: 'NONE' | 'UNCONFIRMED' | 'MARKED'
  label: string
  detail: string
  /** True when the link is down and confidence is the last known value. */
  stale: boolean
}

/**
 * Live confidence can suggest a signal, but only a scan marks one. Unlocking Medical
 * Reachback does not mean that a survivor has been located.
 */
export function survivorStatus(s: MissionState): SurvivorStatus {
  const stale = s.robot.fault === 'COMMS_LOSS'
  const confidence = s.ai.survivorConfidence
  const now = `${stale ? 'Last known' : 'Current'} confidence at the robot: ${confidence}%.`
  const suffix = stale ? ' · LAST KNOWN' : ''
  const marked = s.survivors[0]
  if (marked) {
    return { level: 'MARKED', label: `SIGNAL MARKED${suffix}`, detail: `Marked by scan at ${marked.confidence}%. ${now}`, stale }
  }
  if (confidence >= SIGNAL_CONFIDENCE_PCT) {
    return { level: 'UNCONFIRMED', label: `UNMARKED SIGNAL${suffix}`, detail: `Not marked yet. ${stale ? 'Restore the link, then run' : 'Run'} a sensor scan to mark it. ${now}`, stale }
  }
  return { level: 'NONE', label: stale ? 'NO LIVE DATA' : 'NO SIGNAL', detail: `No signal marked. ${now}`, stale }
}
