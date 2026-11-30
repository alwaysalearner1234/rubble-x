// ============================================================
// RUBBLE-X — central mission store (framework-free)
// Every value is SIMULATED. No real robot, sensor or patient.
// ============================================================
import type {
  ApprovalKind, ApprovalRecord, FaultTrigger, MedicalReachback, MissionEvent, MissionPhase,
  MissionReport, MissionState, ModulePod, OperatingMode, RobotState, SurvivorSignal,
} from '../types/rubblex'
import { SPAWN_POSITION, SURVIVOR_BEACONS } from './worldConfig'
import { MODE_SPEED, TURN_RATE, advanceTransformation, bodyModeFor, clamp } from './robotMode'
import {
  applyEmergencyStop, canDockModule, canMove, canRequestDebrisClearance, canRequestFirstAid,
  isHexapodMode, isOperational,
} from './safety'
import { collidesWithObstacle, inHazard } from './worldQueries'
import {
  ELEVATED_CONFIDENCE_PCT, SIGNAL_CONFIDENCE_PCT, computeSensorBundle, computeSurvivorConfidence, idleSensors,
} from '../sensors/sensorModel'
import { buildIntelligence } from '../sensors/intelligence'
import { buildMissionReport } from './report'

type Listener = (state: MissionState) => void
export type MoveDir = 'forward' | 'backward' | 'strafeLeft' | 'strafeRight'

const MAX_EVENTS = 80
const SENSE_INTERVAL_MS = 1000
const VELOCITY_HOLD_MS = 250

function makeRobot(): RobotState {
  return {
    position: { x: SPAWN_POSITION[0], y: SPAWN_POSITION[1], z: SPAWN_POSITION[2], heading: 0 },
    operatingMode: 'CRAWLING',
    transformationProgress: 0,
    transformTarget: null,
    velocity: 0,
    deployed: false,
    stopped: false,
    fault: null,
    battery: 98,
    linkQuality: 100,
    distanceTravelled: 0,
    exploredCells: new Set(),
    pathHistory: [[SPAWN_POSITION[0], SPAWN_POSITION[1], SPAWN_POSITION[2]]],
    gripperExtended: false,
  }
}

function makeMedical(): MedicalReachback {
  return {
    unlocked: false,
    doctorRelayActive: false,
    doctorRelayConnectedAt: null,
    suppliesDelivered: false,
    patientAssessment: {
      postureStatus: '—',
      responsiveness: '—',
      thermalReading: '—',
      respiratoryRate: '—',
      generatedAt: null,
    },
  }
}

export function initialState(now = Date.now()): MissionState {
  return {
    robot: makeRobot(),
    sensors: idleSensors(now),
    ai: {
      survivorConfidence: 0,
      recommendedMode: 'CRAWLING',
      recommendedRoute: 'No route computed yet.',
      hazardSummary: 'No hazards flagged.',
      hazardLevel: 'LOW',
      evidenceTags: [],
      lastUpdated: now,
    },
    survivors: [],
    events: [{ id: 'init', timestamp: now, message: 'System ready (simulation). Awaiting deployment.', level: 'info' }],
    missionPhase: 'STANDBY',
    missionProgress: 0,
    approvalRequest: { pending: false, kind: null, description: '' },
    approvalLog: [],
    moduleBay: { docked: 'DETACHED', dockingAt: null },
    medicalReachback: makeMedical(),
    deploymentStartedAt: null,
    debrisClearedCount: 0,
    modeHistory: [],
    podHistory: [],
    medicalActions: [],
    tick: 0,
  }
}

let evCounter = 0
function withEvent(events: MissionEvent[], message: string, level: MissionEvent['level'], now = Date.now()): MissionEvent[] {
  evCounter += 1
  return [{ id: `ev-${now}-${evCounter}`, timestamp: now, message, level }, ...events].slice(0, MAX_EVENTS)
}

let recCounter = 0
function makeRecord(kind: ApprovalKind, action: string, approved: boolean, note: string, now = Date.now()): ApprovalRecord {
  recCounter += 1
  return { id: `apr-${now}-${recCounter}`, timestamp: now, kind, action, approved, note }
}

const ACTION_LABEL: Record<ApprovalKind, string> = {
  DEBRIS_CLEARANCE: 'Loose, non-structural debris clearance (DEBRIS GRIPPER POD)',
  FIRST_AID_DELIVERY: 'First-aid supply delivery (MEDICAL POD)',
}

