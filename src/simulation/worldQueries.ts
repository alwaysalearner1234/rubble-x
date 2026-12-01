// Pure geometry queries over the static world. No React, no DOM.
import type { BodyMode } from '../types/rubblex'
import { HAZARD_ZONES, LOOSE_DEBRIS, NARROW_PASSAGES, OBSTACLES, ROBOT_BODY, SURVIVOR_BEACONS } from './worldConfig'
import type { LooseDebris } from './worldConfig'

function finite(n: number, fallback: number): number {
  return Number.isFinite(n) ? n : fallback
}

export interface SolidBox {
  position: [number, number, number]
  size: [number, number, number]
}

const WALL_THICKNESS = 0.2

/** Tunnel side walls, in the same place as the 3D scene draws them. */
export const TUNNEL_WALLS: SolidBox[] = NARROW_PASSAGES.flatMap(({ position: [x, y, z], size: [w, h, d] }) =>
  [-1, 1].map((side): SolidBox => ({
    position: [x + side * (w / 2 + WALL_THICKNESS / 2), y, z],
    size: [WALL_THICKNESS, h * 2, d],
  })),
)

/** Everything that currently blocks the robot. */
function solids(clearedIds: readonly string[]): SolidBox[] {
  return [...OBSTACLES, ...TUNNEL_WALLS, ...remainingDebris(clearedIds)]
}

/** Loose debris still in the world. */
export function remainingDebris(clearedIds: readonly string[]): LooseDebris[] {
  return LOOSE_DEBRIS.filter(d => !clearedIds.includes(d.id))
}

/** Distance from a point to the nearest edge of a box (0 when inside it). */
export function distToBox(x: number, z: number, d: SolidBox): number {
  const dx = Math.max(0, Math.abs(x - d.position[0]) - d.size[0] / 2)
  const dz = Math.max(0, Math.abs(z - d.position[2]) - d.size[2] / 2)
  return Math.hypot(dx, dz)
}

export function collidesWithObstacle(x: number, z: number, body: BodyMode, clearedIds: readonly string[]): boolean {
  const { halfW, halfD } = ROBOT_BODY[body]
  for (const obs of solids(clearedIds)) {
    const [ox, , oz] = obs.position
    const [sw, , sd] = obs.size
    if (x > ox - sw / 2 - halfW && x < ox + sw / 2 + halfW && z > oz - sd / 2 - halfD && z < oz + sd / 2 + halfD) {
      return true
    }
  }
  return false
}

export function inHazard(x: number, z: number): boolean {
  return HAZARD_ZONES.some(hz => Math.hypot(x - hz.position[0], z - hz.position[2]) < hz.radius)
}

/** Distance to the closest hazard edge (0 inside a hazard). */
export function distToNearestHazardEdge(x: number, z: number): number {
  let min = 99
  for (const hz of HAZARD_ZONES) {
    const d = Math.hypot(x - hz.position[0], z - hz.position[2]) - hz.radius
    if (d < min) min = d
  }
  return Math.max(0, finite(min, 99))
}

export function distToNearestObstacle(x: number, z: number, clearedIds: readonly string[]): number {
  let min = 99
  for (const box of solids(clearedIds)) min = Math.min(min, distToBox(x, z, box))
  return Math.max(0, finite(min, 99))
}

export function distToSurvivor(x: number, z: number): number {
  const sv = SURVIVOR_BEACONS[0].position
  return finite(Math.hypot(x - sv[0], z - sv[2]), 99)
}

export type Bearing = 'north' | 'south' | 'east' | 'west' | 'here'

/** Main compass direction to the simulated signal source. North is -Z, the top of the map. */
export function bearingToSurvivor(x: number, z: number): Bearing {
  const [sx, , sz] = SURVIVOR_BEACONS[0].position
  const dx = sx - x
  const dz = sz - z
  if (Math.hypot(dx, dz) < 1.5) return 'here'
  if (Math.abs(dx) >= Math.abs(dz)) return dx > 0 ? 'east' : 'west'
  return dz > 0 ? 'south' : 'north'
}

/** The robot centre stays within this distance of the origin on each axis. */
export const MOVE_LIMIT = 11.5
const CELL_M = 2

export const cellKey = (x: number, z: number) => `${Math.floor(x / CELL_M)},${Math.floor(z / CELL_M)}`

/** Number of cells with room for the robot, once loose debris is cleared. */
const EXPLORABLE_CELLS = (() => {
  const cleared = LOOSE_DEBRIS.map(d => d.id)
  const cells = new Set<string>()
  for (let x = -MOVE_LIMIT; x <= MOVE_LIMIT; x += 0.25) {
    for (let z = -MOVE_LIMIT; z <= MOVE_LIMIT; z += 0.25) {
      if (!collidesWithObstacle(x, z, 'COMPACT', cleared)) cells.add(cellKey(x, z))
    }
  }
  return cells.size
})()

export function explorationPercent(exploredCells: number): number {
  return Math.min(100, Math.round((exploredCells / EXPLORABLE_CELLS) * 100))
}
