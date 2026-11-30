# Implementation Tasks

Status convention: `[ ]` not started, `[x]` completed only after implementation and verification.

## Original MVP checklist
- [x] Review and run the existing `index.html` prototype in a browser. (Replaced by the Vite app. Prototype kept in git history, commit `5e2745f`.)
- [x] Verify movement controls and collision behavior. (`simulation.test.ts`: obstacle block, distance, explored cells.)
- [x] Verify compact/extended mode interaction and its visual state. (`ADAPTIVE` uses the compact footprint. Visual check in headless Edge.)
- [x] Verify scan event, possible-survivor marker and event log. (`simulation.test.ts`.)
- [x] Verify emergency-stop behavior and reset flow. (`safety.test.ts`, all four modes.)
- [x] Audit every telemetry and sensor value for clear simulation labelling. (Every HUD panel has a `SIM`/`SIMULATED` chip. Footer disclaimer always visible.)
- [x] Add a short operator walkthrough to the README.
- [x] Add automated tests for core simulation state transitions. (`src/__tests__/`, Vitest + fast-check.)
- [ ] Add a browser end-to-end test for deploy, scan and emergency stop. (Out of scope per `tech.md` until a spec approves Playwright.)
- [x] Plan the 3D environment as a separate spec. (Built directly as part of this spec. See `design.md`.)
- [ ] Record a short demo showing the actual working build and disclose simulated behavior.

## Phase 1: steering and spec
- [x] Steering files describe the React + TypeScript + R3F + Tailwind + Vitest structure and the Figma tokens.
- [x] Safety guardrails documented in `tech.md` and `product.md`.
- [x] `requirements.md`, `design.md` and `tasks.md` synced with the features below.
- [x] `.kiro/` is not ignored by `.gitignore` (`git check-ignore` reports no match).

## Phase 2: robot and scene
- [x] Hierarchical rig in `src/components/RobotMesh.tsx` with nested pivots, no mesh swapping.
- [x] Six legs with coxa, femur and tibia pivots, joint cylinders and rubber foot pads.
- [x] Six hinged curved shell panels and emissive lock rings.
- [x] Magnetic module bay rendering `MEDICAL POD` (Emerald), `DEBRIS GRIPPER POD` (Amber) and `DETACHED`.
- [x] Modes `CRAWLING` (tripod gait), `ADAPTIVE`, `TRANSFORMING`, `SPHERICAL`.
- [x] Five-stage transformation, about 3 s, reversible, unified `transformationProgress` 0–100 (`simulation.test.ts`).
- [x] Rubble scene: slabs, fractured beams, tunnel, hazard rings, beacon, tactical grid, key and rim lighting.
- [x] Camera presets: Follow Robot, Tactical Orbit, Top-Down Map.
- [ ] Visual polish pass on a real GPU. Checked only in software-rendered headless Edge.

## Phase 3: six-module workflow
- [x] Header with `/logo.png`, `SIMULATED / PROTOTYPE` badge, view filters and the `SPACE` emergency stop button.
- [x] 01 Mission Control: telemetry, `EXPLORED %` in Cyan `MAPPING`, timestamped event log.
- [x] 02 Robot & Transform: mode buttons, transform HUD with stage label, pod bay selector.
- [x] 03 Sensors & Detection: five proximity-reactive cards with `SIMULATED` pills, bounded confidence gauge, evidence tags.
- [x] 04 Rescue Ops: loose-debris clearance gated by the approval modal.
- [x] 05 Medical Reachback: unlock at 50 %, simulated triage, doctor relay, approved first-aid delivery.
- [x] 06 Mission Report: modal with Copy Summary, Copy JSON and Download JSON.

## Phase 4: hooks and verification
- [x] `.kiro/hooks/safety-and-build-check.kiro.hook` created.
- [x] `src/__tests__/safety.test.ts`: confidence bounded, E-stop zeroes velocity in all four modes, gated actions need approval.
- [x] Tests were mutation-checked: breaking the E-stop rule or the approval guard makes them fail.
- [x] `npm test` exits 0.
- [x] `npm run build` exits 0.
