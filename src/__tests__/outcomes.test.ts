import { describe, expect, it } from 'vitest'
import { ACTION_DURATION_MS, MissionStore } from '../simulation/missionStore'
import { actionCounts, buildSummaryText } from '../simulation/report'
import { DROP_RANGE_M, GRIPPER_REACH_M, canRequestFirstAid, distanceToTarget } from '../simulation/safety'
import { survivorStatus } from '../simulation/survivorStatus'
import { LOOSE_DEBRIS, OBSTACLES } from '../simulation/worldConfig'
import { collidesWithObstacle, distToDebris } from '../simulation/worldQueries'

function place(s: MissionStore, x: number, z: number) {
  const r = s.getState().robot
  s.hydrate({ robot: { ...r, position: { ...r.position, x, z } } })
}

function at(x: number, z: number): MissionStore {
  const s = new MissionStore()
  s.deploy()
  place(s, x, z)
  return s
}

function runAction(s: MissionStore) {
  s.tick(50)
  s.tick(ACTION_DURATION_MS)
}

function readyToDeliver(): MissionStore {
  const s = at(6, 1.5)
  s.scan()
  s.dockModule('MEDICAL_POD')
  s.selectDropPoint('survivor-1')
  return s
}

function readyToClear(): MissionStore {
  const s = at(-8, -8.2)
  s.dockModule('DEBRIS_GRIPPER_POD')
  s.selectDebris('debris-1')
  return s
}

const statuses = (s: MissionStore) => s.getState().actions[0].history.map(h => h.status)

describe('first-aid delivery happens at a specific drop-off point', () => {
  it('reported case: marking, driving about 9 m away, then asking to deliver is refused', () => {
    const s = readyToDeliver()
    place(s, -3, 1.5)
    expect(s.getState().ai.survivorConfidence).toBeLessThan(25)
    s.requestFirstAid()
    expect(s.getState().approvalRequest.pending).toBe(false)
    expect(s.getState().events[0].message).toMatch(/9\.0 m away/)
    s.confirmApproval(true)
    runAction(s)
    expect(s.getState().medicalReachback.suppliesDelivered).toBe(false)
  })

  it('needs an explicitly selected point that a scan has marked', () => {
    const s = at(6, 1.5)
    s.dockModule('MEDICAL_POD')
    s.selectDropPoint('survivor-1')
    expect(s.getState().selectedDropPointId).toBeNull()
    s.scan()
    expect(canRequestFirstAid(s.getState()).reason).toMatch(/Select a drop-off point/)
  })

  it('cancels the approval if the robot left the drop-off range before approving', () => {
    const s = readyToDeliver()
    s.requestFirstAid()
    place(s, -3, 1.5)
    s.confirmApproval(true)
    runAction(s)
    expect(statuses(s)).toEqual(['REQUESTED', 'CANCELLED'])
    expect(s.getState().approvalLog[0].approved).toBe(false)
    expect(s.getState().medicalReachback.suppliesDelivered).toBe(false)
  })

  it('keeps approved, attempted and completed separate', () => {
    const s = readyToDeliver()
    s.requestFirstAid()
    s.confirmApproval(true)
    expect(s.getState().actions[0].status).toBe('APPROVED')
    s.tick(50)
    expect(s.getState().actions[0].status).toBe('ATTEMPTED')
    s.tick(ACTION_DURATION_MS - 1)
    expect(s.getState().medicalReachback.suppliesDelivered).toBe(false)
    s.tick(1)
    expect(statuses(s)).toEqual(['REQUESTED', 'APPROVED', 'ATTEMPTED', 'COMPLETED'])
    expect(s.getState().medicalReachback.suppliesDelivered).toBe(true)
    expect(s.getState().medicalActions.join(' ')).toMatch(/Kit released 0\.5 m from survivor-1/)
  })

  it('fails when the robot leaves mid-attempt, and can then be retried', () => {
    const s = readyToDeliver()
    s.requestFirstAid()
    s.confirmApproval(true)
    s.tick(50)
    place(s, -3, 1.5)
    s.tick(ACTION_DURATION_MS)
    expect(statuses(s)).toEqual(['REQUESTED', 'APPROVED', 'ATTEMPTED', 'FAILED'])
    expect(s.getState().medicalReachback.suppliesDelivered).toBe(false)
    expect(s.getState().approvalLog[0].approved).toBe(true) // the human decision is unchanged

    place(s, 6, 1.5)
    s.requestFirstAid()
    s.confirmApproval(true)
    runAction(s)
    expect(s.getState().medicalReachback.suppliesDelivered).toBe(true)
  })
})

