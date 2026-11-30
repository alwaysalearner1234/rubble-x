import { Package, Stethoscope, Unplug, Wrench } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MissionState, ModulePod } from '../../types/rubblex'
import { store } from '../../simulation/missionStore'
import { canDockModule } from '../../simulation/safety'
import { PanelHeader, StatusChip } from './ds'

interface PodOption {
  id: ModulePod
  label: string
  description: string
  Icon: LucideIcon
  accent: string
}

const PODS: PodOption[] = [
  { id: 'DETACHED', label: 'Detached', description: 'Bay empty. Required before transforming to a sphere.', Icon: Unplug, accent: 'text-muted' },
  { id: 'MEDICAL_POD', label: 'Medical Pod', description: 'First-aid kit delivery only. No surgery, no diagnosis.', Icon: Stethoscope, accent: 'text-green' },
  { id: 'DEBRIS_GRIPPER_POD', label: 'Debris Gripper Pod', description: 'Loose, non-structural debris only. Approval required.', Icon: Wrench, accent: 'text-amber' },
]

export default function ModuleBaySelector({ state }: { state: MissionState }) {
  const docked = state.moduleBay.docked
  const gate = canDockModule(state)

  return (
    <section className="glass-panel overflow-hidden">
      <PanelHeader
        section="02"
        title="Magnetic Module Bay"
        right={
          <>
            <StatusChip variant="simulated" label="SIM" />
            <StatusChip
              variant={docked === 'MEDICAL_POD' ? 'nominal' : docked === 'DEBRIS_GRIPPER_POD' ? 'warning' : 'default'}
              Icon={Package}
              label={docked === 'DETACHED' ? 'DETACHED' : 'DOCKED'}
            />
          </>
        }
      />
      <div className="p-3 space-y-2">
        <div className="grid gap-2">
          {PODS.map(({ id, label, description, Icon, accent }) => {
            const active = docked === id
            return (
              <button
                key={id}
                onClick={() => store.dockModule(id)}
                disabled={!gate.ok}
                aria-pressed={active}
                className={`w-full text-left border rounded-[8px] px-3 py-2.5 flex items-center gap-3 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                  active ? 'border-cyan/50 bg-cyan/5' : 'border-line bg-panel2 hover:border-cyan/30'
                }`}
              >
                <Icon size={18} strokeWidth={2} className={`shrink-0 ${active ? accent : 'text-muted'}`} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[12px] font-semibold text-rx-text">{label}</span>
                  <span className="block text-[10px] text-muted leading-snug">{description}</span>
                </span>
                {active && <StatusChip variant="active" label="ACTIVE" />}
              </button>
            )
          })}
        </div>
        {!gate.ok && <p className="text-[10px] text-amber">{gate.reason}</p>}
      </div>
    </section>
  )
}
