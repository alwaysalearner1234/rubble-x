# Repository Structure Guidance

## Active structure (React + TypeScript + Vite)
```
public/logo.png            Brand emblem. Header <img> and favicon (/logo.png).
index.html                 Vite entry. Loads Inter (400/500/600/700) and the favicon.
src/main.tsx               React root.
src/app/                   Application shell: App, MissionHeader, ViewFilterBar, keyboard hook.
src/components/            Presentational components.
  RobotMesh.tsx            Hierarchical hexapod-to-sphere robot rig (React Three Fiber).
  simulation/              3D viewport and scene (RescueViewport3D).
  hud/                     HUD cards, modals and the design-system primitives (ds.tsx).
src/simulation/            World config, mission store, robot modes, safety rules, report builder.
src/sensors/               Simulated sensor model, survivor-confidence scoring, AI advisory text.
src/types/rubblex.ts       Shared state contracts.
src/__tests__/             Vitest unit and property-based tests (fast-check).
.kiro/steering/            Product, technical and structure guidance.
.kiro/specs/rescue-command/ requirements.md, design.md, tasks.md.
.kiro/hooks/               Agent hooks. These are committed. `.kiro/` must never be gitignored.
```

## Rules
- Keep simulation state, sensor logic and safety rules free of React and DOM imports. They are unit tested in Node.
- Components read state from the mission store through `useMission`. They call store actions and never mutate state.
- Do not claim folders or services that do not exist. There is no backend, database or hardware link.
- The original standalone `index.html` prototype was replaced by the Vite entry. It is still available in git history (commit `5e2745f`).
- Keep the actual repository structure and documentation aligned. Update this file when folders change.