function phaseFor(s: MissionState): MissionPhase {
  if (s.robot.fault) return 'FAULT'
  if (s.robot.stopped) return 'STOPPED'
  if (!s.robot.deployed) return 'STANDBY'
  return s.survivors.length > 0 ? 'ALERT' : 'DEPLOYED'
}

const iso = (now: number) => new Date(now).toISOString()

export class MissionStore {
  private state: MissionState = initialState()
  private listeners: Listener[] = []
  private timer: ReturnType<typeof setInterval> | null = null
  private lastTickAt = 0
  private lastMoveAt = 0
  private lastSenseAt = 0
  private lastBlockedLogAt = 0

  getState(): MissionState {
    return this.state
  }

  subscribe(fn: Listener): () => void {
    this.listeners.push(fn)
    return () => {
      this.listeners = this.listeners.filter(l => l !== fn)
    }
  }

  // ── internals ────────────────────────────────────────────

  /** Recompute sensors, advisory text, link and the medical unlock from the robot position. */
  private derive(s: MissionState, now: number): MissionState {
    if (!s.robot.deployed) return { ...s, missionPhase: phaseFor(s) }
    const commsLost = s.robot.fault === 'COMMS_LOSS'
    const { sensors, inputs } = computeSensorBundle(s.robot.position, now, { commsLost })
    const confidence = computeSurvivorConfidence(inputs)
    const ai = buildIntelligence(sensors, confidence, s.robot.operatingMode, now)

    const fromSpawn = Math.hypot(s.robot.position.x - SPAWN_POSITION[0], s.robot.position.z - SPAWN_POSITION[2])
    const linkQuality = commsLost ? 0 : Math.round(clamp(100 - fromSpawn * 2.2, 20, 100))

    let medical = s.medicalReachback
    let events = s.events
    if (!medical.unlocked && confidence >= ELEVATED_CONFIDENCE_PCT) {
      medical = {
        ...medical,
        unlocked: true,
        patientAssessment: makeAssessment(confidence, now),
      }
      events = withEvent(events, `Medical Reachback unlocked (simulated confidence ${confidence}%).`, 'warn', now)
    }
    const next: MissionState = {
      ...s,
      robot: { ...s.robot, linkQuality },
      sensors,
      ai,
      medicalReachback: medical,
      events,
    }
    return { ...next, missionPhase: phaseFor(next) }
  }

  private commit(next: MissionState, now = Date.now()): void {
    this.lastSenseAt = now
    this.state = { ...this.derive(next, now), tick: this.state.tick + 1 }
    const snapshot = this.state
    this.listeners.forEach(l => l(snapshot))
  }

  /** Stop the robot and auto-reject any pending approval. Used by E-stop and faults. */
  private haltAndCancelApproval(s: MissionState, reason: string, now: number): MissionState {
    let next: MissionState = { ...s, robot: applyEmergencyStop(s.robot) }
    if (s.approvalRequest.pending && s.approvalRequest.kind) {
      const kind = s.approvalRequest.kind
      next = {
        ...next,
        approvalRequest: { pending: false, kind: null, description: '' },
        approvalLog: [makeRecord(kind, ACTION_LABEL[kind], false, `Auto-rejected: ${reason}`, now), ...s.approvalLog],
      }
    }
    return next
  }

  // ── clock ────────────────────────────────────────────────

  startClock(intervalMs = 50): void {
    if (this.timer) return
    this.lastTickAt = Date.now()
    this.timer = setInterval(() => {
      const now = Date.now()
      this.tick(Math.min(now - this.lastTickAt, 200), now)
      this.lastTickAt = now
    }, intervalMs)
  }