describe('debris clearance removes a specific object', () => {
  it('reported case: a clearance near the launch point with no target is refused', () => {
    const s = new MissionStore()
    s.deploy()
    s.dockModule('DEBRIS_GRIPPER_POD')
    s.requestDebrisClearance()
    expect(s.getState().events[0].message).toMatch(/Select a loose debris object/)
    s.selectDebris('debris-1')
    s.requestDebrisClearance()
    expect(s.getState().events[0].message).toMatch(/Gripper reach/)
    s.confirmApproval(true)
    runAction(s)
    expect(s.getState().actions).toHaveLength(0)
    expect(s.getState().robot.gripperExtended).toBe(false)
  })

  it('never accepts a structural element as a target', () => {
    const s = readyToClear()
    for (const o of OBSTACLES) {
      s.selectDebris(null)
      s.selectDebris(o.id)
      expect(s.getState().selectedDebrisId).toBeNull()
      s.hydrate({ selectedDebrisId: o.id }) // bypass the selector: the request must still refuse it
      s.requestDebrisClearance()
      expect(s.getState().approvalRequest.pending).toBe(false)
    }
  })

  it('completion removes the approved object, so the robot can drive through that spot', () => {
    const s = readyToClear()
    s.move('strafeRight', 2)
    expect(s.getState().robot.position.x).toBe(-8) // blocked by debris-1
    s.requestDebrisClearance()
    s.selectDebris('debris-2') // must not change the target being approved
    s.confirmApproval(true)
    expect(s.getState().robot.gripperExtended).toBe(false)
    s.tick(50)
    expect(s.getState().robot.gripperExtended).toBe(true)
    expect(s.getState().clearedDebrisIds).toEqual([])
    s.tick(ACTION_DURATION_MS)
    expect(s.getState().clearedDebrisIds).toEqual(['debris-1'])
    s.move('strafeRight', 2)
    expect(s.getState().robot.position.x).toBeGreaterThan(-7)

    s.selectDebris('debris-1') // already cleared
    expect(s.getState().selectedDebrisId).toBe('debris-2')
    s.reset()
    expect(s.getState().clearedDebrisIds).toEqual([])
  })

  it.each([
    ['emergency stop', (s: MissionStore) => s.emergencyStop()],
    ['motor fault', (s: MissionStore) => s.triggerFault('MOTOR_FAULT')],
    ['comms loss', (s: MissionStore) => s.triggerFault('COMMS_LOSS')],
    ['gripper retraction', (s: MissionStore) => s.retractGripper()],
  ])('%s fails the attempt, and releasing the stop does not resume it', (_name, interrupt) => {
    const s = readyToClear()
    s.requestDebrisClearance()
    s.confirmApproval(true)
    s.tick(50)
    interrupt(s)
    expect(s.getState().actions[0].status).toBe('FAILED')
    s.releaseStop()
    runAction(s)
    expect(s.getState().clearedDebrisIds).toEqual([])
    const report = s.generateReport()
    expect(report.looseDebrisClearances).toBe(0)
    expect(actionCounts(report.fieldActions, 'DEBRIS_CLEARANCE')).toEqual({ approved: 1, attempted: 1, completed: 0 })
    expect(buildSummaryText(report)).toMatch(/debris-1\): FAILED/)
  })

  it('a stop between approval and the first step is not counted as an attempt', () => {
    const s = readyToClear()
    s.requestDebrisClearance()
    s.confirmApproval(true)
    s.emergencyStop()
    expect(statuses(s)).toEqual(['REQUESTED', 'APPROVED', 'FAILED'])
    expect(s.getState().robot.gripperExtended).toBe(false)
  })

  it('pods cannot be changed during an attempt', () => {
    const s = readyToClear()
    s.requestDebrisClearance()
    s.confirmApproval(true)
    s.dockModule('DETACHED')
    expect(s.getState().moduleBay.docked).toBe('DEBRIS_GRIPPER_POD')
  })
})

