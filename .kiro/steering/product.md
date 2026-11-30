# Product Steering: RUBBLE-X

Kiroween 2026, Frankenstein category: a hexapod that stitches itself into an armoured sphere, with swappable magnetic mission pods.

## Product vision
Build an operator-centred search-and-rescue intelligence system that helps responders explore dangerous, confined disaster spaces, interpret sensor observations and coordinate decisions.

## Primary users
- Search-and-rescue operators
- Incident commanders
- Robotics and field-test engineers

## User problem
After an earthquake, responders face unstable debris, narrow voids, poor visibility and little information about possible survivors. A remote robotic platform could gather information before a human responder enters a hazardous area.

## Product principles
1. Human operators remain in control of consequential actions.
2. Display uncertainty. Never turn a sensor signal into an unqualified claim that a person is alive or dead.
3. Make robot state, communications state and sensor freshness visible.
4. Prefer observation, mapping and communication over debris manipulation.
5. Clearly distinguish simulated data from real sensor data (`SIMULATED / PROTOTYPE` badges everywhere).
6. Provide an immediate emergency-stop interaction (`SPACE` or button) that works in every operating mode.
7. Scope guardrails stay visible: loose non-structural debris only, first-aid reachback only (no surgery, no diagnosis).

## Hackathon MVP
A browser-based software simulation and command interface, not a physical robot. It has six connected modules:
01 Mission Control, 02 Robot & Transform, 03 Sensors & Detection, 04 Rescue Ops, 05 Medical Reachback, 06 Mission Report.

Robot concept: central intelligence and power core, six articulated legs, six hinged armour shell panels, and a rear magnetic module bay (`MEDICAL POD`, `DEBRIS GRIPPER POD` or `DETACHED`). Operating modes: `CRAWLING`, `ADAPTIVE`, `TRANSFORMING`, `SPHERICAL`.

## Out of scope
- Real-world autonomous navigation or motor control
- Validated thermal, acoustic or CO₂ survivor detection
- Lifting or moving structural debris
- Surgical or diagnostic medical actions
- Claims of field readiness or rescue effectiveness

## Success criteria
A judge can launch the app, drive the simulated robot, transform it to a sphere and back, observe a scan with a bounded confidence and evidence tags, approve (or reject) a loose-debris clearance and a first-aid delivery, activate the safety stop, and export a mission report. The README and UI disclose what is simulated.
