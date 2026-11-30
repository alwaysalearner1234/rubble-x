// Pure safety rules. The simulation is not a certified safety system.
import type { ActionTarget, ApprovalKind, FieldAction, MissionState, RobotState } from '../types/rubblex'
import { distToDebris, remainingDebris } from './worldQueries'

/** Deterministic stop: always stopped, velocity always exactly 0. */
export function applyEmergencyStop(robot: RobotState): RobotState {
  return { ...robot, stopped: true, velocity: 0 }
}

/** True when the robot is allowed to translate or turn. */
export function canMove(robot: RobotState): boolean {
  return robot.deployed && !robot.stopped && !robot.fault && robot.operatingMode !== 'TRANSFORMING'
}

/** True when the robot may operate sensors, pods or mode changes at all. */
export function isOperational(robot: RobotState): boolean {
  return robot.deployed && !robot.stopped && !robot.fault
}

export function isHexapodMode(robot: RobotState): boolean {
  return robot.operatingMode === 'CRAWLING' || robot.operatingMode === 'ADAPTIVE'
}

export interface Gate {
  ok: boolean
  reason: string
}

const OK: Gate = { ok: true, reason: '' }

/** Maximum gap between the robot centre and the nearest edge of the debris, in simulated metres. */
export const GRIPPER_REACH_M = 1.5
/** Maximum distance between the robot centre and the drop-off point, in simulated metres. */
export const DROP_RANGE_M = 1.5

/** The action that is approved or under way, if any. At most one runs at a time. */
export function activeAction(s: MissionState): FieldAction | null {
  return s.actions.find(a => a.status === 'APPROVED' || a.status === 'ATTEMPTED') ?? null
}

/** Target chosen by the operator. Null when nothing valid is selected, including structural items. */
export function selectedTarget(s: MissionState, kind: ApprovalKind): ActionTarget | null {
  if (kind === 'DEBRIS_CLEARANCE') {
    const d = remainingDebris(s.clearedDebrisIds).find(x => x.id === s.selectedDebrisId)
    return d ? { kind, id: d.id, label: d.label, position: d.position } : null
  }
  const sv = s.survivors.find(x => x.id === s.selectedDropPointId)
  return sv ? { kind, id: sv.id, label: 'Marked survivor signal', position: sv.position } : null
}

/** Distance used by the range check. Infinity when a debris target no longer exists. */
export function distanceToTarget(s: MissionState, target: ActionTarget): number {
  const { x, z } = s.robot.position
  if (target.kind === 'DEBRIS_CLEARANCE') {
    const d = remainingDebris(s.clearedDebrisIds).find(p => p.id === target.id)
    return d ? distToDebris(x, z, d) : Infinity
  }
  return Math.hypot(x - target.position[0], z - target.position[2])
}

function readinessGate(s: MissionState, kind: ApprovalKind): Gate {
  const r = s.robot
  if (kind === 'FIRST_AID_DELIVERY') {
    if (!s.medicalReachback.unlocked) return { ok: false, reason: 'Medical Reachback is locked until simulated confidence reaches 50%.' }
    if (s.medicalReachback.suppliesDelivered) return { ok: false, reason: 'First-aid supplies were already delivered.' }
  }
  if (!isOperational(r)) return { ok: false, reason: 'Robot must be deployed, not stopped and fault-free.' }
  if (!isHexapodMode(r)) return { ok: false, reason: 'Return to CRAWLING or ADAPTIVE mode first.' }
  if (kind === 'DEBRIS_CLEARANCE' && s.moduleBay.docked !== 'DEBRIS_GRIPPER_POD') return { ok: false, reason: 'Dock the DEBRIS GRIPPER POD first.' }
  if (kind === 'FIRST_AID_DELIVERY' && s.moduleBay.docked !== 'MEDICAL_POD') return { ok: false, reason: 'Dock the MEDICAL POD first.' }
  return OK
}

/** Everything that must hold for this exact target. Checked on request, on approval, and throughout the attempt. */
export function canExecute(s: MissionState, target: ActionTarget): Gate {
  const ready = readinessGate(s, target.kind)
  if (!ready.ok) return ready
  const distance = distanceToTarget(s, target)
  if (target.kind === 'DEBRIS_CLEARANCE') {
    if (distance === Infinity) return { ok: false, reason: `${target.id} is not a loose debris object in the area.` }
    // Written so that a NaN distance is refused.
    if (!(distance <= GRIPPER_REACH_M)) return { ok: false, reason: `${target.id} is ${distance.toFixed(1)} m away. Gripper reach is ${GRIPPER_REACH_M} m.` }
    return OK
  }
  if (!s.survivors.some(sv => sv.id === target.id)) return { ok: false, reason: 'The drop-off point is no longer marked.' }
  if (!(distance <= DROP_RANGE_M)) return { ok: false, reason: `Drop-off point is ${distance.toFixed(1)} m away. Move within ${DROP_RANGE_M} m.` }
  return OK
}

function canRequest(s: MissionState, kind: ApprovalKind): Gate {
  if (s.approvalRequest.pending) return { ok: false, reason: 'Another approval is already pending.' }
  if (activeAction(s)) return { ok: false, reason: 'Another action is in progress.' }
  const ready = readinessGate(s, kind)
  if (!ready.ok) return ready
  if (kind === 'DEBRIS_CLEARANCE' && s.robot.gripperExtended) return { ok: false, reason: 'Gripper is already extended. Retract it first.' }
  const target = selectedTarget(s, kind)
  if (!target) {
    return {
      ok: false,
      reason: kind === 'DEBRIS_CLEARANCE'
        ? 'Select a loose debris object first.'
        : s.survivors.length === 0 ? 'Run a sensor scan to mark a drop-off point.' : 'Select a drop-off point first.',
    }
  }
  return canExecute(s, target)
}

export const canRequestDebrisClearance = (s: MissionState): Gate => canRequest(s, 'DEBRIS_CLEARANCE')
export const canRequestFirstAid = (s: MissionState): Gate => canRequest(s, 'FIRST_AID_DELIVERY')

export function canDockModule(s: MissionState): Gate {
  const r = s.robot
  if (!isOperational(r)) return { ok: false, reason: 'Deploy the robot and clear stops or faults first.' }
  if (!isHexapodMode(r)) return { ok: false, reason: 'Pods can only be changed in CRAWLING or ADAPTIVE mode.' }
  if (s.approvalRequest.pending) return { ok: false, reason: 'Resolve the pending approval first.' }
  if (activeAction(s)) return { ok: false, reason: 'Wait for the current action to finish.' }
  return OK
}