describe('every target can be reached by driving', () => {
  it('collision-free paths from launch reach every debris piece and the drop-off point', () => {
    const STEP = 0.25
    const start: [number, number] = [-10, -9]
    const seen = new Set([start.join()])
    const queue = [start]
    for (let p = queue.shift(); p; p = queue.shift()) {
      for (const [dx, dz] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
        const n: [number, number] = [p[0] + dx, p[1] + dz]
        if (Math.abs(n[0]) > 11.5 || Math.abs(n[1]) > 11.5 || seen.has(n.join())) continue
        if (collidesWithObstacle(n[0], n[1], 'EXPLORATION', [])) continue
        seen.add(n.join())
        queue.push(n)
      }
    }
    const reachable = [...seen].map(k => k.split(',').map(Number))
    for (const d of LOOSE_DEBRIS) {
      expect(reachable.some(([x, z]) => distToDebris(x, z, d) <= GRIPPER_REACH_M), d.id).toBe(true)
    }
    const s = readyToDeliver()
    const target = { kind: 'FIRST_AID_DELIVERY' as const, id: 'survivor-1', label: '', position: s.getState().survivors[0].position }
    expect(distanceToTarget(s.getState(), target)).toBeCloseTo(0.5)
    expect(reachable.some(([x, z]) => Math.hypot(x - 6, z - 2) <= DROP_RANGE_M)).toBe(true)
  })
})

describe('survivor status is consistent', () => {
  it('reported case: high confidence before a scan is an unmarked signal, not "located" or "no signal"', () => {
    const s = at(6, 1.5)
    expect(s.getState().medicalReachback.unlocked).toBe(true)
    expect(survivorStatus(s.getState())).toMatchObject({ level: 'UNCONFIRMED', label: 'UNMARKED SIGNAL' })
    expect(s.getState().medicalReachback.patientAssessment.generatedAt).toBeNull()
    s.scan()
    expect(survivorStatus(s.getState()).label).toBe('SIGNAL MARKED')
    expect(s.getState().medicalReachback.patientAssessment.generatedAt).not.toBeNull()
  })

  it('after driving away, marked and current confidence are both stated', () => {
    const s = at(6, 1.5)
    s.scan()
    const marked = s.getState().survivors[0].confidence
    place(s, -3, 1.5)
    const { detail } = survivorStatus(s.getState())
    expect(detail).toContain(`Marked by scan at ${marked}%`)
    expect(detail).toContain(`Current confidence at the robot: ${s.getState().ai.survivorConfidence}%`)
  })

  it('reports no signal far away', () => {
    expect(survivorStatus(at(-10, -9).getState()).label).toBe('NO SIGNAL')
  })
})

describe('comms loss never shows old data as live', () => {
  it('reported case: readings, confidence and timestamps freeze, then update again after release', () => {
    const s = at(6, 1.5)
    const before = s.getState()
    s.triggerFault('COMMS_LOSS')
    for (let i = 1; i <= 3; i++) s.tick(1000, Date.now() + i * 5000)
    const lost = s.getState()
    expect(lost.robot.linkQuality).toBe(0)
    for (const key of ['thermal', 'co2', 'lidar', 'instability'] as const) {
      expect(lost.sensors[key]).toEqual({ ...before.sensors[key], status: 'STALE' })
    }
    for (const key of ['optical', 'acoustic'] as const) {
      expect(lost.sensors[key]).toMatchObject({ value: 'NO SIGNAL', status: 'ERROR' })
    }
    expect(lost.ai).toEqual(before.ai)
    expect(survivorStatus(lost)).toMatchObject({ stale: true, label: 'UNMARKED SIGNAL · LAST KNOWN' })

    s.releaseStop()
    expect(s.getState().robot.linkQuality).toBeGreaterThan(0)
    expect(Object.values(s.getState().sensors).some(r => r.status === 'STALE' || r.status === 'ERROR')).toBe(false)
  })

  it('with no readings received before the loss, it shows no data instead of inventing values', () => {
    const s = new MissionStore()
    s.triggerFault('COMMS_LOSS')
    expect(s.getState().robot.linkQuality).toBe(0)
    s.deploy()
    expect(Object.values(s.getState().sensors).every(r => r.status === 'ERROR')).toBe(true)
    expect(survivorStatus(s.getState()).label).toBe('NO LIVE DATA')
  })
})
