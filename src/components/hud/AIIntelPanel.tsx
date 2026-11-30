import { AlertTriangle, AudioWaveform, Cloud, Compass, Thermometer, User } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MissionState } from '../../types/rubblex'
import { survivorStatus } from '../../simulation/survivorStatus'
import { C, PanelHeader, StatusChip } from './ds'
import { SegmentedRing, SignalTrace } from './gauges'

const TAG_ICONS: Record<string, LucideIcon> = {
  THERMAL: Thermometer,
  ACOUSTIC: AudioWaveform,
  'CO₂': Cloud,
  'UNSTABLE DEBRIS': AlertTriangle,
}

/** Survivor Confidence Gauge. The value is clamped to 0–100 and is illustrative. */
function ConfidenceGauge({ value, stale }: { value: number; stale: boolean }) {
  const pct = Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0
  const color = pct >= 50 ? C.amber : pct >= 25 ? C.cyan : C.green
  const level = pct >= 50 ? 'ELEVATED' : pct >= 25 ? 'WEAK SIGNAL' : 'LOW'
  const variant = pct >= 50 ? ('warning' as const) : pct >= 25 ? ('info' as const) : ('nominal' as const)
  const Icon = pct >= 50 ? AlertTriangle : pct >= 25 ? AudioWaveform : User
  const rising = pct >= 25 && !stale
  return (
    <div className="flex items-center gap-4">
      <SegmentedRing value={pct} color={color} ariaLabel="Survivor confidence (simulated)">
        <span className="readout text-[30px] font-bold leading-none" style={{ color }}>{pct}</span>
        <span className="text-[11px] text-muted tracking-widest mt-0.5">% · SIM</span>
      </SegmentedRing>
      <div className="flex-1 min-w-0 space-y-2">
        <StatusChip variant={variant} Icon={Icon} label={`${stale ? 'LAST KNOWN' : 'CONFIDENCE'} ${level}`} size="md" pulse={rising} />
        <div>
          <SignalTrace active={rising} intensity={pct} color={color} />
          <p className="text-[11px] text-muted leading-snug">
            {stale ? 'NO LIVE TRACE · ' : rising ? 'SIMULATED SIGNAL TRACE · ' : 'NO SIGNAL TRACE · '}NOT A VITAL SIGN
          </p>
        </div>
        <p className="text-[11px] text-muted">ILLUSTRATIVE SCORE, NOT A PROBABILITY</p>
      </div>
    </div>
  )
}
export default function AIIntelPanel({ state }: { state: MissionState }) {
  const { ai } = state
  const status = survivorStatus(state)
  const located = status.level !== 'NONE'
  const hazardColor = ai.hazardLevel === 'HIGH' ? C.red : ai.hazardLevel === 'MODERATE' ? C.amber : C.muted

  return (
    <section className="glass-panel overflow-hidden">
      <PanelHeader
        title="Survivor Intelligence"
        right={
          <>
            <StatusChip variant="simulated" label="SIM" />
            <StatusChip variant={located ? 'warning' : 'default'} Icon={User} label={status.label} pulse={status.level === 'MARKED' && !status.stale} />
          </>
        }
      />
      <div className="p-3 space-y-3">
        <div className={`rounded-[8px] p-3 border ${located ? 'border-amber/30 bg-[#1e1a0f]' : 'border-line bg-panel2'}`}>
          <ConfidenceGauge value={ai.survivorConfidence} stale={status.stale} />
          <p className="text-[11px] text-muted mt-2">{status.detail}</p>
          <div className="flex flex-wrap gap-1.5 mt-3 min-h-[22px]">
            {ai.evidenceTags.length === 0 && <span className="text-[11px] text-muted">No modality evidence yet.</span>}
            {ai.evidenceTags.map(tag => {
              const Icon = TAG_ICONS[tag] ?? User
              return (
                <span key={tag} className="inline-flex items-center gap-1 text-[11px] text-cyan border border-cyan/30 bg-cyan/10 rounded-[4px] px-2 py-0.5 font-semibold uppercase">
                  <Icon size={11} strokeWidth={2} /> {tag}
                </span>
              )
            })}
          </div>
        </div>

        {status.stale && <p className="text-[11px] text-amber">Link lost. The advice below uses the last readings received and is not live.</p>}
        <div className="grid grid-cols-2 gap-2">
          <div className="glass-card p-2.5">
            <span className="text-[11px] text-muted uppercase tracking-widest block mb-1">Advised mode</span>
            <span className="text-cyan text-[13px] font-bold">{ai.recommendedMode}</span>
          </div>
          <div className="glass-card p-2.5">
            <span className="text-[11px] text-muted uppercase tracking-widest block mb-1">Hazard level</span>
            <span className="text-[13px] font-bold" style={{ color: hazardColor }}>{ai.hazardLevel}</span>
          </div>
        </div>

        <div className="glass-card p-2.5 flex items-start gap-2">
          <Compass size={14} strokeWidth={2} className="text-cyan shrink-0 mt-0.5" />
          <span className="text-[12px] text-rx-text">{ai.recommendedRoute}</span>
        </div>
        <div className="glass-card p-2.5 flex items-start gap-2">
          <AlertTriangle size={14} strokeWidth={2} className="shrink-0 mt-0.5" style={{ color: hazardColor }} />
          <span className="text-[12px]" style={{ color: hazardColor }}>{ai.hazardSummary}</span>
        </div>

        <p className="text-[11px] text-muted border-t border-line pt-2">
          Advisory text comes from a simulated rule set, not a trained model. A trained rescue professional must verify every finding.
        </p>
      </div>
    </section>
  )
}
