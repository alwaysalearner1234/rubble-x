// Rule-based advisory text built from simulated readings.
// This is NOT a model inference. It is a deterministic rule set labelled as simulated in the UI.
import type { Bearing } from '../simulation/worldQueries'
import type { AIIntelligence, HazardLevel, OperatingMode, SensorBundle } from '../types/rubblex'

function num(v: number | string): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : NaN
}

export function buildIntelligence(
  sensors: SensorBundle,
  confidence: number,
  mode: OperatingMode,
  bearing: Bearing,
  now: number,
): AIIntelligence {
  const thermal = num(sensors.thermal.value)
  const acoustic = num(sensors.acoustic.value)
  const co2 = num(sensors.co2.value)
  const lidar = num(sensors.lidar.value)
  const instability = num(sensors.instability.value)

  const tags: string[] = []
  if (thermal >= 30) tags.push('THERMAL')
  if (acoustic >= 50) tags.push('ACOUSTIC')
  if (co2 >= 1000) tags.push('CO₂')
  if (instability > 5) tags.push('UNSTABLE DEBRIS')

  let hazardLevel: HazardLevel = 'LOW'
  if (instability > 5) hazardLevel = 'HIGH'
  else if (instability > 3 || lidar < 1) hazardLevel = 'MODERATE'

  const hazardSummary =
    hazardLevel === 'HIGH'
      ? 'High structural instability. Consider SPHERICAL mode for protected transit.'
      : hazardLevel === 'MODERATE'
        ? 'Tight clearance or elevated instability nearby. Proceed slowly.'
        : 'No critical hazards at the current position.'

  let recommendedMode: OperatingMode = 'CRAWLING'
  if (hazardLevel === 'HIGH') recommendedMode = 'SPHERICAL'
  else if (lidar < 1.2) recommendedMode = 'ADAPTIVE'

  const recommendedRoute =
    confidence >= 50
      ? bearing === 'here'
        ? 'The signal is strongest here. Request operator verification.'
        : `Signals strengthen to the ${bearing}. Approach carefully and request operator verification.`
      : confidence >= 25
        ? `Weak signal. Continue a slow sweep to the ${bearing}.`
        : 'No strong signal. Continue the sweep.'

  return {
    survivorConfidence: confidence,
    recommendedMode: mode === 'TRANSFORMING' ? mode : recommendedMode,
    recommendedRoute,
    hazardSummary,
    hazardLevel,
    evidenceTags: tags,
    lastUpdated: now,
  }
}
