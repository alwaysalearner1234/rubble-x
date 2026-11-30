import { describe, expect, it } from 'vitest'
import { ACTION_DURATION_MS, MissionStore } from '../simulation/missionStore'
import { nextStep } from '../simulation/nextStep'

describe('suggested next step', () => {
  it('follows the mission from deployment to completed delivery', () => {
    const s = new MissionStore()
    const step = () => nextStep(s.getState())
    expect(step().action).toBe('DEPLOY')
    s.deploy()
    expect(step().title).toBe('Search for a signal')
    const r = s.getState().robot
    s.hydrate({ robot: { ...r, position: { ...r.position, x: 6, z: 1.5 } } })
    expect(step().action).toBe('SCAN')
    s.scan()
    expect(step().detail).toMatch(/Dock the MEDICAL POD/)
    s.dockModule('MEDICAL_POD')
    expect(step().detail).toMatch(/Select a drop-off point/)
    s.selectDropPoint('survivor-1')
    expect(step().title).toBe('Ready to request first aid')
    s.requestFirstAid()
    expect(step().title).toBe('Review the approval')
    s.confirmApproval(true)
    expect(step().title).toBe('Stay in range')
    s.tick(50)
    s.tick(ACTION_DURATION_MS)
    expect(step().title).toBe('Delivery completed')
  })

  it.each([
    ['comms loss', (s: MissionStore) => s.triggerFault('COMMS_LOSS')],
    ['motor fault', (s: MissionStore) => s.triggerFault('MOTOR_FAULT')],
    ['emergency stop', (s: MissionStore) => s.emergencyStop()],
  ])('%s takes priority and offers no shortcut action', (_name, stop) => {
    const s = new MissionStore()
    s.deploy()
    stop(s)
    expect(nextStep(s.getState())).toMatchObject({ tone: 'critical', action: null })
  })
})
