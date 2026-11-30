import { Eye, Thermometer, AudioWaveform, Cloud, Radio } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MissionState, SensorReading } from '../../types/rubblex'
import { StatusChip, PanelHeader, C } from './ds'

interface Props { state: MissionState }

// Map each sensor to a Lucide icon
const SENSOR_ICONS: Record<string, LucideIcon> = {
  OPTICAL:     Eye,
  THERMAL:     Thermometer,
  ACOUSTIC:    AudioWaveform,
  'CO₂':       Cloud,
  INSTABILITY: Radio,
  LIDAR:       Radio,
}

function statusVariant(s: SensorReading['status']): 'nominal' | 'warning' | 'critical' | 'simulated' | 'active' | 'default' {
  if (s === 'SIGNAL' || s === 'PATTERN') return 'warning'
  if (s === 'WARNING' || s === 'STALE')  return 'warning'
  if (s === 'ERROR')    return 'critical'
  if (s === 'ACTIVE')   return 'active'
  return 'default'
}

function readingColor(s: SensorReading['status']): string {
  if (s === 'SIGNAL' || s === 'PATTERN') return C.amber
  if (s === 'WARNING' || s === 'ERROR')  return C.red
  if (s === 'ACTIVE')                    return C.cyan
  return C.muted
}

/** Says whether a reading is live. Every reading shows this. */
function feedLabel(r: SensorReading): string {
  if (r.status === 'IDLE') return 'NOT STARTED'
  if (r.status === 'ERROR') return 'NO DATA'
  if (r.status === 'STALE') return `LAST KNOWN · ${Math.max(0, Math.round((Date.now() - r.updatedAt) / 1000))}s AGO`
  return 'LIVE'
}

function SensorCard({ reading }: { reading: SensorReading }) {
  const color = readingColor(reading.status)
  const val   = typeof reading.value === 'number'
    ? `${reading.value}`
    : String(reading.value)
  const Icon = SENSOR_ICONS[reading.label] ?? Eye

  return (
    <div className="glass-card p-2.5 flex flex-col gap-1.5">
      {/* header row */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5">
          <Icon size={12} strokeWidth={2} style={{ color }} />
          <span className="text-[12px] font-semibold text-rx-text">{reading.label}</span>
        </div>
        <StatusChip variant="simulated" label="SIM" />
      </div>

      {/* value */}
      <div className="flex items-baseline gap-1">
        <strong className="text-[20px] font-bold readout leading-none" style={{ color }}>{val}</strong>
        {typeof reading.value === 'number' && (
          <span className="text-[11px] text-muted">{reading.unit}</span>
        )}
      </div>

      {/* status chip */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusChip variant={statusVariant(reading.status)} label={reading.status} size="sm" />
        <span className="text-[11px] text-muted">{feedLabel(reading)}</span>
      </div>
    </div>
  )
}

export default function SensorPanel({ state }: Props) {
  const { sensors } = state
  const readings = [sensors.optical, sensors.thermal, sensors.acoustic, sensors.co2, sensors.instability, sensors.lidar]

  return (
    <section className="glass-panel overflow-hidden">
      <PanelHeader
        title="Sensor Intelligence"
        right={<StatusChip variant="simulated" label="SIMULATED INPUTS" />}
      />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3">
        {readings.map(r => <SensorCard key={r.label} reading={r} />)}
      </div>
    </section>
  )
}
