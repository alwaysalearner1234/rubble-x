import { BatteryMedium, Bot, CheckCircle, Compass, OctagonAlert, Radio, ScanSearch, TriangleAlert, Upload, User } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MissionState } from '../../types/rubblex'
import { store } from '../../simulation/missionStore'
import { nextStep, type NextStep } from '../../simulation/nextStep'
import { survivorStatus } from '../../simulation/survivorStatus'
import { Btn } from './ds'

const TONE: Record<NextStep['tone'], { Icon: LucideIcon; text: string; edge: string }> = {
  info: { Icon: Compass, text: 'text-cyan', edge: 'border-l-cyan' },
  warning: { Icon: TriangleAlert, text: 'text-amber', edge: 'border-l-amber' },
  critical: { Icon: OctagonAlert, text: 'text-red', edge: 'border-l-red' },
  nominal: { Icon: CheckCircle, text: 'text-green', edge: 'border-l-green' },
}

const levelText = (v: number) => (v > 50 ? 'NOMINAL' : v > 15 ? 'LOW' : 'CRITICAL')
const levelColor = (v: number) => (v > 50 ? 'text-green' : v > 15 ? 'text-amber' : 'text-red')

function Vital({ Icon, label, value, note, color = 'text-muted' }: {
  Icon: LucideIcon; label: string; value: string; note: string; color?: string
}) {
  return (
    <div className="min-w-0 px-4 py-3">
      <dt className="flex items-center gap-1.5 text-[12px] text-muted">
        <Icon size={16} strokeWidth={2} className="shrink-0" /> {label} <span className="text-[11px] text-cyan">SIM</span>
      </dt>
      <dd className="mt-1">
        <span className="block readout text-[18px] font-bold leading-tight text-rx-text">{value}</span>
        <span className={`block text-[11px] font-semibold ${color}`}>{note}</span>
      </dd>
    </div>
  )
}

/** Shown in every view: the suggested next step and the main robot values. */
export default function MissionStatusBar({ state }: { state: MissionState }) {
  const step = nextStep(state)
  const signal = survivorStatus(state)
  const { Icon, text, edge } = TONE[step.tone]
  const r = state.robot
  const battery = Math.round(Number.isFinite(r.battery) ? r.battery : 0)
  const lost = r.fault === 'COMMS_LOSS'

  return (
    <section aria-label="Mission status" className={`glass-panel overflow-hidden border-l-4 ${edge} grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]`}>
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 px-4 py-3">
        <Icon size={24} strokeWidth={2} className={`shrink-0 ${text}`} />
        <div className="flex-1 min-w-0" role="status">
          <p className="text-[12px] text-muted">Suggested next step · SIMULATED</p>
          <p className={`text-[18px] font-bold leading-tight ${text}`}>{step.title}</p>
          <p className="text-[13px] text-rx-text">{step.detail}</p>
        </div>
        {step.action === 'DEPLOY' && <Btn variant="primary" onClick={() => store.deploy()} Icon={Upload}>Deploy Robot</Btn>}
        {step.action === 'SCAN' && <Btn variant="primary" onClick={() => store.scan()} Icon={ScanSearch}>Run Sensor Scan</Btn>}
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-4 border-t xl:border-t-0 xl:border-l border-line">
        <Vital Icon={User} label="Survivor" value={`${state.ai.survivorConfidence}%`} note={signal.label} color={signal.level === 'NONE' ? 'text-muted' : 'text-amber'} />
        <Vital Icon={Radio} label="Link" value={`${r.linkQuality}%`} note={lost ? 'LINK LOST' : levelText(r.linkQuality)} color={levelColor(r.linkQuality)} />
        <Vital Icon={BatteryMedium} label="Battery" value={`${battery}%`} note={lost ? 'LAST KNOWN' : levelText(battery)} color={lost ? 'text-amber' : levelColor(battery)} />
        <Vital Icon={Bot} label="Speed" value={`${r.velocity.toFixed(2)} m/s`} note={lost ? 'LAST KNOWN' : r.operatingMode} color={lost ? 'text-amber' : 'text-cyan'} />
      </dl>
    </section>
  )
}
