// Simulated, proximity-reactive sensor model. Pure functions. No React, no DOM.
// Every value is SIMULATED and illustrative, never a validated measurement.
import type { SensorBundle, SensorReading, SensorStatus } from '../types/rubblex'
import {
  distToNearestHazardEdge,
  distToNearestObstacle,
  distToSurvivor,
  inHazard,
} from '../simulation/worldQueries'

/** Confidence at or above this unlocks Medical Reachback. */
export const ELEVATED_CONFIDENCE_PCT = 50
/** A scan marks a survivor signal at or above this. */
export const SIGNAL_CONFIDENCE_PCT = 25
/** The score never claims certainty. */
export const MAX_CONFIDENCE_PCT = 95

export interface SensorInputs {
  thermalC: number
  acousticDb: number
  co2ppm: number
  distanceToSurvivorM: number
}

function unit(n: number): number {
  if (typeof n !== 'number' || Number.isNaN(n)) return 0
  return Math.min(1, Math.max(0, n))
}

/** Survivor confidence in [0, 95]. Non-finite inputs contribute 0. Always finite. */
export function computeSurvivorConfidence(i: SensorInputs): number {
  const thermal = unit((i.thermalC - 22) / 15)
  const acoustic = unit((i.acousticDb - 30) / 40)
  const co2 = unit((i.co2ppm - 450) / 1350)
  const proximity = unit(1 - i.distanceToSurvivorM / 14)
  const raw = 100 * (0.35 * thermal + 0.25 * acoustic + 0.15 * co2 + 0.25 * proximity)
  if (!Number.isFinite(raw)) return 0
  return Math.round(Math.min(MAX_CONFIDENCE_PCT, Math.max(0, raw)))
}

function reading(label: string, unitLabel: string, value: number | string, status: SensorStatus, now: number): SensorReading {
  return { label, unit: unitLabel, value, status, simulated: true, updatedAt: now }
}

export function idleSensors(now: number): SensorBundle {
  return {
    optical: reading('OPTICAL', 'lux', 'IDLE', 'IDLE', now),
    thermal: reading('THERMAL', '°C', 'IDLE', 'IDLE', now),
    acoustic: reading('ACOUSTIC', 'dB', 'IDLE', 'IDLE', now),
    co2: reading('CO₂', 'ppm', 'IDLE', 'IDLE', now),
    instability: reading('INSTABILITY', '/10', 'IDLE', 'IDLE', now),
    lidar: reading('LIDAR', 'm', 'IDLE', 'IDLE', now),
  }
}

/**
 * Readings to show while the link is down. Nothing new arrives, so values and
 * timestamps are kept and marked STALE. Optical and acoustic are streams with no
 * last value to hold, so they show NO SIGNAL. Safe to apply repeatedly.
 */
export function holdSensorsOnCommsLoss(prev: SensorBundle): SensorBundle {
  const lost = (r: SensorReading): SensorReading => ({ ...r, value: 'NO SIGNAL', status: 'ERROR' })
  const hold = (r: SensorReading): SensorReading =>
    r.status === 'IDLE' || r.status === 'ERROR' ? lost(r) : { ...r, status: 'STALE' }
  return {
    optical: lost(prev.optical),
    thermal: hold(prev.thermal),
    acoustic: lost(prev.acoustic),
    co2: hold(prev.co2),
    instability: hold(prev.instability),
    lidar: hold(prev.lidar),
  }
}

/** Compute live readings for a robot position. `now` drives a small deterministic wobble. */
export function computeSensorBundle(
  pos: { x: number; z: number },
  now: number,
  clearedDebrisIds: readonly string[],
): { sensors: SensorBundle; inputs: SensorInputs } {
  const d = distToSurvivor(pos.x, pos.z)
  const near = Math.pow(Math.max(0, 1 - d / 9), 1.5)

  const thermalC = +(21 + 14.5 * near + 0.3 * Math.sin(now / 700)).toFixed(1)
  const acousticDb = Math.round(32 + 28 * Math.max(0, 1 - d / 10) + 1.5 * Math.sin(now / 430 + 1))
  const co2ppm = Math.round(420 + 1400 * Math.max(0, 1 - d / 8) + 25 * Math.sin(now / 910 + 2))
  const lidarM = +distToNearestObstacle(pos.x, pos.z, clearedDebrisIds).toFixed(2)
  const hazardEdge = distToNearestHazardEdge(pos.x, pos.z)
  const instability = inHazard(pos.x, pos.z)
    ? +(5.5 + 2 * Math.abs(Math.sin(now / 600))).toFixed(1)
    : +Math.max(0.5, 3 - hazardEdge * 0.5 + 0.3 * Math.sin(now / 800)).toFixed(1)
  const lux = Math.round(40 + 25 * Math.max(0, 1 - d / 10))

  const sensors: SensorBundle = {
    optical: reading('OPTICAL', 'lux', lux, 'ACTIVE', now),
    thermal: reading('THERMAL', '°C', thermalC, thermalC >= 30 ? 'SIGNAL' : 'ACTIVE', now),
    acoustic: reading('ACOUSTIC', 'dB', acousticDb, acousticDb >= 50 ? 'PATTERN' : 'ACTIVE', now),
    co2: reading('CO₂', 'ppm', co2ppm, co2ppm >= 1000 ? 'WARNING' : 'ACTIVE', now),
    instability: reading('INSTABILITY', '/10', instability, instability > 5 ? 'WARNING' : 'ACTIVE', now),
    lidar: reading('LIDAR', 'm', lidarM, lidarM < 1 ? 'WARNING' : 'ACTIVE', now),
  }

  const inputs: SensorInputs = {
    thermalC,
    acousticDb,
    co2ppm,
    distanceToSurvivorM: d,
  }
  return { sensors, inputs }
}
