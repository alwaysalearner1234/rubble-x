// Pure mission-report builders.
import type { ActionStatus, ApprovalKind, FieldAction, MissionReport, MissionState } from '../types/rubblex'

export const REPORT_DISCLAIMER =
  'SIMULATED DATA. This report comes from a software prototype. It does not describe real operations, confirmed survivor detections or validated medical assessments.'

/** How many actions of this kind ever reached each stage. */
export function actionCounts(actions: FieldAction[], kind: ApprovalKind) {
  const reached = (status: ActionStatus) =>
    actions.filter(a => a.target.kind === kind && a.history.some(h => h.status === status)).length
  return { approved: reached('APPROVED'), attempted: reached('ATTEMPTED'), completed: reached('COMPLETED') }
}

export function buildMissionReport(s: MissionState, now: number): MissionReport {
  const durationSec = s.deploymentStartedAt ? Math.max(0, Math.round((now - s.deploymentStartedAt) / 1000)) : 0
  return {
    missionId: 'RX-042',
    generatedAt: now,
    deploymentStartedAt: s.deploymentStartedAt,
    deploymentDurationSec: durationSec,
    distanceTravelledM: +s.robot.distanceTravelled.toFixed(2),
    // One explored cell is a 2 m x 2 m world cell (simulated).
    areaMappedM2: s.robot.exploredCells.size * 4,
    cellsExplored: s.robot.exploredCells.size,
    missionProgress: s.missionProgress,
    modeHistory: [...s.modeHistory],
    podHistory: [...s.podHistory],
    survivorSignals: s.survivors.map(sv => ({
      id: sv.id,
      confidence: sv.confidence,
      position: sv.position,
      thermalEvidence: sv.thermalEvidence,
      acousticEvidence: sv.acousticEvidence,
      confirmedByOperator: sv.confirmedByOperator,
    })),
    medicalActions: [...s.medicalActions],
    looseDebrisClearances: s.clearedDebrisIds.length,
    fieldActions: [...s.actions],
    approvalAuditLog: [...s.approvalLog],
    disclaimer: REPORT_DISCLAIMER,
  }
}

function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60)
  return m > 0 ? `${m}m ${sec % 60}s` : `${sec}s`
}

export function buildSummaryText(r: MissionReport): string {
  const lines: string[] = []
  lines.push(`RUBBLE-X MISSION REPORT ${r.missionId} (SIMULATED)`)
  lines.push(`Generated: ${new Date(r.generatedAt).toISOString()}`)
  lines.push('')
  lines.push(`Duration: ${fmtDuration(r.deploymentDurationSec)}`)
  lines.push(`Distance: ${r.distanceTravelledM} m | Area mapped: ${r.areaMappedM2} m2 (${r.missionProgress}% coverage)`)
  lines.push('')
  lines.push('Mode history:')
  lines.push(...(r.modeHistory.length ? r.modeHistory.map(e => `  - ${e}`) : ['  - none']))
  lines.push('Pod history:')
  lines.push(...(r.podHistory.length ? r.podHistory.map(e => `  - ${e}`) : ['  - none']))
  lines.push('')
  lines.push('Survivor signals (illustrative confidence, not a validated probability):')
  if (r.survivorSignals.length === 0) lines.push('  - none')
  for (const sv of r.survivorSignals) {
    lines.push(`  - ${sv.id}: ${sv.confidence}% at (${sv.position.map(n => n.toFixed(1)).join(', ')}), operator confirmed: ${sv.confirmedByOperator ? 'yes' : 'no'}`)
  }
  lines.push('')
  lines.push('Medical reachback actions (first-aid only, no diagnosis):')
  lines.push(...(r.medicalActions.length ? r.medicalActions.map(e => `  - ${e}`) : ['  - none']))
  lines.push('')
  lines.push('Field action outcomes (an approval is not a completion):')
  for (const [kind, name] of [['DEBRIS_CLEARANCE', 'Loose-debris clearance'], ['FIRST_AID_DELIVERY', 'First-aid delivery']] as const) {
    const c = actionCounts(r.fieldActions, kind)
    lines.push(`  ${name}: ${c.approved} approved, ${c.attempted} attempted, ${c.completed} completed`)
  }
  for (const a of r.fieldActions) {
    lines.push(`  - ${a.target.label} (${a.target.id}): ${a.status} (${a.history[a.history.length - 1].note})`)
  }
  lines.push('')
  lines.push('Human approval audit log:')
  if (r.approvalAuditLog.length === 0) lines.push('  - none')
  for (const a of r.approvalAuditLog) {
    lines.push(`  - ${new Date(a.timestamp).toISOString()} ${a.approved ? 'APPROVED' : 'REJECTED'}: ${a.action} (${a.note})`)
  }
  lines.push('')
  lines.push(r.disclaimer)
  return lines.join('\n')
}
