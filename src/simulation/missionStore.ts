// ============================================================
// RUBBLE-X — central mission store (framework-free)
// Every value is SIMULATED. No real robot, sensor or patient.
// ============================================================
import type {
  ActionStatus, ApprovalKind, ApprovalRecord, ApprovalRequest, FaultTrigger, FieldAction, MedicalReachback, MissionEvent, MissionPhase,
  MissionReport, MissionState, ModulePod, OperatingMode, RobotState, SurvivorSignal,
} from '../types/rubblex'
import { SPAWN_POSITION, SURVIVOR_BEACONS } from './worldConfig'
import { MODE_SPEED, TURN_RATE, advanceTransformation, bodyModeFor, clamp } from './robotMode'
import {
  activeAction, applyEmergencyStop, canDockModule, canExecute, canMove, canRequestDebrisClearance,
  canRequestFirstAid, distanceToTarget, isHexapodMode, isOperational, selectedTarget,
} from './safety'
import {
  MOVE_LIMIT, bearingToSurvivor, cellKey, collidesWithObstacle, explorationPercent, inHazard, remainingDebris,
} from './worldQueries'
import {
  ELEVATED_CONFIDENCE_PCT, SIGNAL_CONFIDENCE_PCT, computeSensorBundle, computeSurvivorConfidence,
  holdSensorsOnCommsLoss, idleSensors,
} from '../sensors/sensorModel'
import { buildIntelligence } from '../sensors/intelligence'
import { buildMissionReport } from './report'

type Listener = (state: MissionState) => void
export type MoveDir = 'forward' | 'backward' | 'strafeLeft' | 'strafeRight'

const MAX_EVENTS = 80
const SENSE_INTERVAL_MS = 1000
const VELOCITY_HOLD_MS = 250
/** Minimum spacing between trail points, and the number kept (well over 100 m). */
const TRAIL_SPACING_M = 0.3
const MAX_TRAIL_POINTS = 600
/** Simulated time for one clearance or delivery attempt. */
export const ACTION_DURATION_MS = 2500
const NO_REQUEST: ApprovalRequest = { pending: false, kind: null, description: '', actionId: null }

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
    approvalRequest: NO_REQUEST,
    approvalLog: [],
    moduleBay: { docked: 'DETACHED', dockingAt: null },
    medicalReachback: makeMedical(),
    deploymentStartedAt: null,
    actions: [],
    selectedDebrisId: null,
    selectedDropPointId: null,
    clearedDebrisIds: [],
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
function makeRecord(action: FieldAction, approved: boolean, note: string, now: number): ApprovalRecord {
  recCounter += 1
  return {
    id: `apr-${now}-${recCounter}`,
    timestamp: now,
    actionId: action.id,
    targetId: action.target.id,
    kind: action.target.kind,
    action: describe(action),
    approved,
    note,
  }
}

const ACTION_LABEL: Record<ApprovalKind, string> = {
  DEBRIS_CLEARANCE: 'Loose, non-structural debris clearance (DEBRIS GRIPPER POD)',
  FIRST_AID_DELIVERY: 'First-aid supply delivery (MEDICAL POD)',
}

const describe = (a: FieldAction) => `${ACTION_LABEL[a.target.kind]}: ${a.target.label} (${a.target.id})`

let actionCounter = 0

/** Move an action to a new status and record it in the action's history. */
function advance(s: MissionState, id: string, status: ActionStatus, note: string, now: number): MissionState {
  return {
    ...s,
    actions: s.actions.map(a => (a.id === id ? { ...a, status, history: [...a.history, { status, at: now, note }] } : a)),
  }
}

function logMedical(s: MissionState, action: FieldAction, text: string, now: number): MissionState {
  if (action.target.kind !== 'FIRST_AID_DELIVERY') return s
  return { ...s, medicalActions: [...s.medicalActions, `${iso(now)} ${text}`] }
}

/** End an approved action without completing it. The approval record is kept. */
function failActive(s: MissionState, reason: string, now: number): MissionState {
  const action = activeAction(s)
  if (!action) return s
  const note = action.status === 'ATTEMPTED' ? `Attempt failed: ${reason}` : `Not attempted: ${reason}`
  const next = logMedical(advance(s, action.id, 'FAILED', note, now), action, `First-aid delivery to ${action.target.id} not completed. ${note} (simulated)`, now)
  return { ...next, events: withEvent(next.events, `NOT COMPLETED: ${describe(action)}. ${note}`, 'danger', now) }
}

