/**
 * RUBBLE-X animated gauges. Purely presentational. Every input is clamped so NaN never reaches the SVG.
 */
import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { TRANSFORM_STAGES, transformStage } from '../../simulation/robotMode'

export const clampPct = (v: number) => (Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0)

// ── 270° radial arc gauge ────────────────────────────────────
interface RadialProps {
  value: number
  color: string
  label: string
  /** Big readout inside the arc, e.g. "78". */
  readout: string
  unit?: string
  size?: number
  caption?: string
}

export function RadialGauge({ value, color, label, readout, unit = '%', size = 92, caption }: RadialProps) {
  const pct = clampPct(value)
  const r = 36
  const circ = 2 * Math.PI * r
  const arc = circ * 0.75
  return (
    <div className="flex flex-col items-center gap-1 min-w-0">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" width={size} height={size} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
          <g transform="rotate(135 50 50)" fill="none" strokeLinecap="round">
            <circle cx="50" cy="50" r={r} stroke="#263342" strokeWidth="7" strokeDasharray={`${arc} ${circ}`} />
            <circle
              cx="50" cy="50" r={r}
              stroke={color} strokeWidth="7"
              strokeDasharray={`${(arc * pct) / 100} ${circ}`}
              className="transition-all duration-300"
              style={{ filter: `drop-shadow(0 0 4px ${color}88)` }}
            />
          </g>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
          <span className="readout text-[18px] font-bold leading-none text-rx-text">{readout}</span>
          <span className="text-[11px] text-muted leading-none mt-0.5">{unit}</span>
        </div>
      </div>
      <span className="text-[11px] text-muted tracking-[1.2px] uppercase font-medium">{label}</span>
      {caption && <span className="text-[11px] font-semibold tracking-wide uppercase" style={{ color }}>{caption}</span>}
    </div>
  )
}

// ── Segmented ring (survivor confidence) ─────────────────────
interface RingProps {
  value: number
  color: string
  segments?: number
  size?: number
  children?: ReactNode
  ariaLabel: string
}

export function SegmentedRing({ value, color, segments = 28, size = 132, children, ariaLabel }: RingProps) {
  const pct = clampPct(value)
  const filled = Math.round((pct / 100) * segments)
  const r = 44
  const step = (Math.PI * 2) / segments
  const gap = step * 0.22
  const paths = Array.from({ length: segments }, (_, i) => {
    const a0 = -Math.PI / 2 + i * step + gap / 2
    const a1 = -Math.PI / 2 + (i + 1) * step - gap / 2
    const d = `M ${50 + r * Math.cos(a0)} ${50 + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${50 + r * Math.cos(a1)} ${50 + r * Math.sin(a1)}`
    return { d, on: i < filled }
  })
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} role="meter" aria-label={ariaLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
        {paths.map((p, i) => (
          <path
            key={i}
            d={p.d}
            fill="none"
            strokeWidth="5"
            strokeLinecap="butt"
            className="transition-all duration-300"
            stroke={p.on ? color : '#263342'}
            opacity={p.on ? 1 : 0.5}
            style={p.on ? { filter: `drop-shadow(0 0 2px ${color}99)` } : undefined}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

// ── Scrolling trace. Illustrative signal shape only, not a vital sign. ──
const TRACE = 'M0 20 L20 20 L26 20 L30 8 L34 32 L38 14 L42 20 L70 20 L76 20 L80 6 L84 34 L88 14 L92 20 L120 20'

export function SignalTrace({ active, intensity, color }: { active: boolean; intensity: number; color: string }) {
  const pct = clampPct(intensity)
  const dur = Math.max(0.9, 2.4 - pct * 0.015)
  return (
    <svg viewBox="0 0 120 40" preserveAspectRatio="none" className="w-full h-8" aria-hidden="true">
      <line x1="0" y1="20" x2="120" y2="20" stroke="#263342" strokeWidth="1" />
      <path
        d={TRACE}
        fill="none"
        stroke={active ? color : '#475569'}
        strokeWidth="1.5"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className={active ? 'heartbeat-line' : ''}
        style={active ? { animationDuration: `${dur}s`, filter: `drop-shadow(0 0 3px ${color})` } : undefined}
        strokeDasharray={active ? undefined : '3 4'}
      />
    </svg>
  )
}

// ── Compact vital-style bar for simulated indicators ─────────
export function MiniBar({ value, color, label }: { value: number; color: string; label: string }) {
  const pct = clampPct(value)
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px]">
        <span className="text-muted uppercase tracking-wide">{label}</span>
        <span className="readout text-rx-text">{Math.round(pct)}</span>
      </div>
      <div className="h-1.5 rounded-full bg-bg overflow-hidden">
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  )
}

// ── 5-step transformation stepper ────────────────────────────

export function TransformStepper({ progress, showLabels = true }: { progress: number; showLabels?: boolean }) {
  const p = clampPct(progress)
  const stage = transformStage(p)
  return (
    <ol className="flex items-start" aria-label="Transformation stages">
      {TRANSFORM_STAGES.map((st, i) => {
        const done = p >= st.to
        const current = stage.index === i && p > 0 && !done
        const dot = done
          ? 'bg-green border-green text-bg'
          : current
            ? 'bg-cyan/15 border-cyan text-cyan'
            : 'bg-panel2 border-line text-muted'
        return (
          <li key={st.label} className="flex-1 min-w-0 flex flex-col items-center relative" title={st.label}>
            {i > 0 && (
              <span
                className="absolute top-[9px] right-1/2 w-full h-px transition-colors duration-300"
                style={{ background: p >= TRANSFORM_STAGES[i - 1].to ? '#10B981' : '#263342' }}
              />
            )}
            <span className={`relative z-10 w-[19px] h-[19px] rounded-full border flex items-center justify-center text-[11px] font-bold readout transition-all duration-300 ${dot} ${current ? 'shadow-[0_0_10px_rgba(56,189,248,0.6)]' : ''}`}>
              {done ? <Check size={10} strokeWidth={3} /> : i + 1}
            </span>
            {showLabels && (
              <span className={`mt-1 text-[11px] leading-tight text-center uppercase tracking-wide truncate w-full ${current ? 'text-cyan' : done ? 'text-green' : 'text-muted'}`}>
                {st.label.split(' ')[0]}
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
