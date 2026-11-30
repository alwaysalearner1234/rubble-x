import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { ACTION_DURATION_MS, MissionStore } from '../simulation/missionStore'
import {
  TRANSFORM_DURATION_MS, advanceTransformation, bodyModeFor, transformFactors, transformStage,
} from '../simulation/robotMode'
import { buildSummaryText } from '../simulation/report'

function deployed(): MissionStore {
  const s = new MissionStore()
  s.deploy()
  return s
}

describe('transformation stages', () => {
  it('maps progress to the five named stages', () => {
    expect(transformStage(0).label).toBe('Stabilizing Chassis')
    expect(transformStage(19.9).index).toBe(0)
    expect(transformStage(20)).toEqual({ index: 1, label: 'Folding Six Legs Inward' })
    expect(transformStage(45)).toEqual({ index: 2, label: 'Stowing Articulated Joints' })
    expect(transformStage(70)).toEqual({ index: 3, label: 'Closing Segmented Armor Shells' })
    expect(transformStage(90)).toEqual({ index: 4, label: 'Engaging Mechanical Locks' })
    expect(transformStage(100).index).toBe(4)
  })

  it('progress always stays within [0, 100] and moves toward the target', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -50, max: 150, noNaN: true }),
        fc.constantFrom(0, 100),
        fc.double({ min: -100, max: 10000, noNaN: true }),
        (p, target, dt) => {
          const next = advanceTransformation(p, target, dt)
          const start = Math.min(100, Math.max(0, p))
          return next >= 0 && next <= 100 && Math.abs(next - target) <= Math.abs(start - target)
        },
      ),
    )
  })

  it('takes about 3 seconds end to end', () => {
    expect(TRANSFORM_DURATION_MS).toBe(3000)
    expect(advanceTransformation(0, 100, 1500)).toBeCloseTo(50, 5)
    expect(advanceTransformation(0, 100, 3000)).toBe(100)
  })

  it('stage factors are 0 at the start and 1 at the end of their range', () => {
    expect(transformFactors(0)).toEqual({ settle: 0, legFold: 0, jointStow: 0, shellClose: 0, lock: 0, rise: 0 })
    expect(transformFactors(100)).toEqual({ settle: 1, legFold: 1, jointStow: 1, shellClose: 1, lock: 1, rise: 1 })
  })

  it('folds to SPHERICAL after ~3 s and unfolds back to CRAWLING', () => {
    const s = deployed()
    const t0 = Date.now()
    s.requestMode('SPHERICAL')
    expect(s.getState().robot.operatingMode).toBe('TRANSFORMING')
    s.tick(2900, t0 + 2900)
    expect(s.getState().robot.operatingMode).toBe('TRANSFORMING')
    s.tick(200, t0 + 3100)
    expect(s.getState().robot.operatingMode).toBe('SPHERICAL')
    expect(s.getState().robot.transformationProgress).toBe(100)

    s.requestMode('CRAWLING')
    s.tick(3200, t0 + 6400)
    expect(s.getState().robot.operatingMode).toBe('CRAWLING')
    expect(s.getState().robot.transformationProgress).toBe(0)
  })

  it('reverses smoothly when asked mid-transform', () => {
    const s = deployed()
    s.requestMode('SPHERICAL')
    s.tick(1500, Date.now() + 1500)
    const mid = s.getState().robot.transformationProgress
    expect(mid).toBeCloseTo(50, 0)
    s.startTransform()
    expect(s.getState().robot.transformTarget).toBe(0)
    s.tick(500, Date.now() + 2000)
    expect(s.getState().robot.transformationProgress).toBeLessThan(mid)
  })

  it('refuses to fold while a pod is docked', () => {
    const s = deployed()
    s.dockModule('MEDICAL_POD')
    s.requestMode('SPHERICAL')
    expect(s.getState().robot.operatingMode).toBe('CRAWLING')
    expect(s.getState().events[0].message).toMatch(/Detach the mission pod/)
  })

  it('blocks movement and pod changes while transforming or spherical', () => {
    const s = deployed()
    s.requestMode('SPHERICAL')
    const before = s.getState().robot.position
    s.move('forward', 1)
    expect(s.getState().robot.position).toEqual(before)
    s.dockModule('MEDICAL_POD')
    expect(s.getState().moduleBay.docked).toBe('DETACHED')
    s.tick(3500, Date.now() + 3500)
    s.dockModule('MEDICAL_POD')
    expect(s.getState().moduleBay.docked).toBe('DETACHED')
  })
})

