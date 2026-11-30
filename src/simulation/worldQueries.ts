// Pure geometry queries over the static world. No React, no DOM.
import type { BodyMode } from '../types/rubblex'
import { HAZARD_ZONES, LOOSE_DEBRIS, OBSTACLES, ROBOT_BODY, SURVIVOR_BEACONS } from './worldConfig'
import type { LooseDebris } from './worldConfig'

function finite(n: number, fallback: number): number {
  return Number.isFinite(n) ? n : fallback
}

/** Loose debris still in the world. */
export function remainingDebris(clearedIds: readonly string[]): LooseDebris[] {
  return LOOSE_DEBRIS.filter(d => !clearedIds.includes(d.id))
}

/** Distance from a point to the nearest edge of a piece of debris (0 when inside it). */
export function distToDebris(x: number, z: number, d: LooseDebris): number {
  const dx = Math.max(0, Math.abs(x - d.position[0]) - d.size[0] / 2)
  const dz = Math.max(0, Math.abs(z - d.position[2]) - d.size[2] / 2)
  return Math.hypot(dx, dz)
}

export function collidesWithObstacle(x: number, z: number, body: BodyMode, clearedIds: readonly string[]): boolean {
  const { halfW, halfD } = ROBOT_BODY[body]
  for (const obs of [...OBSTACLES, ...remainingDebris(clearedIds)]) {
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
  for (const obs of OBSTACLES) {
    const d = Math.hypot(x - obs.position[0], z - obs.position[2]) - Math.max(obs.size[0], obs.size[2]) / 2
    if (d < min) min = d
  }
  for (const piece of remainingDebris(clearedIds)) min = Math.min(min, distToDebris(x, z, piece))
  return Math.max(0, finite(min, 99))
}

export function distToSurvivor(x: number, z: number): number {
  const sv = SURVIVOR_BEACONS[0].position
  return finite(Math.hypot(x - sv[0], z - sv[2]), 99)
}
