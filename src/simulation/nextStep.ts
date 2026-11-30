// Rule-based guidance for the status bar. It never acts on its own and uses the
// same gates as the buttons, so the two always agree.
import type { MissionState } from '../types/rubblex'
import { activeAction, canRequestFirstAid } from './safety'
import { survivorStatus } from './survivorStatus'

export interface NextStep {
  tone: 'info' | 'warning' | 'critical' | 'nominal'
  title: string
  detail: string
  /** Set only for low-risk actions that can be started from the status bar. */
  action: 'DEPLOY' | 'SCAN' | null
}

export function nextStep(s: MissionState): NextStep {
  const r = s.robot
  const step = (tone: NextStep['tone'], title: string, detail: string, action: NextStep['action'] = null): NextStep =>
    ({ tone, title, detail, action })

  if (r.fault === 'COMMS_LOSS') return step('critical', 'Restore the link', 'Readings are last known. Clear the fault to resume live data.')
  if (r.fault) return step('critical', 'Clear the motor fault', 'The robot is halted until the fault is cleared.')
  if (r.stopped) return step('critical', 'Robot stopped', 'Check the situation, then release the emergency stop when ready.')
  if (!r.deployed) return step('info', 'Deploy the robot', 'Start the simulated mission from the launch pad.', 'DEPLOY')
  if (s.approvalRequest.pending) return step('warning', 'Review the approval', 'Nothing happens until you approve or reject it.')

  const action = activeAction(s)
  if (action) return step('warning', 'Stay in range', `Action in progress on ${action.target.id}. Moving out of range makes it fail.`)
  if (r.operatingMode === 'TRANSFORMING') return step('info', 'Wait for the transformation', 'The robot cannot move until it finishes.')
  if (r.operatingMode === 'SPHERICAL') return step('info', 'Unfold to continue', 'Scans and mission pods need CRAWLING or ADAPTIVE mode.')
  if (r.gripperExtended) return step('warning', 'Retract the gripper', 'Retract it before starting another clearance.')

  const signal = survivorStatus(s)
  if (signal.level === 'NONE') return step('info', 'Search for a signal', 'Drive through the area and watch survivor confidence.')
  if (signal.level === 'UNCONFIRMED') return step('warning', 'Scan to mark the signal', signal.detail, 'SCAN')
  if (s.medicalReachback.suppliesDelivered) return step('nominal', 'Delivery completed', 'Continue the search or generate the mission report.')

  const gate = canRequestFirstAid(s)
  return gate.ok
    ? step('warning', 'Ready to request first aid', 'The drop-off point is in range. Use Medical Reachback to request approval.')
    : step('info', 'Prepare first-aid delivery', gate.reason)
}
