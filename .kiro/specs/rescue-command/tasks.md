# Implementation Plan: RUBBLE-X Rescue Command

## Overview

This plan tracks the implementation of the RUBBLE-X Rescue Command simulation (React 18 + TypeScript + Vite, React Three Fiber, Tailwind, Vitest + fast-check). Work is grouped into five phases: the original MVP checklist, steering and spec, robot and scene, the six-module workflow, and hooks and verification. Architecture follows `design.md`: pure logic in `src/simulation` and `src/sensors`, a framework-free mission store, and presentational components under `src/components` and `src/app`. Requirements R1-R13 are in `requirements.md`.

Status convention: `[ ]` not started, `[x]` completed only after implementation and verification. Tasks marked `*` after the checkbox are optional.

## Tasks

- [ ] 1. Original MVP checklist
  - [x] 1.1 Review and run the existing `index.html` prototype in a browser. (Replaced by the Vite app. Prototype kept in git history, commit `5e2745f`.)
    - _Requirements: R1_
  - [x] 1.2 Verify movement controls and collision behavior. (`simulation.test.ts`: obstacle block, distance, explored cells.)
    - _Requirements: R3_
  - [x] 1.3 Verify compact/extended mode interaction and its visual state. (`ADAPTIVE` uses the compact footprint. Visual check in headless Edge.)
    - _Requirements: R4_
  - [x] 1.4 Verify scan event, possible-survivor marker and event log. (`simulation.test.ts`.)
    - _Requirements: R6_
  - [x] 1.5 Verify emergency-stop behavior and reset flow. (`safety.test.ts`, all four modes.)
    - _Requirements: R9_
  - [x] 1.6 Audit every telemetry and sensor value for clear simulation labelling. (Every HUD panel has a `SIM`/`SIMULATED` chip. Footer disclaimer always visible.)
    - _Requirements: R1, R6_
  - [x] 1.7 Add a short operator walkthrough to the README.
    - _Requirements: R1_
  - [x] 1.8 Add automated tests for core simulation state transitions. (`src/__tests__/`, Vitest + fast-check.)
    - _Requirements: R13_
  - [ ]* 1.9 Add a browser end-to-end test for deploy, scan and emergency stop. (Out of scope per `tech.md` until a spec approves Playwright.)
    - _Requirements: R13_
  - [x] 1.10 Plan the 3D environment as a separate spec. (Built directly as part of this spec. See `design.md`.)
    - _Requirements: R2_
  - [~] 1.11 Record a short demo showing the actual working build and disclose simulated behavior.
    - _Requirements: R1_

- [x] 2. Phase 1: steering and spec
  - [x] 2.1 Steering files describe the React + TypeScript + R3F + Tailwind + Vitest structure and the Figma tokens.
    - _Requirements: R12_
  - [x] 2.2 Safety guardrails documented in `tech.md` and `product.md`.
    - _Requirements: R9, R10_
  - [x] 2.3 `requirements.md`, `design.md` and `tasks.md` synced with the features below.
    - _Requirements: R1, R13_
  - [x] 2.4 `.kiro/` is not ignored by `.gitignore` (`git check-ignore` reports no match).
    - _Requirements: R13_

- [ ] 3. Phase 2: robot and scene
  - [x] 3.1 Hierarchical rig in `src/components/RobotMesh.tsx` with nested pivots, no mesh swapping.
    - _Requirements: R4, R5_
  - [x] 3.2 Six legs with coxa, femur and tibia pivots, joint cylinders and rubber foot pads.
    - _Requirements: R5_
  - [x] 3.3 Six hinged curved shell panels and emissive lock rings.
    - _Requirements: R5_
  - [x] 3.4 Magnetic module bay rendering `MEDICAL POD` (Emerald), `DEBRIS GRIPPER POD` (Amber) and `DETACHED`.
    - _Requirements: R5, R12_
  - [x] 3.5 Modes `CRAWLING` (tripod gait), `ADAPTIVE`, `TRANSFORMING`, `SPHERICAL`.
    - _Requirements: R4_
  - [x] 3.6 Five-stage transformation, about 3 s, reversible, unified `transformationProgress` 0–100 (`simulation.test.ts`).
    - _Requirements: R4_
  - [x] 3.7 Rubble scene: slabs, fractured beams, tunnel, hazard rings, beacon, tactical grid, key and rim lighting.
    - _Requirements: R2_
  - [x] 3.8 Camera presets: Follow Robot, Tactical Orbit, Top-Down Map.
    - _Requirements: R2_
  - [~] 3.9 Visual polish pass on a real GPU. Checked only in software-rendered headless Edge.
    - _Requirements: R2, R5_

