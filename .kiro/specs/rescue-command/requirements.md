# Feature: RUBBLE-X Rescue Command

## Overview
A browser-based command interface for a simulated earthquake search-and-rescue robot. All behaviour, data and AI text are simulated.

## Requirements

### R1 Launch and understand the simulation
- The app loads in a modern browser (`npm run dev` / `npm run build`).
- The header shows `/logo.png`, "RUBBLE-X Rescue Command System" and a global `SIMULATED / PROTOTYPE` badge.
- A footer disclaimer states that movement, telemetry, sensors, medical indicators and module operations are simulated.

### R2 Observe the rubble environment (3D)
- A React Three Fiber scene shows concrete slabs, fractured beams, a low-clearance tunnel, unstable debris, hazard perimeter rings, a survivor thermal/acoustic beacon, a tactical grid, and directional plus rim lighting.
- Camera presets: Follow Robot, Tactical Orbit, Top-Down Map.
- The explored path is drawn as a trajectory.

### R3 Control simulated movement
- `W/S` move, `A/D` turn, `Q/E` strafe, plus on-screen buttons.
- Movement speed depends on operating mode. Obstacles, tunnel walls and the edge of the area block movement, and each block is logged.
- Movement is rejected while transforming, stopped, faulted or undeployed. Keyboard movement is also blocked while a dialog is open.
- Keyboard movement follows real elapsed time, with catch-up limited to 0.5 s after a page stall. Anything that blocks movement also releases held keys, and moving again needs a new key press.

### R4 Operating modes and transformation
- Modes: `CRAWLING` (alternating tripod gait), `ADAPTIVE` (low crouched profile, wide leg splay), `TRANSFORMING`, `SPHERICAL` (armoured rolling sphere).
- Transform to Sphere / Unfold to Hexapod takes about 3 seconds and updates `transformationProgress` (0–100) with five stages:
  0–20 Stabilizing Chassis, 20–45 Folding Six Legs Inward, 45–70 Stowing Articulated Joints, 70–90 Closing Segmented Armor Shells, 90–100 Engaging Mechanical Locks.
- The transform can be reversed mid-way. The pod must be `DETACHED` before transforming. Leaving `ADAPTIVE` is refused where the larger body would overlap an obstacle.
- One hierarchical rig is animated with nested pivots. Meshes are never swapped.

### R5 Robot rig
- Brushed dark-titanium chassis, cyan sensor turret and beacon ring, rear magnetic module bay.
- Six legs (3 left, 3 right), each with coxa, femur and tibia pivots, metallic joints and rubber foot pads.
- Six hinged curved shell panels and emissive lock rings.
- Pod rendering: `MEDICAL POD` Emerald, `DEBRIS GRIPPER POD` Amber, `DETACHED` empty bracket.

### R6 Sensors and survivor confidence
- Optical, Thermal (°C), Acoustic (dB), Gas CO₂ (ppm) and LiDAR (m) react to proximity to the survivor, obstacles and hazards. Each card carries a `SIMULATED` pill.
- Survivor Confidence is a number in [0, 100], capped below certainty, shown as a gauge with modality tags (`THERMAL`, `ACOUSTIC`, `CO₂`).
- Unavailable or invalid data is shown as `ERROR` / `NO SIGNAL`. During Comms Loss, optical and acoustic show `NO SIGNAL`. Other readings keep their last value and show `STALE` with its age.

### R7 Rescue operations (loose debris only)
- Debris clearance requires: deployed, not stopped or faulted, `DEBRIS GRIPPER POD` docked, mode `CRAWLING` or `ADAPTIVE`.
- It runs only after the Human-in-the-Loop Approval Modal is approved. The scope is loose, non-structural debris only.

### R8 Medical reachback (non-surgical)
- Unlocks when survivor confidence reaches the elevated threshold (50).
- Shows simulated visual triage labelled `Simulated Telemetry — Not a Medical Diagnosis`.
- `Connect Doctor Relay` toggles a simulated audio/video triage link. It drops on Comms Loss.
- `Deliver First-Aid Supplies` requires `MEDICAL POD` docked and operator approval. Strictly first-aid kit deployment.

### R9 Safety
- Emergency Stop (`SPACE` or button) sets velocity to 0 immediately in all four modes, blocks motion actions until release, halts transformation, and auto-rejects any pending approval.
- `SPACE` toggles stop and release. The button reads `EMERGENCY STOP [SPACE]` and then `STOP ENGAGED - RELEASE [SPACE]`.
- Motor Fault and Comms Loss can be triggered from the UI. Both stop the robot.
- Approval modal: amber `1px` border, `APPROVAL REQUIRED` chip, risk summary, survivor confidence callout, `Reject` and `Approve attempt`.

### R10 Navigation
- View filters: All Command, 01 Mission Control, 02 Robot & Transform, 03 Sensors & Detection, 04 Rescue Ops, 05 Medical Reachback, 06 Mission Report.
- Scope guardrails are always visible: Simulated prototype, loose non-structural debris only, first-aid reachback only (no surgery).

### R11 Mission report
- `Generate Mission Report` compiles: duration, distance, area mapped, mode and pod history, survivor coordinates and confidence, medical actions, loose-debris interventions, and the human approval audit log.
- `Copy Summary`, `Copy JSON` and `Download JSON`. Every export is marked simulated.

### R12 Design system
- Inter with tabular numerals for telemetry. Figma tokens and radii as defined in `tech.md`. Status chips pair an icon with an uppercase label.
- `EXPLORED %` uses Cyan `MAPPING`, never red `CRITICAL`.

### R13 Verification
- `npm test` runs property-based safety tests. `npm run build` type-checks and bundles with exit code 0.
- A Kiro hook re-checks safety markers and the build when `src/**/*.{ts,tsx}` is saved.

## Quality requirements
- Core interactions work offline. No secrets or API keys are committed.
- Errors, stopped states and faults are visually apparent.
