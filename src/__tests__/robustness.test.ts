import { describe, expect, it } from 'vitest'
import { MissionStore } from '../simulation/missionStore'
import { collidesWithObstacle, distToNearestObstacle } from '../simulation/worldQueries'
import { LOOSE_DEBRIS } from '../simulation/worldConfig'

const ALL_CLEARED = LOOSE_DEBRIS.map(d => d.id)

function at(x: number, z: number, heading = 0): MissionStore {
  const s = new MissionStore()
  s.deploy()
  const r = s.getState().robot
  s.hydrate({ robot: { ...r, position: { ...r.position, x, z, heading } } })
  return s
}

describe('changing shape near an obstacle', () => {
  // slab-c's north face is at z = 1. ADAPTIVE fits at z = 0.35, but the larger CRAWLING footprint does not.
  function besideSlab(): MissionStore {
    const s = at(2, 0)
    s.requestMode('ADAPTIVE')
    const r = s.getState().robot
    s.hydrate({ robot: { ...r, position: { ...r.position, z: 0.35 } } })
    return s
  }

  it.each(['CRAWLING', 'SPHERICAL'] as const)('refuses %s where the larger body would overlap an obstacle', mode => {
    const s = besideSlab()
    s.requestMode(mode)
    expect(s.getState().robot.operatingMode).toBe('ADAPTIVE')
    expect(s.getState().events[0].message).toMatch(/Not enough space/)
    s.move('forward', 1) // it can still drive out
    expect(s.getState().robot.position.z).toBeLessThan(0.35)
    s.requestMode(mode)
    expect(s.getState().robot.operatingMode).not.toBe('ADAPTIVE')
  })
})

describe('movement', () => {
  it('pushing against the edge of the area is not movement and does not erase the trail', () => {
    const s = at(-10, -11.4)
    s.move('forward', 0.5)
    const before = s.getState().robot
    for (let i = 0; i < 400; i++) s.move('forward', 0.1)
    const after = s.getState().robot
    expect(after.position).toEqual(before.position)
    expect(after.velocity).toBe(0)
    expect(after.pathHistory).toEqual(before.pathHistory)
  })

  it('keeps the whole trail, including its start, on a 60 m keyboard drive', () => {
    const s = at(-10, -11)
    const start = s.getState().robot.pathHistory[0]
    for (let lap = 0; lap < 4; lap++) {
      for (let i = 0; i < 115; i++) s.move('strafeRight', 0.1)
      for (let i = 0; i < 115; i++) s.move('strafeLeft', 0.1)
    }
    const r = s.getState().robot
    expect(r.distanceTravelled).toBeGreaterThan(55)
    expect(r.pathHistory[0]).toEqual(start)
    expect(r.pathHistory[r.pathHistory.length - 1]).toEqual([r.position.x, r.position.y, r.position.z])
  })

  it('tunnel walls are solid, while the inside and the space around it are not', () => {
    for (const body of ['EXPLORATION', 'COMPACT'] as const) {
      expect(collidesWithObstacle(-0.7, -2, body, ALL_CLEARED)).toBe(true)
      expect(collidesWithObstacle(0.7, -2, body, ALL_CLEARED)).toBe(true)
      expect(collidesWithObstacle(0, -2, body, ALL_CLEARED)).toBe(false)
      expect(collidesWithObstacle(2, -2, body, ALL_CLEARED)).toBe(false)
    }
  })
})

describe('readings match the world', () => {
  it('LiDAR measures to the edge of a slab, not to a circle around it', () => {
    // slab-c covers x -0.5..4.5 and z 1..3.
    expect(distToNearestObstacle(2, 0, ALL_CLEARED)).toBeCloseTo(1)
    expect(distToNearestObstacle(2, 4, ALL_CLEARED)).toBeCloseTo(1)
  })

  it.each([
    [0, 2, 'east'],
    [11, 2, 'west'],
    [6, -2.5, 'south'],
    [6, 6.5, 'north'],
  ])('from (%d, %d) the route advice points %s', (x, z, direction) => {
    const { ai } = at(x, z).getState()
    expect(ai.survivorConfidence).toBeGreaterThanOrEqual(25)
    const named = ai.recommendedRoute.match(/north|south|east|west/g)
    expect(named).toEqual([direction])
  })

  it('a weaker scan from further away does not replace the stronger one', () => {
    const s = at(6, 1.5)
    s.scan()
    const best = s.getState().survivors[0]
    const r = s.getState().robot
    s.hydrate({ robot: { ...r, position: { ...r.position, x: 0, z: -0.5 } } })
    expect(s.getState().ai.survivorConfidence).toBeGreaterThanOrEqual(25)
    expect(s.getState().ai.survivorConfidence).toBeLessThan(best.confidence)
    s.scan()
    expect(s.getState().survivors[0]).toEqual(best)
  })

  it('coverage is not 100% while most of the area is unexplored', () => {
    const s = at(-10, -11)
    const r = s.getState().robot
    const cells = new Set(Array.from({ length: 60 }, (_, i) => `${(i % 12) - 6},${Math.floor(i / 12) - 6}`))
    s.hydrate({ robot: { ...r, exploredCells: cells } })
    s.move('strafeRight', 0.5)
    expect(s.getState().missionProgress).toBeLessThan(60)
  })

  it('counts the launch cell as explored on deployment', () => {
    const s = new MissionStore()
    s.deploy()
    expect(s.getState().robot.exploredCells.size).toBe(1)
    expect(s.getState().missionProgress).toBeGreaterThan(0)
  })
})

describe('stops and faults', () => {
  it('the gripper does not move during an emergency stop', () => {
    const s = at(-8, -8.2)
    s.hydrate({ robot: { ...s.getState().robot, gripperExtended: true } })
    s.emergencyStop()
    s.retractGripper()
    expect(s.getState().robot.gripperExtended).toBe(true)
    s.releaseStop()
    s.retractGripper()
    expect(s.getState().robot.gripperExtended).toBe(false)
  })

  it('the log names the fault that was cleared', () => {
    const s = at(-10, -9)
    s.triggerFault('COMMS_LOSS')
    s.releaseStop()
    expect(s.getState().events[0].message).toMatch(/COMMS LOSS cleared/)
  })
})