- [x] 4. Phase 3: six-module workflow
  - [x] 4.1 Header with `/logo.png`, `SIMULATED / PROTOTYPE` badge, view filters and the `SPACE` emergency stop button.
    - _Requirements: R1, R9, R10_
  - [x] 4.2 01 Mission Control: telemetry, `EXPLORED %` in Cyan `MAPPING`, timestamped event log.
    - _Requirements: R3, R12_
  - [x] 4.3 02 Robot & Transform: mode buttons, transform HUD with stage label, pod bay selector.
    - _Requirements: R4, R5_
  - [x] 4.4 03 Sensors & Detection: five proximity-reactive cards with `SIMULATED` pills, bounded confidence gauge, evidence tags.
    - _Requirements: R6_
  - [x] 4.5 04 Rescue Ops: loose-debris clearance gated by the approval modal.
    - _Requirements: R7, R9_
  - [x] 4.6 05 Medical Reachback: unlock at 50 %, simulated triage, doctor relay, approved first-aid delivery.
    - _Requirements: R8, R9_
  - [x] 4.7 06 Mission Report: modal with Copy Summary, Copy JSON and Download JSON.
    - _Requirements: R11_

- [x] 5. Phase 4: hooks and verification
  - [x] 5.1 `.kiro/hooks/safety-and-build-check.kiro.hook` created.
    - _Requirements: R13_
  - [x] 5.2 `src/__tests__/safety.test.ts`: confidence bounded, E-stop zeroes velocity in all four modes, gated actions need approval.
    - _Requirements: R6, R9, R13_
  - [x] 5.3 Tests were mutation-checked: breaking the E-stop rule or the approval guard makes them fail.
    - _Requirements: R9, R13_
  - [x] 5.4 `npm test` exits 0.
    - _Requirements: R13_
  - [x] 5.5 `npm run build` exits 0.
    - _Requirements: R13_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1", "2.2", "2.4"] },
    { "id": 1, "tasks": ["1.10", "2.3", "3.1", "3.7"] },
    { "id": 2, "tasks": ["3.2", "3.3", "3.4", "3.5", "3.8"] },
    { "id": 3, "tasks": ["3.6", "4.1", "4.2"] },
    { "id": 4, "tasks": ["4.3", "4.4", "4.5", "4.6", "4.7", "1.2", "1.3", "1.4", "1.5"] },
    { "id": 5, "tasks": ["1.6", "1.7", "1.8", "5.1", "5.2"] },
    { "id": 6, "tasks": ["5.3", "5.4", "5.5"] },
    { "id": 7, "tasks": ["1.9", "3.9", "1.11"] }
  ]
}
```

## Notes

- Requirement coverage: R1-R13 are each referenced by at least one task, so no tasks were added.
- Task 1.9 is optional and stays unchecked. Playwright end-to-end tests are out of scope per `tech.md` until a spec approves them.
- Tasks 1.11 and 3.9 stay unchecked. Neither the demo recording nor a real-GPU visual check has been done.
- Parent tasks 1 and 3 stay unchecked because they contain unchecked sub-tasks.
- Tests cover logic only (see "Known limits" in `design.md`).
- All telemetry, sensor, medical and AI values are simulated and must be labelled `SIMULATED` or `PROTOTYPE`.
