import { Bot, Footprints, Minimize2, Radio, RefreshCw, Circle, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MissionState } from '../../types/rubblex'
import { StatusChip, PanelHeader, ProgressBar, C } from './ds'
import { RadialGauge } from './gauges'

interface Props { state: MissionState }

function TelemetryCard({
  label, value, unit, sub, progress, tone,
}: {
  label: string
  value: string
  unit?: string
  sub: string
  progress?: number
  tone?: 'level' | 'mapping'
}) {
  return (
    <div className="glass-card p-3 flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] text-muted tracking-[1.2px] uppercase font-medium truncate">{label}</span>
        <span className="text-[11px] text-cyan border border-cyan/30 rounded-[4px] px-1 shrink-0">SIM</span>
      </div>
      <div className="flex items-baseline gap-1">
        <strong className="readout text-[20px] font-bold leading-none text-rx-text">{value}</strong>
        {unit && <span className="text-[12px] text-muted">{unit}</span>}
      </div>
      <span className="text-[11px] text-muted truncate">{sub}</span>
      {progress !== undefined && <ProgressBar value={progress} tone={tone} />}
    </div>
  )
}

const MODE_ICON: Record<string, LucideIcon> = {
  CRAWLING: Footprints,
  ADAPTIVE: Minimize2,
  TRANSFORMING: RefreshCw,
  SPHERICAL: Circle,
}

export default function TelemetryPanel({ state }: Props) {
  const { robot, missionPhase } = state
  const critical = missionPhase === 'STOPPED' || missionPhase === 'FAULT'
  const statusVariant = critical ? ('critical' as const) : missionPhase === 'ALERT' ? ('warning' as const) : robot.deployed ? ('nominal' as const) : ('default' as const)
  const StatusIcon = critical ? Zap : robot.deployed ? Bot : Radio
  const label = robot.fault ? robot.fault.replace('_', ' ') : missionPhase === 'STOPPED' ? 'E-STOP' : missionPhase
  const ModeIcon = MODE_ICON[robot.operatingMode] ?? Footprints

  return (
    <section className="glass-panel overflow-hidden">
      <PanelHeader
        title="Mission Telemetry"
        right={<StatusChip variant={statusVariant} Icon={StatusIcon} label={label} pulse={robot.deployed && !critical} />}
      />

      {robot.fault === 'COMMS_LOSS' && (
        <p className="mx-3 mt-3 text-[11px] text-amber">Link lost. Battery, position and other robot values are last known, not live.</p>
      )}

      <div className="glass-card mx-3 mt-3 p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] text-muted tracking-[1.2px] uppercase font-medium">Core gauges</span>
          <span className="text-[11px] text-cyan border border-cyan/30 rounded-[4px] px-1">SIM</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <RadialGauge
            label="Battery"
            value={robot.battery}
            readout={`${Math.round(Number.isFinite(robot.battery) ? robot.battery : 0)}`}
            color={robot.battery > 50 ? C.green : robot.battery > 15 ? C.amber : C.red}
            caption={robot.battery > 50 ? 'NOMINAL' : robot.battery > 15 ? 'LOW' : 'CRITICAL'}
          />
          <RadialGauge label="Explored" value={state.missionProgress} readout={`${state.missionProgress}`} color={C.cyan} caption="MAPPING" />
          <RadialGauge
            label="Transform"
            value={robot.transformationProgress}
            readout={`${Math.round(robot.transformationProgress)}`}
            color={robot.operatingMode === 'SPHERICAL' ? C.green : C.amber}
            caption={robot.operatingMode === 'SPHERICAL' ? 'SEALED' : robot.operatingMode === 'TRANSFORMING' ? 'ACTIVE' : 'HEXAPOD'}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 p-3">
        <TelemetryCard label="Comms Link" value={`${robot.linkQuality}`} unit="%" sub="Signal quality" progress={robot.linkQuality} />
        <TelemetryCard label="Velocity" value={robot.velocity.toFixed(2)} unit="m/s" sub={robot.stopped ? 'Stopped' : 'Simulated speed'} />
        <TelemetryCard label="Travel" value={robot.distanceTravelled.toFixed(1)} unit="m" sub={`${robot.exploredCells.size} cells mapped`} />
        <TelemetryCard label="Position" value={`${robot.position.x.toFixed(1)}, ${robot.position.z.toFixed(1)}`} sub="World X, Z" />
      </div>
      <div className="px-3 pb-3 flex flex-wrap items-center gap-2">
        <ModeIcon size={14} strokeWidth={2} className="text-cyan" />
        <span className="text-[11px] text-muted uppercase tracking-widest">Mode</span>
        <StatusChip variant="info" label={robot.operatingMode} />
        <span className="ml-auto"><StatusChip variant="simulated" label="SIMULATED" /></span>
      </div>
    </section>
  )
}
