// World geometry constants (Three.js units)
export const WORLD_HALF = 12
export const FLOOR_Y = 0

export interface ObstacleBox {
  id: string
  position: [number, number, number]
  size: [number, number, number]
  unstable?: boolean
}

export interface HazardZone {
  id: string
  position: [number, number, number]
  radius: number
}

export interface SurvivorBeacon {
  id: string
  position: [number, number, number]
}

export interface NarrowPassage {
  id: string
  position: [number, number, number]
  size: [number, number, number]
  maxWidth: number  // compact robot fits if bodyHalfWidth < maxWidth
}

export const OBSTACLES: ObstacleBox[] = [
  { id: 'slab-a', position: [-6,  0.6, -4], size: [4,  1.2, 3],  unstable: false },
  { id: 'slab-b', position: [ 5,  0.8, -5], size: [3,  1.6, 4],  unstable: false },
  { id: 'slab-c', position: [ 2,  0.5,  2], size: [5,  1.0, 2],  unstable: true  },
  { id: 'slab-d', position: [-8,  0.5,  3], size: [3,  1.0, 4],  unstable: false },
  { id: 'slab-e', position: [ 7,  0.5,  4], size: [4,  1.0, 3],  unstable: false },
  { id: 'rubble-pile-1', position: [-3,  0.4, -8], size: [2.5, 0.8, 2.5], unstable: false },
  { id: 'rubble-pile-2', position: [ 4,  0.4,  7], size: [3,   0.8, 2],   unstable: true  },
  { id: 'column-left',  position: [-9,  1.2,  0], size: [1.5, 2.4, 1.5], unstable: false },
  { id: 'column-right', position: [ 9,  1.2,  0], size: [1.5, 2.4, 1.5], unstable: false },
]

/** Loose, non-structural pieces. These are the only valid clearance targets. They block movement until cleared. */
export interface LooseDebris {
  id: string
  label: string
  position: [number, number, number]
  size: [number, number, number]
}

export const LOOSE_DEBRIS: LooseDebris[] = [
  { id: 'debris-1', label: 'Concrete fragments', position: [-7, 0.2, -8.2], size: [0.7, 0.4, 0.6] },
  { id: 'debris-2', label: 'Broken bricks', position: [-0.2, 0.2, 0.35], size: [0.8, 0.4, 0.6] },
  { id: 'debris-3', label: 'Timber offcuts', position: [6, 0.18, 0.2], size: [0.9, 0.36, 0.5] },
]

export const HAZARD_ZONES: HazardZone[] = [
  { id: 'hz-1', position: [ 2,  0, 2],  radius: 2.5 },
  { id: 'hz-2', position: [-5,  0, 6],  radius: 2.0 },
  { id: 'hz-3', position: [ 8,  0, -3], radius: 1.8 },
]

export const SURVIVOR_BEACONS: SurvivorBeacon[] = [
  { id: 'survivor-1', position: [6, 0.2, 2] },
]

export const NARROW_PASSAGES: NarrowPassage[] = [
  { id: 'tunnel-1', position: [0, 0.25, -2], size: [1.2, 0.5, 4], maxWidth: 0.65 },
]

// Robot body dimensions
export const ROBOT_BODY = {
  EXPLORATION: { halfW: 0.55, halfH: 0.4, halfD: 0.7 },
  COMPACT:     { halfW: 0.35, halfH: 0.25, halfD: 0.6 },
}

export const SPAWN_POSITION: [number, number, number] = [-10, 0.4, -9]

/** Visual-only fractured beams (no collision). Leaned against slabs, clear of the main paths. */
export interface BeamSpec {
  id: string
  position: [number, number, number]
  length: number
  /** Euler XYZ rotation in radians. */
  rotation: [number, number, number]
}

export const BEAMS: BeamSpec[] = [
  { id: 'beam-1', position: [-6, 0.75, -6.2], length: 3.4, rotation: [0.5, 0.15, 0.04] },
  { id: 'beam-2', position: [5.4, 0.95, -7.4], length: 3.0, rotation: [0.62, -0.2, 0.0] },
  { id: 'beam-3', position: [-10, 0.7, 4.4], length: 2.8, rotation: [0.1, 1.35, 0.5] },
  { id: 'beam-4', position: [9.2, 0.35, 7.4], length: 3.2, rotation: [0.08, 0.7, 0.18] },
  { id: 'beam-5', position: [-2, 0.5, 9.2], length: 2.6, rotation: [0.2, -0.4, 0.3] },
]
