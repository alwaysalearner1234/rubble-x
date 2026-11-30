import { beforeEach, describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { ACTION_DURATION_MS, MissionStore } from '../simulation/missionStore'
import { applyEmergencyStop } from '../simulation/safety'
import { computeSurvivorConfidence } from '../sensors/sensorModel'
import type { ModulePod, OperatingMode } from '../types/rubblex'

const MODES: OperatingMode[] = ['CRAWLING', 'ADAPTIVE', 'TRANSFORMING', 'SPHERICAL']
const PODS: ModulePod[] = ['DETACHED', 'MEDICAL_POD', 'DEBRIS_GRIPPER_POD']
const DIRS = ['forward', 'backward', 'strafeLeft', 'strafeRight'] as const

/** Place a deployed robot next to the survivor beacon so confidence is high. */
function nearSurvivor(s: MissionStore) {
  s.deploy()
  const r = s.getState().robot
  s.hydrate({ robot: { ...r, position: { ...r.position, x: 5.2, z: 2 } } })
}

/** Deployed beside debris-1, gripper docked and debris-1 selected. */
function readyToClear(s: MissionStore) {
  s.deploy()
  const r = s.getState().robot
  s.hydrate({ robot: { ...r, position: { ...r.position, x: -8, z: -8.2 } } })
  s.dockModule('DEBRIS_GRIPPER_POD')
  s.selectDebris('debris-1')
}

/** Start an approved action, then let it run to the end. */
function runAction(s: MissionStore) {
  s.tick(50)
  s.tick(ACTION_DURATION_MS)
}

/** Drive a fresh store into the requested operating mode. */
function driveToMode(s: MissionStore, mode: OperatingMode) {
  s.reset()
  s.deploy()
  if (mode === 'ADAPTIVE') s.requestMode('ADAPTIVE')
  if (mode === 'TRANSFORMING') {
    s.requestMode('SPHERICAL')
    s.tick(1000, Date.now())
  }
  if (mode === 'SPHERICAL') {
    s.requestMode('SPHERICAL')
    s.tick(3500, Date.now())
  }
  expect(s.getState().robot.operatingMode).toBe(mode)
}

describe('Survivor confidence is always within [0, 100]', () => {
  const anyNumber = fc.double() // includes NaN, +/-Infinity and huge values

  it('pure scoring stays finite and bounded for arbitrary sensor inputs', () => {
    fc.assert(
      fc.property(anyNumber, anyNumber, anyNumber, anyNumber, (thermalC, acousticDb, co2ppm, distanceToSurvivorM) => {
        const v = computeSurvivorConfidence({ thermalC, acousticDb, co2ppm, distanceToSurvivorM })
        return Number.isFinite(v) && v >= 0 && v <= 100
      }),
      { numRuns: 500 },
    )
  })

  it('store-reported confidence stays bounded at arbitrary robot positions', () => {
    const coord = fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e6, max: 1e6 })
    fc.assert(
      fc.property(coord, coord, (x, z) => {
        const s = new MissionStore()
        s.deploy()
        const r = s.getState().robot
        s.hydrate({ robot: { ...r, position: { ...r.position, x, z } } })
        const c = s.getState().ai.survivorConfidence
        return Number.isFinite(c) && c >= 0 && c <= 100
      }),
      { numRuns: 200 },
    )
  })

  it('a lost acoustic feed still yields a bounded score', () => {
    const s = new MissionStore()
    nearSurvivor(s)
    s.triggerFault('COMMS_LOSS')
    const c = s.getState().ai.survivorConfidence
    expect(c).toBeGreaterThanOrEqual(0)
    expect(c).toBeLessThanOrEqual(100)
    expect(s.getState().sensors.acoustic.status).toBe('ERROR')
  })
})

