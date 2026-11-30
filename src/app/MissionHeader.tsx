import { Bot, FileText, Radio, ShieldAlert, Zap } from 'lucide-react'
import type { MissionState } from '../types/rubblex'
import { StatusChip } from '../components/hud/ds'
import { EmergencyStopButton } from '../components/hud/ControlPanel'

interface Props {
  state: MissionState
  onReport: () => void
}

export default function MissionHeader({ state, onReport }: Props) {
  const phase = state.missionPhase
  const fault = phase === 'FAULT'
  const stopped = phase === 'STOPPED'
  const critical = fault || stopped
  const label = fault ? 'FAULT ACTIVE' : stopped ? 'E-STOP' : 'SIMULATION ONLINE'

  return (
    <div className="h-14 px-3 md:px-5 flex items-center justify-between gap-3">
      {/* brand */}
      <div className="flex items-center gap-3 min-w-0">
        <img src="/logo.png" alt="RUBBLE-X" className="h-9 w-auto shrink-0 rounded-[8px] object-contain" />
        <div className="min-w-0 hidden sm:block">
          <strong className="block tracking-[2.5px] text-[14px] text-rx-text font-bold leading-tight">RUBBLE-X</strong>
          <small className="block text-muted text-[11px] tracking-[0.5px] xl:tracking-[1.6px] uppercase font-medium leading-tight truncate">Rescue Command System</small>
        </div>
      </div>

      {/* status + actions */}
      <div className="flex items-center gap-2 min-w-0">
        <span className="hidden sm:inline-flex">
          <StatusChip variant="warning" Icon={ShieldAlert} label="SIMULATED / PROTOTYPE" />
        </span>
        <span className="sm:hidden">
          <StatusChip variant="warning" Icon={ShieldAlert} label="SIM" />
        </span>
        <span className="hidden lg:inline-flex">
          <StatusChip variant={critical ? 'critical' : 'nominal'} Icon={critical ? Zap : Radio} label={label} pulse={!critical} />
        </span>
        <span className="hidden xl:inline-flex items-center gap-1.5 border border-line rounded-[4px] px-2 py-0.5 text-[11px] text-muted font-semibold uppercase tracking-wide">
          <Bot size={12} strokeWidth={2} className="text-cyan" /> MISSION RX-042
        </span>
        <button
          onClick={onReport}
          className="inline-flex items-center gap-1.5 border border-line bg-panel2 rounded-[8px] px-2.5 py-1.5 text-[12px] font-semibold text-rx-text hover:border-cyan transition-colors"
        >
          <FileText size={14} strokeWidth={2} className="text-cyan" />
          <span className="hidden xl:inline">Generate Mission Report</span>
          <span className="xl:hidden">Report</span>
        </button>
        <EmergencyStopButton state={state} compact />
      </div>
    </div>
  )
}