/** Start, continue or finish the approved action. Conditions are checked again on every step. */
function stepAction(s: MissionState, dtMs: number, now: number): MissionState {
  const action = activeAction(s)
  if (!action) return s
  const { target } = action
  const gate = canExecute(s, target)
  if (!gate.ok) return failActive(s, gate.reason, now)

  if (action.status === 'APPROVED') {
    const started = logMedical(advance(s, action.id, 'ATTEMPTED', 'Robot started the attempt', now), action, `First-aid delivery to ${target.id} attempted (simulated)`, now)
    return {
      ...started,
      robot: target.kind === 'DEBRIS_CLEARANCE' ? { ...s.robot, gripperExtended: true } : s.robot,
      events: withEvent(started.events, `Attempting: ${describe(action)}.`, 'info', now),
    }
  }

  const elapsedMs = action.elapsedMs + (Number.isFinite(dtMs) ? Math.max(0, dtMs) : 0)
  const progressed: MissionState = { ...s, actions: s.actions.map(a => (a.id === action.id ? { ...a, elapsedMs } : a)) }
  if (elapsedMs < ACTION_DURATION_MS) return progressed

  if (target.kind === 'DEBRIS_CLEARANCE') {
    const note = `${target.id} removed from the simulated area`
    const done = advance(progressed, action.id, 'COMPLETED', note, now)
    return {
      ...done,
      clearedDebrisIds: [...done.clearedDebrisIds, target.id],
      selectedDebrisId: done.selectedDebrisId === target.id ? null : done.selectedDebrisId,
      events: withEvent(done.events, `Completed: ${note}.`, 'success', now),
    }
  }
  const note = `Kit released ${distanceToTarget(s, target).toFixed(1)} m from ${target.id}`
  const done = logMedical(advance(progressed, action.id, 'COMPLETED', note, now), action, `${note}. Delivery completed (simulated)`, now)
  return {
    ...done,
    medicalReachback: { ...done.medicalReachback, suppliesDelivered: true },
    events: withEvent(done.events, `Completed: ${note} (simulated).`, 'success', now),
  }
}