describe('operating modes and movement', () => {
  it('ADAPTIVE uses the compact footprint and moves slower than CRAWLING', () => {
    expect(bodyModeFor('ADAPTIVE')).toBe('COMPACT')
    expect(bodyModeFor('CRAWLING')).toBe('EXPLORATION')
    const a = deployed()
    a.move('forward', 1)
    const crawl = a.getState().robot.distanceTravelled
    const b = deployed()
    b.requestMode('ADAPTIVE')
    b.move('forward', 1)
    expect(b.getState().robot.distanceTravelled).toBeLessThan(crawl)
  })

  it('sets a non-zero velocity while moving and decays it when input stops', () => {
    const s = deployed()
    s.move('forward', 0.5)
    expect(s.getState().robot.velocity).toBeGreaterThan(0)
    s.tick(50, Date.now() + 1000)
    expect(s.getState().robot.velocity).toBe(0)
  })

  it('an obstacle blocks movement and is logged', () => {
    const s = deployed()
    const r = s.getState().robot
    // Just south of slab-c (x 2±2.5, z 2±1), moving +z via "backward" at heading 0.
    s.hydrate({ robot: { ...r, position: { ...r.position, x: 2, z: 0.2 } } })
    s.move('backward', 1)
    const after = s.getState().robot
    expect(after.position.z).toBe(0.2)
    expect(after.velocity).toBe(0)
    expect(s.getState().events.some(e => /Obstacle detected/.test(e.message))).toBe(true)
  })

  it('records explored cells and distance as the robot moves', () => {
    const s = deployed()
    s.move('forward', 1)
    s.move('strafeRight', 1)
    const r = s.getState().robot
    expect(r.exploredCells.size).toBeGreaterThan(0)
    expect(r.distanceTravelled).toBeGreaterThan(0)
    expect(r.pathHistory.length).toBeGreaterThan(1)
  })
})

describe('scan and survivor signal', () => {
  it('a scan next to the beacon raises a bounded, uncertain possible-survivor signal', () => {
    const s = deployed()
    const r = s.getState().robot
    s.hydrate({ robot: { ...r, position: { ...r.position, x: 5.2, z: 2 } } })
    s.scan()
    const st = s.getState()
    expect(st.survivors).toHaveLength(1)
    expect(st.survivors[0].confidence).toBeGreaterThanOrEqual(50)
    expect(st.survivors[0].confidence).toBeLessThanOrEqual(95)
    expect(st.ai.evidenceTags).toEqual(expect.arrayContaining(['THERMAL']))
    expect(st.missionPhase).toBe('ALERT')
    expect(st.medicalReachback.unlocked).toBe(true)
    expect(st.events[0].message).toMatch(/Scan complete/)
  })

  it('far from the beacon the confidence is low and no signal is marked', () => {
    const s = deployed()
    s.scan()
    expect(s.getState().ai.survivorConfidence).toBeLessThan(25)
    expect(s.getState().survivors).toHaveLength(0)
    expect(s.getState().medicalReachback.unlocked).toBe(false)
  })

  it('sensors react to proximity while the robot moves', () => {
    const s = deployed()
    const far = s.getState().sensors.thermal.value as number
    const r = s.getState().robot
    s.hydrate({ robot: { ...r, position: { ...r.position, x: 5.2, z: 2 } } })
    expect(s.getState().sensors.thermal.value as number).toBeGreaterThan(far + 5)
  })

  it('scanning is unavailable in sphere mode', () => {
    const s = deployed()
    s.requestMode('SPHERICAL')
    s.tick(3500, Date.now() + 3500)
    s.scan()
    expect(s.getState().events[0].message).toMatch(/Scan unavailable/)
  })
})

