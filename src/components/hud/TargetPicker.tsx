import { Crosshair } from 'lucide-react'

export interface TargetOption {
  id: string
  label: string
  distanceM: number
}

interface Props {
  title: string
  options: TargetOption[]
  selectedId: string | null
  rangeM: number
  emptyText: string
  disabled: boolean
  onSelect: (id: string | null) => void
}

/** Choose one target. Nothing is preselected. Choosing the selected target again clears it. */
export default function TargetPicker({ title, options, selectedId, rangeM, emptyText, disabled, onSelect }: Props) {
  return (
    <div role="group" aria-label={title} className="space-y-1.5">
      <p className="text-[11px] text-muted uppercase tracking-widest">{title} · range {rangeM} m</p>
      {options.length === 0 && <p className="text-[11px] text-muted">{emptyText}</p>}
      {options.map(o => {
        const active = o.id === selectedId
        const inRange = o.distanceM <= rangeM
        return (
          <button
            key={o.id}
            onClick={() => onSelect(active ? null : o.id)}
            disabled={disabled}
            aria-pressed={active}
            className={`w-full text-left border rounded-[8px] px-2.5 py-2 flex items-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
              active ? 'border-cyan/60 bg-cyan/10' : 'border-line bg-panel2 hover:border-cyan/40'
            }`}
          >
            <Crosshair size={14} strokeWidth={2} className={active ? 'text-cyan' : 'text-muted'} />
            <span className="flex-1 min-w-0 text-[12px] text-rx-text">
              {o.label} <span className="readout text-muted">({o.id})</span>
            </span>
            <span className={`readout text-[11px] shrink-0 ${inRange ? 'text-green' : 'text-amber'}`}>
              {o.distanceM.toFixed(2)} m · {inRange ? 'IN RANGE' : 'TOO FAR'}
            </span>
          </button>
        )
      })}
    </div>
  )
}
