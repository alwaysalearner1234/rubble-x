import type { ActionStatus, ApprovalKind, MissionState } from '../../types/rubblex'
import { ACTION_DURATION_MS } from '../../simulation/missionStore'
import { C, StatusChip } from './ds'
import { MiniBar } from './gauges'

const STEPS: ActionStatus[] = ['APPROVED', 'ATTEMPTED', 'COMPLETED']

const VARIANT = {
  REQUESTED: 'warning',
  REJECTED: 'default',
  CANCELLED: 'default',
  APPROVED: 'info',
  ATTEMPTED: 'info',
  COMPLETED: 'nominal',
  FAILED: 'critical',
} as const

/** Latest action of one kind. Approved, attempted and completed are shown as separate steps. */
export default function ActionOutcome({ state, kind }: { state: MissionState; kind: ApprovalKind }) {
  const action = state.actions.find(a => a.target.kind === kind)
  if (!action) return null
  const reached = (step: ActionStatus) => action.history.some(h => h.status === step)

  return (
    <div className="glass-card p-2.5 space-y-2" role="status">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-rx-text">{action.target.label} <span className="readout text-muted">({action.target.id})</span></span>
        <StatusChip variant={VARIANT[action.status]} label={action.status} />
      </div>
      <ol className="grid grid-cols-3 gap-1.5 text-center">
        {STEPS.map(step => (
          <li
            key={step}
            className={`border rounded-[4px] py-1 text-[11px] font-semibold tracking-wide ${reached(step) ? 'border-green/40 bg-green/10 text-green' : 'border-line text-muted'}`}
          >
            {reached(step) ? '✓' : '–'} {step}
          </li>
        ))}
      </ol>
      {action.status === 'ATTEMPTED' && (
        <MiniBar value={(action.elapsedMs / ACTION_DURATION_MS) * 100} color={C.cyan} label="Attempt in progress · SIM" />
      )}
      <p className={`text-[11px] ${action.status === 'FAILED' ? 'text-red' : 'text-muted'}`}>
        {action.history[action.history.length - 1].note}
      </p>
    </div>
  )
}
