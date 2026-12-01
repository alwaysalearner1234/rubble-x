import { Hand, ShieldAlert, Wrench } from 'lucide-react'
import type { MissionState } from '../../types/rubblex'
import { store } from '../../simulation/missionStore'
import { GRIPPER_REACH_M, activeAction, canRequestDebrisClearance, isOperational } from '../../simulation/safety'
import { distToBox, remainingDebris } from '../../simulation/worldQueries'
import { actionCounts } from '../../simulation/report'
import ActionOutcome from './ActionOutcome'
import TargetPicker from './TargetPicker'
import { Btn, PanelHeader, StatusChip } from './ds'

export default function RescueOpsPanel({ state }: { state: MissionState }) {
  const gate = canRequestDebrisClearance(state)
  const r = state.robot
  const counts = actionCounts(state.actions, 'DEBRIS_CLEARANCE')
  const { x, z } = r.position
  const pending = state.approvalRequest.pending && state.approvalRequest.kind === 'DEBRIS_CLEARANCE'

  return (
    <section className="glass-panel overflow-hidden">
      <PanelHeader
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
        <div className="bg-amber/5 border border-amber/25 rounded-[8px] px-3 py-2 text-[11px] text-amber flex items-start gap-2">
          <ShieldAlert size={14} strokeWidth={2} className="shrink-0 mt-0.5" />
          <span>
            <strong>Loose, non-structural debris only.</strong> The robot never lifts or moves load-bearing or structural
            elements. Every clearance needs explicit operator approval.
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="glass-card p-2.5">
            <span className="text-[11px] text-muted uppercase tracking-widest block">Pod</span>
            <span className="text-[13px] font-semibold text-rx-text">
              {state.moduleBay.docked === 'DEBRIS_GRIPPER_POD' ? 'Debris Gripper' : state.moduleBay.docked === 'MEDICAL_POD' ? 'Medical (wrong pod)' : 'None docked'}
            </span>
          </div>
          <div className="glass-card p-2.5">
            <span className="text-[11px] text-muted uppercase tracking-widest block">Clearances completed</span>
            <span className="text-[22px] font-bold tabular leading-none text-rx-text">{counts.completed}</span>
            <span className="block text-[11px] text-muted mt-1">{counts.approved} approved · {counts.attempted} attempted</span>
          </div>
        </div>

        <TargetPicker
          title="Debris target"
          options={remainingDebris(state.clearedDebrisIds).map(d => ({ id: d.id, label: d.label, distanceM: distToBox(x, z, d) }))}
          selectedId={state.selectedDebrisId}
          rangeM={GRIPPER_REACH_M}
          emptyText="All loose debris has been cleared."
          disabled={!r.deployed || state.approvalRequest.pending || activeAction(state) !== null}
          onSelect={id => store.selectDebris(id)}
        />

        <Btn
          variant="primary"
          onClick={() => store.requestDebrisClearance()}
          disabled={!gate.ok}
          Icon={Hand}
          className="w-full"
        >
          {pending ? 'Awaiting Approval…' : 'Request Loose Debris Clearance'}
        </Btn>
        {!gate.ok && !pending && <p className="text-[11px] text-muted">{gate.reason}</p>}

        <ActionOutcome state={state} kind="DEBRIS_CLEARANCE" />

        {r.gripperExtended && (
          <Btn variant="warn" onClick={() => store.retractGripper()} disabled={!isOperational(r)} Icon={Wrench} className="w-full">
            Retract Gripper
          </Btn>
        )}
      </div>
    </section>
  )
}
