// ============================================================
// RUBBLE-X — shared state contracts
// All sensor, telemetry, medical and AI values are SIMULATED.
// ============================================================

export type OperatingMode = 'CRAWLING' | 'ADAPTIVE' | 'TRANSFORMING' | 'SPHERICAL'

/** Collision footprint profile derived from the operating mode. */
export type BodyMode = 'EXPLORATION' | 'COMPACT'

export type FaultType = 'MOTOR_FAULT' | 'COMMS_LOSS' | null
export type FaultTrigger = 'MOTOR_FAULT' | 'COMMS_LOSS'

export type ModulePod = 'DETACHED' | 'MEDICAL_POD' | 'DEBRIS_GRIPPER_POD'

export type ApprovalKind = 'DEBRIS_CLEARANCE' | 'FIRST_AID_DELIVERY'

/** The one thing an approval applies to. It is fixed when the request is made. */
export interface ActionTarget {
  kind: ApprovalKind
  /** Loose-debris id, or the id of the marked survivor signal used as the drop-off point. */
  id: string
  label: string
  position: [number, number, number]
}

/**
 * APPROVED is a human decision, ATTEMPTED means the robot started, and COMPLETED means
 * the checks still passed at the end. CANCELLED means it was never approved or was voided.
 */
export type ActionStatus =
  | 'REQUESTED' | 'REJECTED' | 'CANCELLED' | 'APPROVED' | 'ATTEMPTED' | 'COMPLETED' | 'FAILED'

export interface FieldAction {
  id: string
  target: ActionTarget
  status: ActionStatus
  /** Every status reached, oldest first. */
  history: Array<{ status: ActionStatus; at: number; note: string }>
  /** Simulated time spent on the attempt. */
  elapsedMs: number
}

export interface RobotPosition {
  x: number
  y: number
  z: number
  heading: number // radians, positive = clockwise seen from above
}

export interface RobotState {
  position: RobotPosition
  operatingMode: OperatingMode
  /** 0 = hexapod, 100 = sealed sphere. */
  transformationProgress: number
  /** Direction the transform is heading, or null when idle. */
  transformTarget: 0 | 100 | null
  /** Simulated ground speed in m/s. Always 0 when stopped. */
  velocity: number
  deployed: boolean
  stopped: boolean
  fault: FaultType
  battery: number // %, simulated
  linkQuality: number // %, simulated
  distanceTravelled: number // metres, simulated
  exploredCells: Set<string>
  pathHistory: [number, number, number][]
  /** True from the start of a clearance attempt until the gripper is retracted. */
  gripperExtended: boolean
}

/** STALE = last received value, not live. ERROR = no data available. */
export type SensorStatus = 'IDLE' | 'ACTIVE' | 'SIGNAL' | 'PATTERN' | 'WARNING' | 'ERROR' | 'STALE'

export interface SensorReading {
  label: string
  unit: string
  value: number | string
  status: SensorStatus
  simulated: true
  /** When this value was received. Does not advance while the link is down. */
  updatedAt: number
}

export interface SensorBundle {
  optical: SensorReading
  thermal: SensorReading // °C
  acoustic: SensorReading // dB
  co2: SensorReading // ppm
  instability: SensorReading // 0–10
  lidar: SensorReading // m
}

export interface SurvivorSignal {
  id: string
  position: [number, number, number]
  /** 0–100, illustrative. Never a validated probability. */
  confidence: number
  thermalEvidence: boolean
  acousticEvidence: boolean
  confirmedByOperator: boolean
  markedAt: number
}

export type HazardLevel = 'LOW' | 'MODERATE' | 'HIGH'

export interface AIIntelligence {
  /** 0–100, illustrative. */
  survivorConfidence: number
  recommendedMode: OperatingMode
  recommendedRoute: string
  hazardSummary: string
  hazardLevel: HazardLevel
  evidenceTags: string[]
  lastUpdated: number
}

export interface MissionEvent {
  id: string
  timestamp: number
  message: string
  level: 'info' | 'warn' | 'danger' | 'success'
}

export interface ApprovalRequest {
  pending: boolean
  kind: ApprovalKind | null
  description: string
  /** The FieldAction awaiting a decision. It holds the target. */
  actionId: string | null
}

export interface ApprovalRecord {
  id: string
  timestamp: number
  actionId: string
  targetId: string
  kind: ApprovalKind
  action: string
  approved: boolean
  note: string
}

export interface ModuleBay {
  docked: ModulePod
  dockingAt: number | null
}

export interface PatientAssessment {
  postureStatus: string
  responsiveness: string
  thermalReading: string
  respiratoryRate: string
  generatedAt: number | null
}

export interface MedicalReachback {
  unlocked: boolean
  doctorRelayActive: boolean
  doctorRelayConnectedAt: number | null
  /** Set only when a delivery attempt completes at its drop-off point. */
  suppliesDelivered: boolean
  patientAssessment: PatientAssessment
}

export type MissionPhase = 'STANDBY' | 'DEPLOYED' | 'SCANNING' | 'ALERT' | 'STOPPED' | 'FAULT'

export interface MissionState {
  robot: RobotState
  sensors: SensorBundle
  ai: AIIntelligence
  survivors: SurvivorSignal[]
  events: MissionEvent[]
  missionPhase: MissionPhase
  missionProgress: number // 0–100
  approvalRequest: ApprovalRequest
  approvalLog: ApprovalRecord[]
  moduleBay: ModuleBay
  medicalReachback: MedicalReachback
  deploymentStartedAt: number | null
  /** Newest first. */
  actions: FieldAction[]
  selectedDebrisId: string | null
  selectedDropPointId: string | null
  /** Debris actually removed from the world by completed clearances. */
  clearedDebrisIds: string[]
  modeHistory: string[]
  podHistory: string[]
  medicalActions: string[]
  tick: number
}

export interface MissionReport {
  missionId: string
  generatedAt: number
  deploymentStartedAt: number | null
  deploymentDurationSec: number
  distanceTravelledM: number
  areaMappedM2: number
  cellsExplored: number
  missionProgress: number
  modeHistory: string[]
  podHistory: string[]
  survivorSignals: Array<{
    id: string
    confidence: number
    position: [number, number, number]
    thermalEvidence: boolean
    acousticEvidence: boolean
    confirmedByOperator: boolean
  }>
  medicalActions: string[]
  /** Completed clearances only. */
  looseDebrisClearances: number
  fieldActions: FieldAction[]
  approvalAuditLog: ApprovalRecord[]
  disclaimer: string
}
