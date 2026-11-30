export type ViewFilter = 'all' | 'mission' | 'robot' | 'sensors' | 'rescue' | 'medical' | 'report'

export const VIEW_LABELS: Record<ViewFilter, string> = {
  all: 'All Command',
  mission: '01 Mission Control',
  robot: '02 Robot & Transform',
  sensors: '03 Sensors & Detection',
  rescue: '04 Rescue Ops',
  medical: '05 Medical Reachback',
  report: '06 Mission Report',
}

const SHORT: Record<ViewFilter, { n: string; t: string }> = {
  all: { n: '', t: 'All' },
  mission: { n: '01', t: 'Mission' },
  robot: { n: '02', t: 'Robot' },
  sensors: { n: '03', t: 'Sensors' },
  rescue: { n: '04', t: 'Rescue' },
  medical: { n: '05', t: 'Medical' },
  report: { n: '06', t: 'Report' },
}

const GUARDRAILS = ['Simulated prototype', 'Loose non-structural debris only', 'First-aid reachback only — no surgery']

/** Segmented module tabs. Rendered inside the top bar. */
export default function ViewFilterBar({ active, onChange }: { active: ViewFilter; onChange: (v: ViewFilter) => void }) {
  const views = Object.keys(VIEW_LABELS) as ViewFilter[]
  return (
    <nav
      aria-label="Command views"
      className="flex items-center gap-0.5 p-0.5 rounded-[8px] bg-bg/70 border border-line ring-1 ring-inset ring-white/5 min-w-0 overflow-x-auto"
    >
      {views.map(v => {
        const on = active === v
        return (
          <button
            key={v}
            onClick={() => onChange(v)}
            title={VIEW_LABELS[v]}
            aria-label={VIEW_LABELS[v]}
            aria-current={on ? 'page' : undefined}
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 text-[12px] font-semibold px-2.5 h-8 rounded-[6px] border transition-all ${
              on
                ? 'border-cyan/50 bg-cyan/10 text-cyan shadow-[0_0_12px_rgba(56,189,248,0.25)]'
                : 'border-transparent text-muted hover:text-rx-text hover:bg-panel2'
            }`}
          >
            {SHORT[v].n && <span className="readout text-[11px] opacity-70">{SHORT[v].n}</span>}
            {SHORT[v].t}
          </button>
        )
      })}
    </nav>
  )
}

/** Always-visible scope guardrails under the top bar. */
export function GuardrailStrip() {
  return (
    <ul className="px-3 md:px-5 h-7 flex items-center gap-1.5 overflow-x-auto border-t border-line/60 bg-bg/40" aria-label="Scope guardrails">
      {GUARDRAILS.map(g => (
        <li key={g} className="shrink-0 text-[11px] text-amber border border-amber/30 bg-amber/5 rounded-[4px] px-2 leading-[18px] whitespace-nowrap">{g}</li>
      ))}
    </ul>
  )
}
