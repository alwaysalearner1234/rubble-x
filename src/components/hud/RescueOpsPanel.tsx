import { Hand, ShieldAlert, Wrench } from 'lucide-react'
import type { MissionState } from '../../types/rubblex'
import { store } from '../../simulation/missionStore'
import { canRequestDebrisClearance } from '../../simulation/safety'
import { Btn, PanelHeader, StatusChip } from './ds'

export default function RescueOpsPanel({ state }: { state: MissionState }) {
  const gate = canRequestDebrisClearance(state)
  const r = state.robot
  const pending = state.approvalRequest.pending && state.approvalRequest.kind === 'DEBRIS_CLEARANCE'

  return (
    <section className="glass-panel overflow-hidden">
      <PanelHeader
        section="04"
        title="Rescue Operations"
        right={
          <>
            <StatusChip variant="simulated" label="SIMULATED" />
            <StatusChip
              variant={r.gripperExtended ? 'warning' : 'default'}
              Icon={Wrench}
              label={r.gripperExtended ? 'GRIPPER EXTENDED' : 'GRIPPER STOWED'}
            />
          </>
        }
      />

      <div className="p-3 space-y-3">
        <div className="bg-amber/5 border border-amber/25 rounded-[8px] px-3 py-2 text-[10px] text-amber flex items-start gap-2">
          <ShieldAlert size={14} strokeWidth={2} className="shrink-0 mt-0.5" />
          <span>
            <strong>Loose, non-structural debris only.</strong> The robot never lifts or moves load-bearing or structural
            elements. Every clearance needs explicit operator approval.
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="glass-card p-2.5">
            <span className="text-[9px] text-muted uppercase tracking-widest block">Pod</span>
            <span className="text-[12px] font-semibold text-rx-text">
              {state.moduleBay.docked === 'DEBRIS_GRIPPER_POD' ? 'Debris Gripper' : state.moduleBay.docked === 'MEDICAL_POD' ? 'Medical (wrong pod)' : 'None docked'}
            </span>
          </div>
          <div className="glass-card p-2.5">
            <span className="text-[9px] text-muted uppercase tracking-widest block">Clearances approved</span>
            <span className="text-[22px] font-bold tabular leading-none text-rx-text">{state.debrisClearedCount}</span>
          </div>
        </div>

        <Btn
          variant="primary"
          onClick={() => store.requestDebrisClearance()}
          disabled={!gate.ok}
          Icon={Hand}
          className="w-full"
        >
          {pending ? 'Awaiting Approval…' : 'Request Loose Debris Clearance'}
        </Btn>
        {!gate.ok && !pending && <p className="text-[10px] text-muted">{gate.reason}</p>}

        {r.gripperExtended && (
          <Btn variant="warn" onClick={() => store.retractGripper()} Icon={Wrench} className="w-full">
            Retract Gripper
          </Btn>
        )}
      </div>
    </section>
  )
}