  stopClock(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** Advance time-based state. Public so tests can drive time deterministically. */
  tick(dtMs: number, now = Date.now()): void {
    const s = this.state
    let robot = s.robot
    let events = s.events
    let modeHistory = s.modeHistory
    let changed = false

    if (robot.velocity !== 0 && now - this.lastMoveAt > VELOCITY_HOLD_MS) {
      robot = { ...robot, velocity: 0 }
      changed = true
    }

    if (isOperational(robot) && robot.transformTarget !== null) {
      const target = robot.transformTarget
      const progress = advanceTransformation(robot.transformationProgress, target, dtMs)
      if (progress !== robot.transformationProgress) {
        robot = { ...robot, transformationProgress: progress }
        changed = true
      }
      if (progress === target) {
        const mode: OperatingMode = target === 100 ? 'SPHERICAL' : 'CRAWLING'
        robot = { ...robot, operatingMode: mode, transformTarget: null, velocity: 0 }
        events = withEvent(events, target === 100 ? 'Transformation complete: SPHERICAL mode locked.' : 'Unfold complete: CRAWLING mode.', 'success', now)
        modeHistory = [...modeHistory, `${iso(now)} → ${mode}`]
        changed = true
      }
    }

    if (robot.deployed && now - this.lastSenseAt >= SENSE_INTERVAL_MS) changed = true

    if (changed) this.commit({ ...s, robot, events, modeHistory }, now)
  }

  // ── mission lifecycle ────────────────────────────────────

  deploy(): void {
    const s = this.state
    if (s.robot.deployed) return
    const now = Date.now()
    this.commit({
      ...s,
      robot: { ...s.robot, deployed: true, velocity: 0 },
      deploymentStartedAt: now,
      modeHistory: [...s.modeHistory, `${iso(now)} → CRAWLING (deployed)`],
      events: withEvent(s.events, 'Robot deployed into the simulated environment.', 'success', now),
    }, now)
  }

  reset(): void {
    const now = Date.now()
    this.lastMoveAt = 0
    this.lastBlockedLogAt = 0
    this.state = initialState(now)
    this.lastSenseAt = now
    const snapshot = this.state
    this.listeners.forEach(l => l(snapshot))
  }

  /** Load a scenario patch. For tests and demos only. */
  hydrate(patch: Partial<MissionState>): void {
    this.commit({ ...this.state, ...patch })
  }

  // ── movement ─────────────────────────────────────────────

  /** Move for `dt` seconds at the current mode speed. */
  move(dir: MoveDir, dt = 0.1): void {
    const s = this.state
    const r = s.robot
    if (!canMove(r)) return
    const now = Date.now()
    const speed = MODE_SPEED[r.operatingMode]
    const step = speed * clamp(dt, 0, 2)
    if (step <= 0) return
    const { x, y, z, heading } = r.position
    let nx = x
    let nz = z
    if (dir === 'forward') { nx += Math.sin(heading) * step; nz -= Math.cos(heading) * step }
    if (dir === 'backward') { nx -= Math.sin(heading) * step; nz += Math.cos(heading) * step }
    if (dir === 'strafeRight') { nx += Math.cos(heading) * step; nz += Math.sin(heading) * step }
    if (dir === 'strafeLeft') { nx -= Math.cos(heading) * step; nz -= Math.sin(heading) * step }
    nx = clamp(nx, -11.5, 11.5)
    nz = clamp(nz, -11.5, 11.5)

    if (collidesWithObstacle(nx, nz, bodyModeFor(r.operatingMode))) {
      let events = s.events
      if (now - this.lastBlockedLogAt > 1500) {
        events = withEvent(events, 'Obstacle detected. Route blocked.', 'warn', now)
        this.lastBlockedLogAt = now
      }
      this.commit({ ...s, robot: { ...r, velocity: 0 }, events }, now)
      return
    }

    const dist = Math.hypot(nx - x, nz - z)
    const cells = new Set(r.exploredCells)
    cells.add(`${Math.floor(nx / 2)},${Math.floor(nz / 2)}`)
    const robot: RobotState = {
      ...r,
      position: { x: nx, y, z: nz, heading },
      velocity: speed,
      battery: Math.max(0, r.battery - dist * 0.15),
      distanceTravelled: r.distanceTravelled + dist,
      exploredCells: cells,
      pathHistory: [...r.pathHistory, [nx, y, nz] as [number, number, number]].slice(-300),
    }
    let events = s.events
    if (inHazard(nx, nz) && !inHazard(x, z)) {
      events = withEvent(events, 'Entered hazard zone. Structural instability reported (simulated).', 'warn', now)
    }
    this.lastMoveAt = now
    this.commit({ ...s, robot, events, missionProgress: Math.min(100, Math.round((cells.size / 60) * 100)) }, now)
  }

  /** Turn for `dt` seconds. */
  rotate(dir: 'cw' | 'ccw', dt = 0.1): void {
    const s = this.state
    if (!canMove(s.robot)) return
    const now = Date.now()
    const delta = (dir === 'cw' ? 1 : -1) * TURN_RATE * clamp(dt, 0, 2)
    this.lastMoveAt = now
    this.commit({
      ...s,
      robot: {
        ...s.robot,
        velocity: MODE_SPEED[s.robot.operatingMode] * 0.5,
        position: { ...s.robot.position, heading: s.robot.position.heading + delta },
      },
    }, now)
  }

  // ── operating modes and transformation ───────────────────

  private setMode(mode: 'CRAWLING' | 'ADAPTIVE'): void {
    const s = this.state
    const now = Date.now()
    if (!isOperational(s.robot) || !isHexapodMode(s.robot) || s.robot.operatingMode === mode) return
    this.commit({
      ...s,
      robot: { ...s.robot, operatingMode: mode, velocity: 0 },
      modeHistory: [...s.modeHistory, `${iso(now)} → ${mode}`],
      events: withEvent(s.events, `Operating mode: ${mode}.`, 'info', now),
    }, now)
  }

  /** Begin, or reverse, the hexapod/sphere transformation. */
  startTransform(): void {
    const s = this.state
    const r = s.robot
    const now = Date.now()
    if (!isOperational(r)) return
    if (r.operatingMode === 'TRANSFORMING') {
      const target = r.transformTarget === 100 ? 0 : 100
      this.commit({
        ...s,
        robot: { ...r, transformTarget: target },
        events: withEvent(s.events, target === 0 ? 'Transformation reversed: unfolding.' : 'Transformation resumed: folding.', 'info', now),
      }, now)
      return
    }
    if (r.operatingMode === 'SPHERICAL') {
      this.commit({
        ...s,
        robot: { ...r, operatingMode: 'TRANSFORMING', transformTarget: 0, velocity: 0 },
        modeHistory: [...s.modeHistory, `${iso(now)} → TRANSFORMING (unfold)`],
        events: withEvent(s.events, 'Unfolding to hexapod.', 'info', now),
      }, now)
      return
    }
    if (s.moduleBay.docked !== 'DETACHED') {
      this.commit({ ...s, events: withEvent(s.events, 'Detach the mission pod before transforming to sphere.', 'warn', now) }, now)
      return
    }
    this.commit({
      ...s,
      robot: { ...r, operatingMode: 'TRANSFORMING', transformTarget: 100, velocity: 0, gripperExtended: false },
      modeHistory: [...s.modeHistory, `${iso(now)} → TRANSFORMING (fold)`],
      events: withEvent(s.events, 'Transforming to sphere.', 'info', now),
    }, now)
  }

  /** Mode button handler. */
  requestMode(mode: OperatingMode): void {
    const r = this.state.robot
    const cur = r.operatingMode
    if (mode === cur) return
    if (mode === 'CRAWLING' || mode === 'ADAPTIVE') {
      if (cur === 'CRAWLING' || cur === 'ADAPTIVE') this.setMode(mode)
      else if (cur === 'SPHERICAL' || (cur === 'TRANSFORMING' && r.transformTarget === 100)) this.startTransform()
      return
    }
    if (mode === 'SPHERICAL') {
      if (cur === 'CRAWLING' || cur === 'ADAPTIVE' || (cur === 'TRANSFORMING' && r.transformTarget === 0)) this.startTransform()
      return
    }
    this.startTransform() // TRANSFORMING button toggles the transform
  }

  // ── sensing ──────────────────────────────────────────────

  scan(): void {
    const s = this.state
    const r = s.robot
    const now = Date.now()
    if (!isOperational(r) || !isHexapodMode(r)) {
      this.commit({ ...s, events: withEvent(s.events, 'Scan unavailable: unfold the robot and clear stops or faults.', 'warn', now) }, now)
      return
    }
    const confidence = s.ai.survivorConfidence
    const thermal = typeof s.sensors.thermal.value === 'number' ? s.sensors.thermal.value : NaN
    const acoustic = typeof s.sensors.acoustic.value === 'number' ? s.sensors.acoustic.value : NaN
    let survivors = s.survivors
    if (confidence >= SIGNAL_CONFIDENCE_PCT) {
      const sv: SurvivorSignal = {
        id: 'survivor-1',
        position: SURVIVOR_BEACONS[0].position,
        confidence,
        thermalEvidence: thermal >= 30,
        acousticEvidence: acoustic >= 50,
        confirmedByOperator: s.survivors[0]?.confirmedByOperator ?? false,
        markedAt: s.survivors[0]?.markedAt ?? now,
      }
      survivors = [sv]
    }
    const tags = s.ai.evidenceTags.join(', ') || 'no strong signatures'
    this.commit({
      ...s,
      survivors,
      medicalReachback: confidence >= ELEVATED_CONFIDENCE_PCT
        ? { ...s.medicalReachback, patientAssessment: makeAssessment(confidence, now) }
        : s.medicalReachback,
      events: withEvent(s.events, `Scan complete. Simulated confidence ${confidence}% (${tags}).`, confidence >= SIGNAL_CONFIDENCE_PCT ? 'warn' : 'info', now),
    }, now)
  }

  // ── magnetic module bay ──────────────────────────────────

  dockModule(pod: ModulePod): void {
    const s = this.state
    const now = Date.now()
    const gate = canDockModule(s)
    if (!gate.ok) {
      this.commit({ ...s, events: withEvent(s.events, `Module bay locked: ${gate.reason}`, 'warn', now) }, now)
      return
    }
    if (s.moduleBay.docked === pod) return
    const label = pod === 'DETACHED' ? 'Pod detached' : `${pod.replace(/_/g, ' ')} docked`
    this.commit({
      ...s,
      moduleBay: { docked: pod, dockingAt: now },
      robot: pod === 'DEBRIS_GRIPPER_POD' ? s.robot : { ...s.robot, gripperExtended: false },
      podHistory: [...s.podHistory, `${iso(now)} → ${label}`],
      events: withEvent(s.events, `Module bay: ${label}.`, 'info', now),
    }, now)
  }

  // ── human-in-the-loop approvals ──────────────────────────

  requestDebrisClearance(): void {
    const s = this.state
    const now = Date.now()
    const gate = canRequestDebrisClearance(s)
    if (!gate.ok) {
      this.commit({ ...s, events: withEvent(s.events, `Debris clearance unavailable: ${gate.reason}`, 'warn', now) }, now)
      return
    }
    this.commit({
      ...s,
      approvalRequest: {
        pending: true,
        kind: 'DEBRIS_CLEARANCE',
        description: 'Extend the gripper to clear LOOSE, NON-STRUCTURAL debris only. The robot must not lift or move load-bearing or structural elements.',
      },
      events: withEvent(s.events, 'Awaiting operator approval: loose debris clearance.', 'warn', now),
    }, now)
  }

  requestFirstAid(): void {
    const s = this.state
    const now = Date.now()
    const gate = canRequestFirstAid(s)
    if (!gate.ok) {
      this.commit({ ...s, events: withEvent(s.events, `First-aid delivery unavailable: ${gate.reason}`, 'warn', now) }, now)
      return
    }
    this.commit({
      ...s,
      approvalRequest: {
        pending: true,
        kind: 'FIRST_AID_DELIVERY',
        description: 'Deploy a first-aid kit from the MEDICAL POD at the survivor location. First-aid supplies only. No surgical action and no diagnosis.',
      },
      events: withEvent(s.events, 'Awaiting operator approval: first-aid supply delivery.', 'warn', now),
    }, now)
  }

  /** The only path that executes a gated action. Does nothing when no request is pending. */
  confirmApproval(approved: boolean): void {
    const s = this.state
    const req = s.approvalRequest
    if (!req.pending || !req.kind) return
    const now = Date.now()
    const kind = req.kind
    const cleared = { pending: false, kind: null, description: '' } as const

    if (!approved) {
      this.commit({
        ...s,
        approvalRequest: cleared,
        approvalLog: [makeRecord(kind, ACTION_LABEL[kind], false, 'Operator rejected', now), ...s.approvalLog],
        events: withEvent(s.events, `Operator rejected: ${ACTION_LABEL[kind]}.`, 'info', now),
      }, now)
      return
    }

    const gate = kind === 'DEBRIS_CLEARANCE'
      ? canRequestDebrisClearance({ ...s, approvalRequest: cleared })
      : canRequestFirstAid({ ...s, approvalRequest: cleared })
    if (!gate.ok) {
      this.commit({
        ...s,
        approvalRequest: cleared,
        approvalLog: [makeRecord(kind, ACTION_LABEL[kind], false, `Voided on approval: ${gate.reason}`, now), ...s.approvalLog],
        events: withEvent(s.events, `Approval voided: ${gate.reason}`, 'warn', now),
      }, now)
      return
    }

    const record = makeRecord(kind, ACTION_LABEL[kind], true, 'Operator approved', now)
    if (kind === 'DEBRIS_CLEARANCE') {
      this.commit({
        ...s,
        approvalRequest: cleared,
        approvalLog: [record, ...s.approvalLog],
        robot: { ...s.robot, gripperExtended: true },
        debrisClearedCount: s.debrisClearedCount + 1,
        events: withEvent(s.events, 'Approved: loose debris cleared (simulated).', 'success', now),
      }, now)
    } else {
      this.commit({
        ...s,
        approvalRequest: cleared,
        approvalLog: [record, ...s.approvalLog],
        medicalReachback: { ...s.medicalReachback, suppliesDelivered: true },
        medicalActions: [...s.medicalActions, `${iso(now)} First-aid kit delivered (simulated)`],
        events: withEvent(s.events, 'Approved: first-aid supplies delivered (simulated).', 'success', now),
      }, now)
    }
  }

  retractGripper(): void {
    const s = this.state
    if (!s.robot.gripperExtended) return
    const now = Date.now()
    this.commit({
      ...s,
      robot: { ...s.robot, gripperExtended: false },
      events: withEvent(s.events, 'Gripper retracted.', 'info', now),
    }, now)
  }

  // ── medical reachback ────────────────────────────────────

  toggleDoctorRelay(): void {
    const s = this.state
    const mr = s.medicalReachback
    const now = Date.now()
    if (!mr.unlocked) return
    if (!mr.doctorRelayActive && s.robot.fault === 'COMMS_LOSS') {
      this.commit({ ...s, events: withEvent(s.events, 'Doctor relay unavailable: communications lost.', 'warn', now) }, now)
      return
    }
    const active = !mr.doctorRelayActive
    this.commit({
      ...s,
      medicalReachback: {
        ...mr,
        doctorRelayActive: active,
        doctorRelayConnectedAt: active ? now : mr.doctorRelayConnectedAt,
      },
      medicalActions: [...s.medicalActions, `${iso(now)} Doctor relay ${active ? 'connected' : 'disconnected'} (simulated)`],
      events: withEvent(s.events, active ? 'Remote medical professional relay connected (simulated).' : 'Doctor relay disconnected.', active ? 'success' : 'info', now),
    }, now)
  }

  // ── safety ───────────────────────────────────────────────

  emergencyStop(): void {
    const s = this.state
    if (s.robot.stopped && !s.approvalRequest.pending) return
    const now = Date.now()
    const next = this.haltAndCancelApproval(s, 'emergency stop', now)
    this.commit({ ...next, events: withEvent(next.events, 'EMERGENCY STOP. Robot halted (simulation).', 'danger', now) }, now)
  }

  releaseStop(): void {
    const s = this.state
    if (!s.robot.stopped && !s.robot.fault) return
    const now = Date.now()
    this.commit({
      ...s,
      robot: { ...s.robot, stopped: false, fault: null, velocity: 0 },
      events: withEvent(s.events, 'Emergency stop released.', 'info', now),
    }, now)
  }

  triggerFault(fault: FaultTrigger): void {
    const s = this.state
    if (s.robot.fault) return
    const now = Date.now()
    const halted = this.haltAndCancelApproval(s, fault.toLowerCase().replace('_', ' '), now)
    const mr = halted.medicalReachback
    const relayDropped = fault === 'COMMS_LOSS' && mr.doctorRelayActive
    this.commit({
      ...halted,
      robot: { ...halted.robot, fault },
      medicalReachback: relayDropped ? { ...mr, doctorRelayActive: false } : mr,
      medicalActions: relayDropped ? [...halted.medicalActions, `${iso(now)} Doctor relay dropped (comms loss)`] : halted.medicalActions,
      events: withEvent(halted.events, `FAULT: ${fault.replace('_', ' ')} (simulated).`, 'danger', now),
    }, now)
  }

  // ── reporting ────────────────────────────────────────────

  generateReport(now = Date.now()): MissionReport {
    return buildMissionReport(this.state, now)
  }
}

function makeAssessment(confidence: number, now: number) {
  return {
    postureStatus: 'Supine, little movement (SIM)',
    responsiveness: 'No response to voice (SIM)',
    thermalReading: `${(35.5 + confidence / 100 * 1.5).toFixed(1)} °C (SIM)`,
    respiratoryRate: `${Math.round(10 + confidence / 100 * 8)} /min (SIM)`,
    generatedAt: now,
  }
}

export const store = new MissionStore()
