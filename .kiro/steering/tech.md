# Technical Steering

## Active stack
- React 18 + TypeScript (strict) + Vite
- Tailwind CSS 3 with the design tokens below
- Three.js through `@react-three/fiber` and `@react-three/drei` for the 3D scene
- `lucide-react` for icons (`strokeWidth={2}`, 16/20/24 px)
- Vitest + `fast-check` for unit and property-based tests

Commands: `npm install`, `npm run dev`, `npm run build` (runs `tsc` then `vite build`), `npm test` (runs `vitest run`).

## Design tokens (Figma `Skq7zUZGFShDqDajR72UIK`)
- Font: `Inter` 400/500/600/700. Use `tabular-nums` on every numeric telemetry value (`.tabular`).
- Obsidian background `#0B1117`. Surface `#111922`. Raised `#18222F`. Border `#263342` (1px).
- Primary text `#F8FAFC`. Secondary text `#94A3B8`.
- Tactical Amber `#F59E0B`: primary actions, warnings, approvals.
- Cyan `#38BDF8`: sensors, trajectory, AI, mapping progress.
- Emerald `#10B981`: nominal and active.
- Alert Red `#EF4444`: emergency stop, critical faults, hazards.
- Radii: 4px chips and badges, 8px buttons and inputs, 12px panels and modals.
- A status is never shown by colour alone. Pair a Lucide icon with an uppercase label on a tinted pill.

## Engineering principles
- All sensor, telemetry, medical and AI values are simulated. Mark them `SIMULATED` or `SIM` in the UI.
- Never present a mock AI or sensor output as a real inference or measurement.
- Handle invalid or unavailable sensor data visibly (`ERROR` or `NO SIGNAL`). Never let `NaN` reach a gauge.
- Survivor confidence is clamped to [0, 100] and capped below certainty.
- Safety-stop behaviour is deterministic and unit tested: velocity is zero immediately and motion actions are rejected until release.
- Keep pure logic (`src/simulation`, `src/sensors`) separate from rendering.
- Avoid new dependencies unless a working requirement needs them.

## Safety guardrails (enforced in code and tests)
1. Human-in-the-loop: loose-debris clearance and first-aid delivery run only after an explicit operator approval through the approval modal. Approving with no pending request does nothing. Emergency stop or a fault auto-rejects any pending request.
2. Debris scope: loose, non-structural debris only. No lifting of load-bearing or structural elements.
3. Medical scope: first-aid reachback only. No surgical action and no diagnosis. Patient indicators are labelled `Simulated Telemetry — Not a Medical Diagnosis`.
4. Prototype disclosure: every telemetry value, sensor card and report carries a `SIMULATED` or `PROTOTYPE` marker. The footer disclaimer is always visible.

## Out of scope
Real hardware control, validated survivor detection, backend services, live telemetry transport (WebSockets), end-to-end browser tests (Playwright). Add these only with an approved spec.