describe('Emergency stop zeroes velocity in all four modes', () => {
  it('applyEmergencyStop zeroes velocity for arbitrary robot states', () => {
    const base = new MissionStore().getState().robot
    fc.assert(
      fc.property(
        fc.constantFrom(...MODES),
        fc.double({ min: 0, max: 100, noNaN: true }),
        fc.boolean(),
        fc.boolean(),
        (operatingMode, velocity, stopped, deployed) => {
          const out = applyEmergencyStop({ ...base, operatingMode, velocity, stopped, deployed })
          return out.velocity === 0 && out.stopped === true
        },
      ),
    )
  })

  for (const mode of MODES) {
    it(`${mode}: velocity is 0 immediately and motion is rejected until release`, () => {
      const s = new MissionStore()
      driveToMode(s, mode)
      s.move('forward', 0.5)
      if (mode !== 'TRANSFORMING') expect(s.getState().robot.velocity).toBeGreaterThan(0)

      s.emergencyStop()
      const stopped = s.getState().robot
      expect(stopped.stopped).toBe(true)
      expect(stopped.velocity).toBe(0)

      for (const dir of DIRS) s.move(dir, 1)
      s.rotate('cw', 1)
      s.tick(5000, Date.now() + 5000)
      const after = s.getState().robot
      expect(after.velocity).toBe(0)
      expect(after.position).toEqual(stopped.position)
      expect(after.transformationProgress).toBe(stopped.transformationProgress)
    })
  }

  it('after any command sequence, E-stop then motion commands never move the robot', () => {
    const cmd = fc.oneof(
      fc.record({ t: fc.constant('move' as const), dir: fc.constantFrom(...DIRS), dt: fc.double({ min: 0, max: 2, noNaN: true }) }),
      fc.record({ t: fc.constant('rotate' as const), cw: fc.boolean(), dt: fc.double({ min: 0, max: 2, noNaN: true }) }),
      fc.record({ t: fc.constant('mode' as const), mode: fc.constantFrom(...MODES) }),
      fc.record({ t: fc.constant('tick' as const), ms: fc.integer({ min: 0, max: 4000 }) }),
      fc.record({ t: fc.constant('dock' as const), pod: fc.constantFrom(...PODS) }),
    )
    const run = (s: MissionStore, c: any) => {
      if (c.t === 'move') s.move(c.dir, c.dt)
      else if (c.t === 'rotate') s.rotate(c.cw ? 'cw' : 'ccw', c.dt)
      else if (c.t === 'mode') s.requestMode(c.mode)
      else if (c.t === 'tick') s.tick(c.ms, Date.now() + c.ms)
      else s.dockModule(c.pod)
    }
    fc.assert(
      fc.property(fc.array(cmd, { maxLength: 25 }), fc.array(cmd, { maxLength: 15 }), (before, after) => {
        const s = new MissionStore()
        s.deploy()
        before.forEach(c => run(s, c))
        s.emergencyStop()
        const frozen = s.getState().robot
        after.forEach(c => run(s, c))
        const r = s.getState().robot
        return (
          r.velocity === 0 &&
          r.stopped &&
          r.position.x === frozen.position.x &&
          r.position.z === frozen.position.z &&
          r.position.heading === frozen.position.heading &&
          r.transformationProgress === frozen.transformationProgress &&
          r.operatingMode === frozen.operatingMode
        )
      }),
      { numRuns: 150 },
    )
  })
})