/** Add a trail point. Points close together are merged, so short steps don't use up the limit. */
function extendTrail(trail: RobotState['pathHistory'], point: [number, number, number]): RobotState['pathHistory'] {
  const anchor = trail[trail.length - 2]
  const merge = anchor && Math.hypot(point[0] - anchor[0], point[2] - anchor[2]) < TRAIL_SPACING_M
  return [...(merge ? trail.slice(0, -1) : trail), point].slice(-MAX_TRAIL_POINTS)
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
    const commsLost = s.robot.fault === 'COMMS_LOSS'
    const fromSpawn = Math.hypot(s.robot.position.x - SPAWN_POSITION[0], s.robot.position.z - SPAWN_POSITION[2])
    const linkQuality = commsLost ? 0 : Math.round(clamp(100 - fromSpawn * 2.2, 20, 100))
    const robot = { ...s.robot, linkQuality }
    if (!robot.deployed) return { ...s, robot, missionPhase: phaseFor(s) }
    // No data arrives without a link, so keep the last readings and advice instead of making new ones.
    if (commsLost) return { ...s, robot, sensors: holdSensorsOnCommsLoss(s.sensors), missionPhase: phaseFor(s) }

    const { sensors, inputs } = computeSensorBundle(robot.position, now, s.clearedDebrisIds)
    const confidence = computeSurvivorConfidence(inputs)
    const ai = buildIntelligence(
      sensors, confidence, robot.operatingMode, bearingToSurvivor(robot.position.x, robot.position.z), now,
    )

    let medical = s.medicalReachback
    let events = s.events
    if (!medical.unlocked && confidence >= ELEVATED_CONFIDENCE_PCT) {
      // Being nearby only unlocks the panel. The assessment needs a scan.
      medical = { ...medical, unlocked: true }
      events = withEvent(events, `Medical Reachback unlocked (simulated confidence ${confidence}%).`, 'warn', now)
    }
    const next: MissionState = {
      ...s,
      robot,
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

  /** Stop the robot, cancel any pending approval and fail any action under way. Used by E-stop and faults. */
  private haltAndCancel(s: MissionState, reason: string, now: number): MissionState {
    const next = failActive({ ...s, robot: applyEmergencyStop(s.robot) }, reason, now)
    const action = next.actions.find(a => a.id === next.approvalRequest.actionId)
    if (!next.approvalRequest.pending || !action) return next
    const note = `Auto-rejected: ${reason}`
    return {
      ...advance(next, action.id, 'CANCELLED', note, now),
      approvalRequest: NO_REQUEST,
      approvalLog: [makeRecord(action, false, note, now), ...next.approvalLog],
    }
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

    const base: MissionState = { ...s, robot, events, modeHistory }
    const next = stepAction(base, dtMs, now)
    if (changed || next !== base) this.commit(next, now)
  }

  // ── mission lifecycle ────────────────────────────────────

  deploy(): void {
    const s = this.state
    if (s.robot.deployed) return
    const now = Date.now()
    const exploredCells = new Set([cellKey(s.robot.position.x, s.robot.position.z)])
    this.commit({
      ...s,
      robot: { ...s.robot, deployed: true, velocity: 0, exploredCells },
      missionProgress: explorationPercent(exploredCells.size),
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
    nx = clamp(nx, -MOVE_LIMIT, MOVE_LIMIT)
    nz = clamp(nz, -MOVE_LIMIT, MOVE_LIMIT)

    const dist = Math.hypot(nx - x, nz - z)
    const atEdge = dist < 1e-6
    if (atEdge || collidesWithObstacle(nx, nz, bodyModeFor(r.operatingMode), s.clearedDebrisIds)) {
      let events = s.events
      if (now - this.lastBlockedLogAt > 1500) {
        events = withEvent(events, atEdge ? 'Edge of the simulated area. Route blocked.' : 'Obstacle detected. Route blocked.', 'warn', now)
        this.lastBlockedLogAt = now
      }
      this.commit({ ...s, robot: { ...r, velocity: 0 }, events }, now)
      return
    }

    const cells = new Set(r.exploredCells)
    cells.add(cellKey(nx, nz))
    const robot: RobotState = {
      ...r,
      position: { x: nx, y, z: nz, heading },
      velocity: speed * (dist / step), // slower when sliding along the edge
      battery: Math.max(0, r.battery - dist * 0.15),
      distanceTravelled: r.distanceTravelled + dist,
      exploredCells: cells,
      pathHistory: extendTrail(r.pathHistory, [nx, y, nz]),
    }
    let events = s.events
    if (inHazard(nx, nz) && !inHazard(x, z)) {
      events = withEvent(events, 'Entered hazard zone. Structural instability reported (simulated).', 'warn', now)
    }
    this.lastMoveAt = now
    this.commit({ ...s, robot, events, missionProgress: explorationPercent(cells.size) }, now)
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

  /** Leaving ADAPTIVE makes the body larger. Refuse if it would overlap something and trap the robot. */
  private blockedFromExpanding(now: number): boolean {
    const s = this.state
    const { operatingMode, position } = s.robot
    if (operatingMode !== 'ADAPTIVE') return false
    if (!collidesWithObstacle(position.x, position.z, 'EXPLORATION', s.clearedDebrisIds)) return false
    this.commit({ ...s, events: withEvent(s.events, 'Not enough space to leave ADAPTIVE mode. Move away from the obstacle first.', 'warn', now) }, now)
    return true
  }

  private setMode(mode: 'CRAWLING' | 'ADAPTIVE'): void {
    const s = this.state
    const now = Date.now()
    if (!isOperational(s.robot) || !isHexapodMode(s.robot) || s.robot.operatingMode === mode) return
    if (this.blockedFromExpanding(now)) return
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
    if (this.blockedFromExpanding(now)) return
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
    // Keep the strongest scan. A weaker one from further away must not overwrite its evidence.
    if (confidence >= SIGNAL_CONFIDENCE_PCT && confidence >= (s.survivors[0]?.confidence ?? 0)) {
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

  /** Choose the debris to clear. Anything that is not remaining loose debris, such as a slab, is refused. */
  selectDebris(id: string | null): void {
    const s = this.state
    const now = Date.now()
    if (id !== null && !remainingDebris(s.clearedDebrisIds).some(d => d.id === id)) {
      this.commit({ ...s, events: withEvent(s.events, `Cannot target ${id}: only remaining loose, non-structural debris can be selected.`, 'warn', now) }, now)
      return
    }
    this.commit({ ...s, selectedDebrisId: id }, now)
  }

  /** Choose a scan-marked survivor signal as the drop-off point. */
  selectDropPoint(id: string | null): void {
    const s = this.state
    const now = Date.now()
    if (id !== null && !s.survivors.some(sv => sv.id === id)) {
      this.commit({ ...s, events: withEvent(s.events, `Cannot use ${id} as a drop-off point: it has not been marked by a scan.`, 'warn', now) }, now)
      return
    }
    this.commit({ ...s, selectedDropPointId: id }, now)
  }

  requestDebrisClearance(): void {
    this.request('DEBRIS_CLEARANCE')
  }

  requestFirstAid(): void {
    this.request('FIRST_AID_DELIVERY')
  }

  /** Open an approval for the selected target. Later selection changes do not affect it. */
  private request(kind: ApprovalKind): void {
    const s = this.state
    const now = Date.now()
    const debris = kind === 'DEBRIS_CLEARANCE'
    const gate = debris ? canRequestDebrisClearance(s) : canRequestFirstAid(s)
    const target = selectedTarget(s, kind)
    if (!gate.ok || !target) {
      this.commit({ ...s, events: withEvent(s.events, `${debris ? 'Debris clearance' : 'First-aid delivery'} unavailable: ${gate.reason}`, 'warn', now) }, now)
      return
    }
    actionCounter += 1
    const action: FieldAction = {
      id: `act-${now}-${actionCounter}`,
      target,
      status: 'REQUESTED',
      history: [{ status: 'REQUESTED', at: now, note: 'Awaiting operator approval' }],
      elapsedMs: 0,
    }
    this.commit({
      ...s,
      actions: [action, ...s.actions],
      approvalRequest: {
        pending: true,
        kind,
        actionId: action.id,
        description: debris
          ? `Clear ${target.label} (${target.id}) with the gripper. LOOSE, NON-STRUCTURAL debris only. The robot must not lift or move load-bearing or structural elements.`
          : `Release a first-aid kit from the MEDICAL POD at ${target.id}. First-aid supplies only. No surgical action and no diagnosis.`,
      },
      events: withEvent(s.events, `Awaiting operator approval: ${describe(action)}.`, 'warn', now),
    }, now)
  }

  /**
   * Record the operator's decision. Approval only authorises the action. The clock
   * attempts it, and only a finished attempt changes the world.
   */
  confirmApproval(approved: boolean): void {
    const s = this.state
    const action = s.actions.find(a => a.id === s.approvalRequest.actionId)
    if (!s.approvalRequest.pending || !action) return
    const now = Date.now()
    const decide = (status: ActionStatus, ok: boolean, note: string, message: string, level: MissionEvent['level']) =>
      this.commit({
        ...advance(s, action.id, status, note, now),
        approvalRequest: NO_REQUEST,
        approvalLog: [makeRecord(action, ok, note, now), ...s.approvalLog],
        events: withEvent(s.events, message, level, now),
      }, now)

    if (!approved) {
      decide('REJECTED', false, 'Operator rejected', `Operator rejected: ${describe(action)}.`, 'info')
      return
    }
    const gate = canExecute(s, action.target)
    if (!gate.ok) {
      decide('CANCELLED', false, `Voided on approval: ${gate.reason}`, `Approval voided: ${gate.reason}`, 'warn')
      return
    }
    decide('APPROVED', true, 'Operator approved', `Approved, not yet attempted: ${describe(action)}.`, 'info')
  }

  retractGripper(): void {
    const s = this.state
    if (!s.robot.gripperExtended) return
    const now = Date.now()
    if (!isOperational(s.robot)) {
      this.commit({ ...s, events: withEvent(s.events, 'Gripper is held in place. Clear the stop or fault first.', 'warn', now) }, now)
      return
    }
    const clearing = activeAction(s)?.target.kind === 'DEBRIS_CLEARANCE'
    const next = clearing ? failActive(s, 'gripper retracted by operator', now) : s
    this.commit({
      ...next,
      robot: { ...next.robot, gripperExtended: false },
      events: withEvent(next.events, 'Gripper retracted.', 'info', now),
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
    const next = this.haltAndCancel(s, 'emergency stop', now)
    this.commit({ ...next, events: withEvent(next.events, 'EMERGENCY STOP. Robot halted (simulation).', 'danger', now) }, now)
  }

  releaseStop(): void {
    const s = this.state
    if (!s.robot.stopped && !s.robot.fault) return
    const now = Date.now()
    this.commit({
      ...s,
      robot: { ...s.robot, stopped: false, fault: null, velocity: 0 },
      events: withEvent(s.events, s.robot.fault ? `${s.robot.fault.replace('_', ' ')} cleared. Robot released.` : 'Emergency stop released.', 'info', now),
    }, now)
  }

  triggerFault(fault: FaultTrigger): void {
    const s = this.state
    if (s.robot.fault) return
    const now = Date.now()
    const halted = this.haltAndCancel(s, fault.toLowerCase().replace('_', ' '), now)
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
