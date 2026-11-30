# RUBBLE-X Demo Script (about 2 minutes)

Status: **script only. No recording exists yet.** A person must run the build and record the screen. Do not publish a link here until a real recording exists.

## Before recording

1. `npm install`, then `npm run dev` and open http://localhost:5173 (or `npm run build` and serve `dist/`).
2. Use a real GPU browser if possible. Record at 1080p with a screen recorder (OBS, Win+G, etc.).
3. Confirm the header shows the `SIMULATED / PROTOTYPE` badge and the footer disclaimer is visible. Keep both in frame.

## Required spoken or on-screen disclosure

Say or caption near the start and end:

> "This is a browser software simulation. All robot motion, telemetry, sensor readings, survivor confidence, medical indicators and AI advisories are simulated. There is no hardware, backend or validated detection. Confidence values are illustrative, not probabilities. Debris scope is loose non-structural only. Medical scope is first-aid reachback only, not a diagnosis. The software emergency stop is not a certified safety system."

## Shot list

| Time | Action | Show / say |
|------|--------|------------|
| 0:00 | Open the app | Header logo, `SIMULATED / PROTOTYPE` badge, footer disclaimer. Read the disclosure. |
| 0:10 | Click **Deploy Robot** | Robot appears on the spawn pad. |
| 0:20 | Drive with `W/A/S/D`, `Q/E`. Switch camera to Follow Robot | Telemetry cards carry `SIM` chips. |
| 0:35 | Select **Adaptive** | Low profile for the tunnel. |
| 0:45 | Detach any pod, press **Transform to Sphere**, then **Unfold to Hexapod** | Five stages reach 100 %. |
| 1:00 | Drive within 1.5 m of the beacon (X 6, Z 2; stopping near X 7, Z 1.5 works). `debris-3` blocks the direct route from the north, so go around it. Run **Sensor Scan** to mark the signal | Bounded confidence (max 95), evidence tags, `SIMULATED` pills. Say it is not a detection claim. |
| 1:15 | Open **05 Medical Reachback** (unlocks at 50 %). Dock Medical Pod, connect relay, select the **drop-off point**, then **Deliver First-Aid Supplies** | Approval modal names the drop-off point and distance. Approve and stay in range for about 3 s while it goes from approved to attempted to completed. Point at "Simulated Telemetry — Not a Medical Diagnosis". |
| 1:30 | Dock Debris Gripper Pod. In **04 Rescue Ops**, select `debris-3`, move within 1.5 m and request clearance | Approval modal names the target. Reject once, then approve. Wait for COMPLETED: the debris disappears. Loose debris only. |
| 1:40 | Press `SPACE` | Emergency stop. Velocity 0, motion blocked. Press again to release. |
| 1:50 | **Generate Mission Report**, Download JSON | Report is marked simulated. |
| 1:55 | Repeat the disclosure | End on the footer disclaimer. |

## After recording

- Check that the badge and footer are readable in the video.
- Add the real link to the README, then mark task 1.11 done in `.kiro/specs/rescue-command/tasks.md`.
