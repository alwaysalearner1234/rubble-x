// Pure safety rules. The simulation is not a certified safety system.
import type { MissionState, RobotState } from '../types/rubblex'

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

export function canRequestDebrisClearance(s: MissionState): Gate {
  const r = s.robot
  if (s.approvalRequest.pending) return { ok: false, reason: 'Another approval is already pending.' }
  if (!isOperational(r)) return { ok: false, reason: 'Robot must be deployed, not stopped and fault-free.' }
  if (!isHexapodMode(r)) return { ok: false, reason: 'Return to CRAWLING or ADAPTIVE mode first.' }
  if (s.moduleBay.docked !== 'DEBRIS_GRIPPER_POD') return { ok: false, reason: 'Dock the DEBRIS GRIPPER POD first.' }
  if (r.gripperExtended) return { ok: false, reason: 'Gripper is already extended. Retract it first.' }
  return OK
}

export function canRequestFirstAid(s: MissionState): Gate {
  const r = s.robot
  if (s.approvalRequest.pending) return { ok: false, reason: 'Another approval is already pending.' }
  if (!s.medicalReachback.unlocked) return { ok: false, reason: 'Medical Reachback is locked until a survivor is located.' }
  if (s.medicalReachback.suppliesDelivered) return { ok: false, reason: 'First-aid supplies were already delivered.' }
  if (!isOperational(r)) return { ok: false, reason: 'Robot must be deployed, not stopped and fault-free.' }
  if (!isHexapodMode(r)) return { ok: false, reason: 'Return to CRAWLING or ADAPTIVE mode first.' }
  if (s.moduleBay.docked !== 'MEDICAL_POD') return { ok: false, reason: 'Dock the MEDICAL POD first.' }
  return OK
}

export function canDockModule(s: MissionState): Gate {
  const r = s.robot
  if (!isOperational(r)) return { ok: false, reason: 'Deploy the robot and clear stops or faults first.' }
  if (!isHexapodMode(r)) return { ok: false, reason: 'Pods can only be changed in CRAWLING or ADAPTIVE mode.' }
  if (s.approvalRequest.pending) return { ok: false, reason: 'Resolve the pending approval first.' }
  return OK
}