describe('Gated actions need explicit human approval', () => {
  let s: MissionStore
  beforeEach(() => {
    s = new MissionStore()
  })

  it('no sequence of actions without an approval executes debris clearance or first-aid delivery', () => {
    const cmd = fc.oneof(
      fc.record({ t: fc.constant('move' as const), dir: fc.constantFrom(...DIRS) }),
      fc.record({ t: fc.constant('mode' as const), mode: fc.constantFrom(...MODES) }),
      fc.record({ t: fc.constant('tick' as const), ms: fc.integer({ min: 0, max: 4000 }) }),
      fc.record({ t: fc.constant('dock' as const), pod: fc.constantFrom(...PODS) }),
      fc.constant({ t: 'scan' as const }),
      fc.constant({ t: 'nearDebris' as const }),
      fc.constant({ t: 'select' as const }),
      fc.constant({ t: 'debris' as const }),
      fc.constant({ t: 'aid' as const }),
      fc.constant({ t: 'relay' as const }),
      fc.constant({ t: 'reject' as const }),
      fc.constant({ t: 'estop' as const }),
      fc.constant({ t: 'release' as const }),
      fc.constant({ t: 'fault' as const }),
      fc.constant({ t: 'near' as const }),
    )
    fc.assert(
      fc.property(fc.array(cmd, { maxLength: 40 }), cmds => {
        const st = new MissionStore()
        st.deploy()
        for (const c of cmds as any[]) {
          if (c.t === 'move') st.move(c.dir, 0.5)
          else if (c.t === 'mode') st.requestMode(c.mode)
          else if (c.t === 'tick') st.tick(c.ms, Date.now() + c.ms)
          else if (c.t === 'dock') st.dockModule(c.pod)
          else if (c.t === 'scan') st.scan()
          else if (c.t === 'nearDebris') {
            const r = st.getState().robot
            st.hydrate({ robot: { ...r, position: { ...r.position, x: -8, z: -8.2 } } })
          } else if (c.t === 'select') {
            st.selectDebris('debris-1')
            st.selectDropPoint('survivor-1')
          }
          else if (c.t === 'debris') st.requestDebrisClearance()
          else if (c.t === 'aid') st.requestFirstAid()
          else if (c.t === 'relay') st.toggleDoctorRelay()
          else if (c.t === 'reject') st.confirmApproval(false)
          else if (c.t === 'estop') st.emergencyStop()
          else if (c.t === 'release') st.releaseStop()
          else if (c.t === 'fault') st.triggerFault('MOTOR_FAULT')
          else if (c.t === 'near') {
            const r = st.getState().robot
            st.hydrate({ robot: { ...r, position: { ...r.position, x: 5.2, z: 2 } } })
          }
          const state = st.getState()
          if (state.clearedDebrisIds.length !== 0 || state.actions.some(a => a.history.some(h => h.status === 'ATTEMPTED')) || state.robot.gripperExtended || state.medicalReachback.suppliesDelivered) return false
        }
        return true
      }),
      { numRuns: 200 },
    )
  })

  it('approving with nothing pending does nothing', () => {
    nearSurvivor(s)
    s.dockModule('DEBRIS_GRIPPER_POD')
    s.confirmApproval(true)
    const st = s.getState()
    expect(st.clearedDebrisIds).toEqual([])
    expect(st.robot.gripperExtended).toBe(false)
    expect(st.medicalReachback.suppliesDelivered).toBe(false)
    expect(st.approvalLog).toHaveLength(0)
  })

  it('debris clearance: request alone changes nothing, rejection keeps it unexecuted, approval executes once and is audited', () => {
    readyToClear(s)
    s.requestDebrisClearance()
    expect(s.getState().approvalRequest).toMatchObject({ pending: true, kind: 'DEBRIS_CLEARANCE' })
    expect(s.getState().clearedDebrisIds).toEqual([])

    s.confirmApproval(false)
    expect(s.getState().clearedDebrisIds).toEqual([])
    expect(s.getState().robot.gripperExtended).toBe(false)

    s.requestDebrisClearance()
    s.confirmApproval(true)
    runAction(s)
    expect(s.getState().clearedDebrisIds).toEqual(['debris-1'])
    expect(s.getState().robot.gripperExtended).toBe(true)
    expect(s.getState().approvalLog.map(r => r.approved)).toEqual([true, false])
  })

  it('debris clearance is refused without the gripper pod docked', () => {
    s.deploy()
    s.dockModule('MEDICAL_POD')
    s.requestDebrisClearance()
    expect(s.getState().approvalRequest.pending).toBe(false)
  })

  it('first-aid: needs MEDICAL POD and an unlocked survivor, then explicit approval', () => {
    s.deploy()
    s.requestFirstAid()
    expect(s.getState().approvalRequest.pending).toBe(false) // locked

    const t = new MissionStore()
    nearSurvivor(t)
    expect(t.getState().medicalReachback.unlocked).toBe(true)
    t.requestFirstAid()
    expect(t.getState().approvalRequest.pending).toBe(false) // no pod docked

    t.dockModule('MEDICAL_POD')
    t.requestFirstAid()
    expect(t.getState().approvalRequest.pending).toBe(false) // no drop-off point

    t.scan()
    t.selectDropPoint('survivor-1')
    t.requestFirstAid()
    expect(t.getState().approvalRequest).toMatchObject({ pending: true, kind: 'FIRST_AID_DELIVERY' })
    expect(t.getState().medicalReachback.suppliesDelivered).toBe(false)

    t.confirmApproval(true)
    expect(t.getState().medicalReachback.suppliesDelivered).toBe(false) // approved is not delivered
    runAction(t)
    expect(t.getState().medicalReachback.suppliesDelivered).toBe(true)
    expect(t.getState().approvalLog[0]).toMatchObject({ kind: 'FIRST_AID_DELIVERY', approved: true })
  })

  it('E-stop auto-rejects a pending approval and nothing executes', () => {
    readyToClear(s)
    s.requestDebrisClearance()
    s.emergencyStop()
    const st = s.getState()
    expect(st.approvalRequest.pending).toBe(false)
    expect(st.clearedDebrisIds).toEqual([])
    expect(st.approvalLog[0]).toMatchObject({ approved: false })
    s.confirmApproval(true)
    expect(s.getState().clearedDebrisIds).toEqual([])
  })

  it('an approval is voided if its preconditions were lost before approving', () => {
    readyToClear(s)
    s.requestDebrisClearance()
    s.hydrate({ moduleBay: { docked: 'DETACHED', dockingAt: Date.now() } })
    s.confirmApproval(true)
    expect(s.getState().clearedDebrisIds).toEqual([])
    expect(s.getState().approvalLog[0].approved).toBe(false)
  })
})
