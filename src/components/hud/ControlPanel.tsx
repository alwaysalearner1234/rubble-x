import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Circle, Footprints, Minimize2, OctagonAlert,
  RefreshCw, RotateCcw, RotateCw, ScanSearch, Upload, WifiOff, Zap, Hand, Bot, Move,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MissionState, OperatingMode } from '../../types/rubblex'
import { store } from '../../simulation/missionStore'
import { canMove, isHexapodMode, isOperational } from '../../simulation/safety'
import { Btn, PanelHeader, StatusChip } from './ds'
import TransformHUD from './TransformHUD'

interface Props { state: MissionState; showTransform?: boolean }

const MODES: { id: OperatingMode; label: string; Icon: LucideIcon }[] = [
  { id: 'CRAWLING', label: 'Crawling', Icon: Footprints },
  { id: 'ADAPTIVE', label: 'Adaptive', Icon: Minimize2 },
  { id: 'TRANSFORMING', label: 'Transforming', Icon: RefreshCw },
  { id: 'SPHERICAL', label: 'Spherical', Icon: Circle },
]

const TAP = 0.6 // seconds of motion per on-screen button press

export function EmergencyStopButton({ state, compact = false }: { state: MissionState; compact?: boolean }) {
  const engaged = state.robot.stopped || state.robot.fault !== null
  return (
    <button
      onClick={() => (engaged ? store.releaseStop() : store.emergencyStop())}
      aria-label={engaged ? 'Stop engaged, release' : 'Emergency stop'}
      className={`inline-flex items-center justify-center gap-2 border rounded-[8px] font-bold transition-colors ${
        engaged
          ? 'border-red bg-transparent text-red hover:bg-red/10'
          : 'border-red bg-red text-white hover:opacity-90'
      } ${compact ? 'px-3 py-1.5 text-[11px]' : 'px-3 py-2.5 text-[13px] w-full'}`}
    >
      <OctagonAlert size={compact ? 16 : 20} strokeWidth={2} className="shrink-0" />
      <span className={compact ? 'hidden lg:inline' : ''}>
        {engaged ? 'STOP ENGAGED - RELEASE [SPACE]' : 'EMERGENCY STOP [SPACE]'}
      </span>
      {compact && <span className="lg:hidden">{engaged ? 'RELEASE' : 'E-STOP'}</span>}
    </button>
  )
}

export default function ControlPanel({ state, showTransform = true }: Props) {
  const r = state.robot
  const move = canMove(r)
  const operational = isOperational(r)

  return (
    <section className="glass-panel overflow-hidden">
      <PanelHeader
        section="02"
        title="Robot Controls & Transformation"
        right={<StatusChip variant="simulated" label="SIMULATED" />}
      />

      <div className="p-3 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <Btn variant={r.deployed ? 'ghost' : 'primary'} onClick={() => store.deploy()} disabled={r.deployed} Icon={r.deployed ? Bot : Upload}>
            {r.deployed ? 'Deployed' : 'Deploy Robot'}
          </Btn>
          <Btn onClick={() => store.scan()} disabled={!operational || !isHexapodMode(r)} Icon={ScanSearch}>
            Run Sensor Scan
          </Btn>
        </div>

        {/* operating modes */}
        <div>
          <p className="text-[9px] text-muted uppercase tracking-widest mb-1.5">Operating mode</p>
          <div className="grid grid-cols-2 gap-1.5">
            {MODES.map(({ id, label, Icon }) => {
              const active = r.operatingMode === id
              return (
                <button
                  key={id}
                  onClick={() => store.requestMode(id)}
                  disabled={!operational}
                  aria-pressed={active}
                  className={`inline-flex items-center justify-center gap-2 border rounded-[8px] px-2 py-2 text-[11px] font-semibold uppercase tracking-wide transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                    active ? 'border-cyan/60 bg-cyan/10 text-cyan' : 'border-line bg-panel2 text-muted hover:text-rx-text hover:border-cyan/40'
                  }`}
                >
                  <Icon size={14} strokeWidth={2} />
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        {showTransform && <TransformHUD state={state} />}

        {/* movement pad */}
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Move size={12} strokeWidth={2} className="text-muted" />
            <span className="text-[9px] text-muted uppercase tracking-widest">Movement · W/S · A/D turn · Q/E strafe</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 max-w-[190px] mx-auto">
            <Btn onClick={() => store.rotate('ccw', TAP)} disabled={!move} Icon={RotateCcw} ariaLabel="Turn left">{''}</Btn>
            <Btn onClick={() => store.move('forward', TAP)} disabled={!move} Icon={ArrowUp} ariaLabel="Move forward">{''}</Btn>
            <Btn onClick={() => store.rotate('cw', TAP)} disabled={!move} Icon={RotateCw} ariaLabel="Turn right">{''}</Btn>
            <Btn onClick={() => store.move('strafeLeft', TAP)} disabled={!move} Icon={ArrowLeft} ariaLabel="Strafe left">{''}</Btn>
            <Btn onClick={() => store.move('backward', TAP)} disabled={!move} Icon={ArrowDown} ariaLabel="Move backward">{''}</Btn>
            <Btn onClick={() => store.move('strafeRight', TAP)} disabled={!move} Icon={ArrowRight} ariaLabel="Strafe right">{''}</Btn>
          </div>
        </div>

        {/* faults */}
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Zap size={12} strokeWidth={2} className="text-muted" />
            <span className="text-[9px] text-muted uppercase tracking-widest">Fault simulation</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Btn variant="warn" onClick={() => store.triggerFault('MOTOR_FAULT')} disabled={r.fault !== null} Icon={Zap}>Motor Fault</Btn>
            <Btn variant="warn" onClick={() => store.triggerFault('COMMS_LOSS')} disabled={r.fault !== null} Icon={WifiOff}>Comms Loss</Btn>
          </div>
        </div>

        {r.fault && (
          <Btn variant="ghost" onClick={() => store.releaseStop()} Icon={Hand} className="w-full">Clear Fault</Btn>
        )}

        <EmergencyStopButton state={state} />

        <div className="flex gap-2">
          <Btn variant="ghost" onClick={() => store.reset()} Icon={RotateCcw} className="flex-1">Reset Mission</Btn>
        </div>
        <p className="text-[9px] text-muted border-t border-line pt-2">
          SPACE toggles the software emergency stop. This is a simulation control, not a certified safety system.
        </p>
      </div>
    </section>
  )
}