describe('faults, reset and medical relay', () => {
  it('Motor Fault and Comms Loss stop the robot; release clears them', () => {
    const s = deployed()
    s.triggerFault('MOTOR_FAULT')
    expect(s.getState().robot).toMatchObject({ stopped: true, fault: 'MOTOR_FAULT', velocity: 0 })
    expect(s.getState().missionPhase).toBe('FAULT')
    s.releaseStop()
    expect(s.getState().robot).toMatchObject({ stopped: false, fault: null })
    s.triggerFault('COMMS_LOSS')
    expect(s.getState().robot.linkQuality).toBe(0)
    expect(s.getState().sensors.optical.value).toBe('NO SIGNAL')
  })

  it('the doctor relay needs an unlocked survivor and drops on comms loss', () => {
    const s = deployed()
    s.toggleDoctorRelay()
    expect(s.getState().medicalReachback.doctorRelayActive).toBe(false)
    const r = s.getState().robot
    s.hydrate({ robot: { ...r, position: { ...r.position, x: 5.2, z: 2 } } })
    s.toggleDoctorRelay()
    expect(s.getState().medicalReachback.doctorRelayActive).toBe(true)
    s.triggerFault('COMMS_LOSS')
    expect(s.getState().medicalReachback.doctorRelayActive).toBe(false)
  })

  it('reset restores the initial state', () => {
    const s = deployed()
    s.move('forward', 1)
    s.emergencyStop()
    s.reset()
    const st = s.getState()
    expect(st.robot.deployed).toBe(false)
    expect(st.robot.stopped).toBe(false)
    expect(st.robot.distanceTravelled).toBe(0)
    expect(st.approvalLog).toHaveLength(0)
  })
})

describe('mission report', () => {
  it('compiles pods, modes, survivor, medical actions and the approval audit log', () => {
    const s = deployed()
    const r = s.getState().robot
    s.hydrate({ robot: { ...r, position: { ...r.position, x: 5.2, z: 2 } } })
    s.scan()
    s.dockModule('MEDICAL_POD')
    s.toggleDoctorRelay()
    s.selectDropPoint('survivor-1')
    s.requestFirstAid()
    s.confirmApproval(true)
    s.tick(50)
    s.tick(ACTION_DURATION_MS)
    const report = s.generateReport(Date.now() + 65_000)
    expect(report.deploymentDurationSec).toBeGreaterThanOrEqual(64)
    expect(report.areaMappedM2).toBe(report.cellsExplored * 4)
    expect(report.podHistory.join(' ')).toMatch(/MEDICAL POD docked/)
    expect(report.survivorSignals[0].position).toEqual([6, 0.2, 2])
    expect(report.medicalActions.length).toBe(3) // relay, attempted, completed
    expect(report.fieldActions[0]).toMatchObject({ status: 'COMPLETED', target: { id: 'survivor-1' } })
    expect(report.approvalAuditLog[0]).toMatchObject({ kind: 'FIRST_AID_DELIVERY', approved: true })
    expect(report.disclaimer).toMatch(/SIMULATED/)

    const text = buildSummaryText(report)
    expect(text).toMatch(/SIMULATED/)
    expect(text).toMatch(/APPROVED: First-aid supply delivery/)
    expect(text).toMatch(/First-aid delivery: 1 approved, 1 attempted, 1 completed/)
    expect(() => JSON.parse(JSON.stringify(report))).not.toThrow()
  })
})
