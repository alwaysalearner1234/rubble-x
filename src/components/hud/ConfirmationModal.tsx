import { useEffect, useRef } from 'react'
import { AlertTriangle, CheckCircle, Hand, ShieldCheck, User, XCircle } from 'lucide-react'
import type { MissionState } from '../../types/rubblex'
import { store } from '../../simulation/missionStore'
import { DROP_RANGE_M, GRIPPER_REACH_M, distanceToTarget } from '../../simulation/safety'
import { C, StatusChip } from './ds'
import { MiniBar } from './gauges'

const COPY = {
  DEBRIS_CLEARANCE: {
    title: 'Loose Debris Clearance',
    risk: 'Clearing loose debris can shift neighbouring material. Only loose, non-structural debris is in scope. The robot never lifts load-bearing or structural elements.',
  },
  FIRST_AID_DELIVERY: {
    title: 'First-Aid Supply Delivery',
    risk: 'Deploys a first-aid kit from the MEDICAL POD only. No surgical action and no diagnosis. A qualified professional must direct any care.',
  },
} as const

/** Human-in-the-Loop approval modal. Nothing executes until the operator approves here. */
export default function ConfirmationModal({ state }: { state: MissionState }) {
  const req = state.approvalRequest
  const rejectRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (req.pending) rejectRef.current?.focus() // default focus on the safe choice
  }, [req.pending])

  const target = state.actions.find(a => a.id === req.actionId)?.target
  if (!req.pending || !req.kind || !target) return null
  const copy = COPY[req.kind]
  const pct = state.ai.survivorConfidence

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(5,10,16,0.78)', backdropFilter: 'blur(10px)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="approval-title"
    >
      <div
        className="modal-in bg-[#111922]/90 backdrop-blur-xl ring-1 ring-inset ring-white/5 rounded-[12px] max-w-[500px] w-full overflow-hidden"
        style={{ border: '1px solid #F59E0B', boxShadow: '0 0 56px rgba(245,158,11,0.18), 0 8px 32px rgba(0,0,0,0.6)' }}
      >
        <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle size={18} strokeWidth={2} className="text-amber shrink-0" />
              <h3 id="approval-title" className="text-amber font-bold tracking-[1.4px] text-[14px] uppercase">
                {copy.title}
              </h3>
            </div>
            <p className="text-[11px] text-muted tracking-widest uppercase">Human-in-the-loop · simulated prototype</p>
          </div>
          <StatusChip variant="warning" Icon={Hand} label="APPROVAL REQUIRED" size="md" />
        </div>

        <div className="px-5 py-4 space-y-3">
          <p className="text-rx-text text-[14px] leading-relaxed">{req.description}</p>

          <div className="glass-card p-2.5">
            <span className="block text-[11px] text-muted uppercase tracking-widest">
              {req.kind === 'DEBRIS_CLEARANCE' ? 'Debris target' : 'Drop-off point'}
            </span>
            <span className="text-[13px] text-rx-text font-semibold">{target.label} ({target.id})</span>
            <span className="readout block text-[11px] text-muted">
              X {target.position[0].toFixed(1)}, Z {target.position[2].toFixed(1)} · {distanceToTarget(state, target).toFixed(1)} m away
              {' '}(limit {req.kind === 'DEBRIS_CLEARANCE' ? GRIPPER_REACH_M : DROP_RANGE_M} m)
            </span>
          </div>

          <div className="glass-card p-3">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle size={14} strokeWidth={2} className="text-amber" />
              <strong className="text-amber text-[12px] uppercase tracking-wide">Risk warning</strong>
            </div>
            <p className="text-[12px] text-muted">{copy.risk}</p>
            <p className="text-[12px] text-muted mt-1">This simulation does not validate access, structural stability or safety.</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="glass-card p-2.5 flex items-start gap-2">
              <ShieldCheck size={14} strokeWidth={2} className="text-green shrink-0 mt-0.5" />
              <div>
                <span className="block text-[11px] text-muted uppercase tracking-widest">Scope</span>
                <span className="text-[12px] text-rx-text font-semibold">{req.kind === 'DEBRIS_CLEARANCE' ? 'Loose, non-structural debris only' : 'First-aid kit only · no surgery'}</span>
              </div>
            </div>
            <div className="glass-card p-2.5 flex items-start gap-2">
              <Hand size={14} strokeWidth={2} className="text-amber shrink-0 mt-0.5" />
              <div>
                <span className="block text-[11px] text-muted uppercase tracking-widest">Authority</span>
                <span className="text-[12px] text-rx-text font-semibold">Operator approval required</span>
              </div>
            </div>
          </div>

          <div className="rounded-[8px] p-3 flex items-center gap-3 bg-amber/5 border border-amber/30">
            <User size={20} strokeWidth={1.5} className="text-amber shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] text-muted uppercase tracking-widest">Simulated survivor confidence</span>
                <span className="readout text-amber text-[20px] font-bold">{pct}%</span>
              </div>
              <MiniBar value={pct} color={C.amber} label="ILLUSTRATIVE ONLY · NOT A PROBABILITY" />
            </div>
          </div>
        </div>
        <div className="px-5 py-4 border-t border-line flex gap-3">
          <button
            ref={rejectRef}
            className="flex-1 inline-flex items-center justify-center gap-2 border border-line bg-panel2 text-muted rounded-[8px] px-4 py-2.5 text-[13px] font-semibold hover:border-red hover:text-red transition-colors"
            onClick={() => store.confirmApproval(false)}
          >
            <XCircle size={16} strokeWidth={2} />
            Reject
          </button>
          <button
            className="flex-1 inline-flex items-center justify-center gap-2 border border-amber bg-amber text-[#1b1208] rounded-[8px] px-4 py-2.5 text-[13px] font-bold hover:opacity-90 transition-opacity"
            onClick={() => store.confirmApproval(true)}
          >
            <CheckCircle size={16} strokeWidth={2} />
            Approve attempt
          </button>
        </div>
      </div>
    </div>
  )
}
