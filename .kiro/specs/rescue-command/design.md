# Design: RUBBLE-X Rescue Command

## Architecture
A single-page React app with a framework-free mission store.

```
src/simulation/missionStore.ts   Single source of truth + all actions + 50 ms clock
src/simulation/robotMode.ts      Modes, speeds, 5-stage transform maths (pure)
src/simulation/safety.ts         E-stop and precondition rules (pure)
src/simulation/worldQueries.ts   Collision, hazard and distance queries (pure)
src/simulation/report.ts         Mission report + summary text (pure)
src/sensors/sensorModel.ts       Proximity-reactive readings + confidence scoring (pure)
src/sensors/intelligence.ts      Advisory text and evidence tags (pure)
src/components/RobotMesh.tsx     Hierarchical rig, animated from state each frame
src/components/simulation/       Viewport, scene, camera rig
src/components/hud/              HUD cards, modals, ds.tsx primitives
src/app/                         Shell, header, filter bar, keyboard hook
```

State flows one way. UI calls a store action, the store computes the next state and then derives sensors, AI and the medical unlock. Subscribers re-render. The 3D rig reads the latest state each frame and eases toward it.

## Operating modes
| Mode | Speed (m/s, sim) | Footprint | Notes |
|---|---|---|---|
| CRAWLING | 0.65 | EXPLORATION | Tripod gait |
| ADAPTIVE | 0.40 | COMPACT | Low crouch, wide splay |
| TRANSFORMING | 0 | EXPLORATION | Motion blocked, progress animates |
| SPHERICAL | 0.90 | EXPLORATION | Core sealed, scanning and docking blocked |

Transform progress advances at 100/3000 per ms toward its target (100 = sphere, 0 = hexapod). Reaching 100 sets `SPHERICAL`. Reaching 0 sets `CRAWLING`. Requesting the opposite direction mid-way reverses it.

## Rig hierarchy
`outer` (world position, heading) → `rig` (chassis height) → `roll` (sphere roll) → chassis, turret, bay and pod, six legs, shell hinges, lock rings.
Each leg is `coxa(yaw) → femur(z) → tibia(z) → foot pad`. Left legs are mirrored with `scale.x = -1`.
Transform factors (smoothstep per stage): settle, legFold, jointStow, shellClose, lock, rise. The same factors drive the HUD stage label.

## Safety model
- `applyEmergencyStop` sets `stopped = true` and `velocity = 0`. `canMove` is false when stopped, faulted, transforming or undeployed.
- An approval request has a `kind` (`DEBRIS_CLEARANCE` or `FIRST_AID_DELIVERY`). `confirmApproval(true)` with nothing pending is a no-op. Preconditions are re-checked at approval time. Every decision is written to the audit log.
- E-stop and faults auto-reject a pending request.
- The simulation is not a certified safety system. A physical system would need an independent safety controller.

## Sensor and confidence model
Each modality is a normalised score in [0, 1]. Confidence = 100 × (0.35 thermal + 0.25 acoustic + 0.15 CO₂ + 0.25 proximity). Non-finite inputs score 0. The result is clamped to [0, 95]. A 50 % threshold unlocks Medical Reachback. Values are illustrative, not validated probabilities.

## Views
`all`, `mission`, `robot`, `sensors`, `rescue`, `medical`, `report`. Each view selects which panels render. The fault banner is always visible.

## Known limits
Visual quality of the rig and scene has not been checked in a real browser by the test suite. Tests cover logic only. No end-to-end browser test exists yet.
