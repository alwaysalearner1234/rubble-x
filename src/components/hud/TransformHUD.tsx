import { Circle, Footprints } from 'lucide-react'
import type { MissionState } from '../../types/rubblex'
import { store } from '../../simulation/missionStore'
import { transformStage } from '../../simulation/robotMode'
import { isOperational } from '../../simulation/safety'
import { Btn, StatusChip } from './ds'
import { TransformStepper } from './gauges'

/** Live 0–100 % transformation progress with the five named stages. */
export default function TransformHUD({ state }: { state: MissionState }) {
  const r = state.robot
  const p = Math.round(r.transformationProgress)
  const stage = transformStage(r.transformationProgress)
  const active = r.operatingMode === 'TRANSFORMING'
  const toSphere = r.operatingMode === 'SPHERICAL' ? false : active ? r.transformTarget === 100 : true
  const canAct = isOperational(r)

  return (
    <div className="glass-card p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted uppercase tracking-widest">Transformation</span>
        <StatusChip
          variant={active ? 'warning' : r.operatingMode === 'SPHERICAL' ? 'nominal' : 'default'}
          label={active ? (r.transformTarget === 100 ? 'FOLDING' : 'UNFOLDING') : r.operatingMode === 'SPHERICAL' ? 'SEALED' : 'HEXAPOD'}
          pulse={active}
        />
      </div>

      <div className="flex items-baseline gap-2">
        <strong className="readout text-[28px] font-bold leading-none text-rx-text">{p}</strong>
        <span className="text-[13px] text-muted">%</span>
        <span className="ml-auto text-[12px] text-cyan font-semibold text-right">{active ? stage.label : r.operatingMode === 'SPHERICAL' ? 'Sphere locked' : 'Ready'}</span>
      </div>

      <div className="h-1.5 bg-bg rounded-full overflow-hidden">
        <div className="h-full bg-cyan rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(56,189,248,0.7)]" style={{ width: `${p}%` }} />
      </div>

      <TransformStepper progress={r.transformationProgress} showLabels={false} />

      <Btn
        variant="default"
        onClick={() => store.startTransform()}
        disabled={!canAct}
        Icon={toSphere ? Circle : Footprints}
        className="w-full"
      >
        {active ? (r.transformTarget === 100 ? 'Reverse: Unfold to Hexapod' : 'Reverse: Transform to Sphere') : toSphere ? 'Transform to Sphere' : 'Unfold to Hexapod'}
      </Btn>
      <p className="text-[11px] text-muted">
        Detach any mission pod first. Takes about 3 s. Simulated transformation, not a validated mechanism.
      </p>
    </div>
  )
}
