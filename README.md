# RUBBLE-X Rescue Command

Demo video :  https://youtu.be/OSA5zk7psZM

Live demo : https://rubble-x.vercel.app/

Kiroween 2026, Frankenstein category. A hexapod that stitches itself into an armoured sphere, with swappable magnetic mission pods.

> **SIMULATED / PROTOTYPE.** This is a browser software simulation. Robot movement, transformation, telemetry, sensor readings, survivor confidence, medical indicators, pod operations and AI advisories are all simulated. There is no hardware link, backend or validated detection model. Confidence values are illustrative, not probabilities. Scope is loose non-structural debris and first-aid reachback only. Nothing here is a medical diagnosis. The software emergency stop is not a certified safety system.

## Run

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # tsc + vite build, output in dist/
npm test          # vitest run (unit + fast-check property tests)
```

## What it does

- **3D scene** (React Three Fiber): concrete slabs, fractured beams, a low-clearance tunnel, unstable debris, hazard perimeter rings, a survivor beacon, tactical grid. Camera presets: Follow Robot, Tactical Orbit, Top-Down Map.
- **Robot rig**: one hierarchical model. Titanium chassis, cyan sensor turret, six legs (coxa, femur, tibia), six hinged armour shells with lock rings, and a rear magnetic module bay.
- **Operating modes**: `CRAWLING` (tripod gait), `ADAPTIVE` (low crouch, wide splay), `TRANSFORMING` (about 3 s, five stages), `SPHERICAL` (rolling armoured sphere).
- **Sensors**: optical, thermal °C, acoustic dB, CO₂ ppm and LiDAR m react to proximity. Survivor confidence is clamped to 0–100 and capped at 95.
- **Rescue ops**: loose-debris clearance, only with the Debris Gripper Pod docked and only after operator approval.
- **Medical reachback**: unlocks at 50 % simulated confidence. Simulated triage, a doctor-relay toggle, and first-aid delivery that needs the Medical Pod and operator approval.
- **Mission report**: duration, area, mode and pod history, survivor coordinates, medical actions, debris clearances and the approval audit log. Copy Summary, Copy JSON, Download JSON.

## Operator walkthrough

1. Click **Deploy Robot**. The robot appears on the green spawn pad.
2. Drive with `W/S` (move), `A/D` (turn), `Q/E` (strafe), or the on-screen pad. Pick **Follow Robot** for a chase camera.
3. Try **Adaptive** for a low profile through the tunnel.
4. Detach any pod, then press **Transform to Sphere**. Watch the five stages reach 100 %. Press **Unfold to Hexapod** to reverse it. You can reverse mid-way.
5. Drive toward the beacon in the east (around X 6, Z 2). Thermal, acoustic and CO₂ rise. Run **Sensor Scan** to mark a possible survivor.
6. At 50 % confidence, **05 Medical Reachback** unlocks. Dock the **Medical Pod**, connect the doctor relay and run a scan to mark the signal. Select it as the drop-off point, move within 1.5 m, then choose **Deliver First-Aid Supplies** and approve the attempt. Stay in range until it shows COMPLETED.
7. Dock the **Debris Gripper Pod** and select a loose debris object in **04 Rescue Ops**. Move within 1.5 m, request clearance, then approve or reject it. The debris is removed only when the attempt shows COMPLETED.
8. Press `SPACE` at any time to stop. Press it again to release. A stop cancels any pending approval.
9. Use **Motor Fault** or **Comms Loss** to see fault handling. During comms loss, readings show as STALE with their age, or NO DATA.
10. Press **Generate Mission Report** to export.

## Safety rules enforced in code and tests

- `confirmApproval(true)` only authorises an action on its one named target. The clock then attempts it, and only COMPLETED changes the world. Preconditions, including range, are re-checked on approval and throughout the attempt. Approving with nothing pending does nothing.
- Emergency stop sets velocity to exactly 0 in all four modes, blocks motion until release rejects any pending approval and fails any action under way. Releasing the stop does not resume it.
- Confidence stays within 0–100 for any input, including `NaN` and `Infinity`.

## Layout

```
src/app/                 shell, header, view filters, keyboard hook
src/components/          RobotMesh, simulation/ (3D viewport), hud/ (cards, modals, ds.tsx)
src/simulation/          mission store, modes, safety rules, world queries, report
src/sensors/             sensor model, confidence scoring, advisory rules
src/types/rubblex.ts     shared contracts
src/__tests__/           Vitest + fast-check
.kiro/                   steering, specs, hooks
```

The original standalone `index.html` prototype is in git history (commit `5e2745f`).

## Not done

- No browser end-to-end test. Tests cover logic only. The 3D visuals were checked by hand in headless Edge, not by an automated test.
- No demo recording yet. A shot list with the required simulation disclosure is in [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md). A person still has to record it.

## License

MIT. See `LICENSE`.
