// ============================================================
// RUBBLE-X — 3D collapsed-building simulation viewport
// React Three Fiber + drei. Every object here is SIMULATED.
// ============================================================
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, GizmoHelper, GizmoViewport, Html, Lightformer, Line, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Crosshair, Orbit, Map as MapIcon } from 'lucide-react'
import type { MissionState } from '../../types/rubblex'
import {
  BEAMS, HAZARD_ZONES, NARROW_PASSAGES, OBSTACLES, SURVIVOR_BEACONS, WORLD_HALF,
} from '../../simulation/worldConfig'
import type { LooseDebris } from '../../simulation/worldConfig'
import { remainingDebris } from '../../simulation/worldQueries'
import RobotMesh from '../RobotMesh'

const T = {
  cyan: '#38BDF8',
  amber: '#F59E0B',
  red: '#EF4444',
  green: '#10B981',
  bg: '#0B1117',
  line: '#263342',
  muted: '#94A3B8',
}

type CameraPreset = 'follow' | 'orbit' | 'topdown'

/** Small deterministic PRNG so the rubble looks the same every load. */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const concrete = new THREE.MeshStandardMaterial({ color: '#5a646d', roughness: 0.96, metalness: 0.05 })
const concreteUnstable = new THREE.MeshStandardMaterial({ color: '#8a5a3c', roughness: 0.95, metalness: 0.05 })
const concreteDark = new THREE.MeshStandardMaterial({ color: '#434b53', roughness: 1, metalness: 0 })
const rebar = new THREE.MeshStandardMaterial({ color: '#7a4a2a', roughness: 0.7, metalness: 0.6 })

// ── Slabs with deterministic tilt and chipped chunks on top ──
function RubbleSlab({ obs, index }: { obs: (typeof OBSTACLES)[number]; index: number }) {
  // All randomness is drawn once inside the memo so the slab never changes between renders.
  const { chunks, tilt, edgeGeo } = useMemo(() => {
    const rnd = mulberry32(1000 + index * 17)
    const tiltValue = (rnd() - 0.5) * 0.05
    const n = 3 + Math.floor(rnd() * 3)
    const list = Array.from({ length: n }, () => ({
      p: [(rnd() - 0.5) * obs.size[0] * 0.8, obs.size[1] / 2 + 0.06, (rnd() - 0.5) * obs.size[2] * 0.8] as [number, number, number],
      s: [0.15 + rnd() * 0.3, 0.12 + rnd() * 0.18, 0.15 + rnd() * 0.3] as [number, number, number],
      r: [rnd() * 0.5, rnd() * Math.PI, rnd() * 0.5] as [number, number, number],
    }))
    const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(...obs.size))
    return { chunks: list, tilt: tiltValue, edgeGeo }
  }, [index, obs.size])
  const mat = obs.unstable ? concreteUnstable : concrete
  return (
    <group position={obs.position}>
      <group rotation={[tilt, 0, -tilt]}>
        <mesh receiveShadow castShadow material={mat}>
          <boxGeometry args={obs.size} />
        </mesh>
        <lineSegments geometry={edgeGeo}>
          <lineBasicMaterial color={obs.unstable ? T.amber : '#7b8792'} />
        </lineSegments>
        {chunks.map((c, i) => (
          <mesh key={i} position={c.p} rotation={c.r} scale={c.s} material={concreteDark} castShadow>
            <dodecahedronGeometry args={[1, 0]} />
          </mesh>
        ))}
      </group>
      {obs.unstable && (
        <Html center distanceFactor={9} position={[0, obs.size[1] / 2 + 0.5, 0]} style={{ pointerEvents: 'none' }}>
          <div style={{ color: T.amber, fontSize: 10, fontWeight: 700, background: '#0B1117cc', padding: '2px 5px', borderRadius: 4, whiteSpace: 'nowrap', border: `1px solid ${T.amber}55` }}>
            ⚠ UNSTABLE DEBRIS
          </div>
        </Html>
      )}
    </group>
  )
}

// ── Loose debris: the only objects that can be cleared ──
function LooseDebrisPiece({ piece, selected }: { piece: LooseDebris; selected: boolean }) {
  return (
    <group position={piece.position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={piece.size} />
        <meshStandardMaterial color="#c9b58a" roughness={0.95} emissive={T.cyan} emissiveIntensity={selected ? 0.5 : 0} />
      </mesh>
      <Html center distanceFactor={9} position={[0, 0.6, 0]} style={{ pointerEvents: 'none' }}>
        <div style={{ color: selected ? T.cyan : '#c9b58a', fontSize: 10, fontWeight: 700, background: '#0B1117cc', padding: '2px 5px', borderRadius: 4, whiteSpace: 'nowrap', border: `1px solid ${selected ? T.cyan : T.line}` }}>
          {selected ? 'TARGET' : 'LOOSE'} · {piece.id}
        </div>
      </Html>
    </group>
  )
}

// ── Fractured beam: two segments with a gap and exposed rebar ──
function FracturedBeam({ beam }: { beam: (typeof BEAMS)[number] }) {
  const half = beam.length / 2
  return (
    <group position={beam.position} rotation={beam.rotation}>
      <mesh position={[0, 0, -half * 0.55]} castShadow material={concrete}>
        <boxGeometry args={[0.28, 0.28, half * 0.9]} />
      </mesh>
      <mesh position={[0.02, -0.03, half * 0.55]} rotation={[0.08, 0.1, 0.06]} castShadow material={concrete}>
        <boxGeometry args={[0.28, 0.28, half * 0.9]} />
      </mesh>
      {[-0.07, 0.07].map(x => (
        <mesh key={x} position={[x, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} material={rebar}>
          <cylinderGeometry args={[0.012, 0.012, 0.5, 6]} />
        </mesh>
      ))}
    </group>
  )
}

// ── Tunnel ──
function NarrowPassage({ passage }: { passage: (typeof NARROW_PASSAGES)[number] }) {
  const [w, h, d] = passage.size
  return (
    <group position={passage.position}>
      {[-1, 1].map(side => (
        <mesh key={side} position={[side * (w / 2 + 0.1), 0, 0]} material={concreteDark}>
          <boxGeometry args={[0.2, h * 2, d]} />
        </mesh>
      ))}
      <mesh position={[0, h, 0]} material={concrete}>
        <boxGeometry args={[w + 0.4, 0.15, d]} />
      </mesh>
      <Html center distanceFactor={9} position={[0, h + 0.5, 0]} style={{ pointerEvents: 'none' }}>
        <div style={{ color: T.cyan, fontSize: 10, background: '#0B1117cc', padding: '2px 6px', borderRadius: 4, whiteSpace: 'nowrap', border: `1px solid ${T.cyan}55` }}>
          LOW CLEARANCE · ADAPTIVE ADVISED
        </div>
      </Html>
    </group>
  )
}

// ── Hazard perimeter ring with warning posts ──
function HazardZone({ hz }: { hz: (typeof HAZARD_ZONES)[number] }) {
  const ring = useRef<THREE.MeshStandardMaterial>(null)
  const disc = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    const p = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 2.2)
    if (ring.current) ring.current.emissiveIntensity = 0.7 + 0.9 * p
    if (disc.current) disc.current.opacity = 0.1 + 0.08 * p
  })
  const posts = useMemo(
    () => Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2
      return [Math.cos(a) * hz.radius, Math.sin(a) * hz.radius] as [number, number]
    }),
    [hz.radius],
  )
  return (
    <group position={[hz.position[0], 0, hz.position[2]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[hz.radius, 40]} />
        <meshStandardMaterial ref={disc} color={T.red} transparent opacity={0.14} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <torusGeometry args={[hz.radius, 0.06, 8, 64]} />
        <meshStandardMaterial ref={ring} color={T.red} emissive={T.red} emissiveIntensity={1} />
      </mesh>
      {posts.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.22, z]} castShadow>
          <coneGeometry args={[0.1, 0.44, 8]} />
          <meshStandardMaterial color={T.amber} emissive={T.amber} emissiveIntensity={0.35} />
        </mesh>
      ))}
      <Html center distanceFactor={9} position={[0, 0.8, 0]} style={{ pointerEvents: 'none' }}>
        <div style={{ color: T.red, fontSize: 10, fontWeight: 700, background: '#0B1117cc', padding: '2px 5px', borderRadius: 4, border: `1px solid ${T.red}55` }}>
          ▲ HAZARD PERIMETER
        </div>
      </Html>
    </group>
  )
}

// ── Survivor beacon: thermal shimmer + acoustic pulses ──
function SurvivorBeacon({ beacon, detected }: { beacon: (typeof SURVIVOR_BEACONS)[number]; detected: boolean }) {
  const core = useRef<THREE.Mesh>(null)
  const pulses = useRef<(THREE.Mesh | null)[]>([])
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (core.current) {
      core.current.position.y = 0.55 + Math.sin(t * 2) * 0.08
      const m = core.current.material as THREE.MeshStandardMaterial
      m.emissiveIntensity = detected ? 0.7 + 0.5 * Math.sin(t * 3) : 0.25
    }
    pulses.current.forEach((p, i) => {
      if (!p) return
      const ph = (t * 0.5 + i / 2) % 1
      p.scale.setScalar(0.6 + ph * 2.2)
      ;(p.material as THREE.MeshBasicMaterial).opacity = detected ? (1 - ph) * 0.45 : (1 - ph) * 0.12
    })
  })
  return (
    <group position={[beacon.position[0], 0, beacon.position[2]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.55, 0.85, 40]} />
        <meshBasicMaterial color={T.amber} transparent opacity={detected ? 0.5 : 0.14} depthWrite={false} />
      </mesh>
      {[0, 1].map(i => (
        <mesh key={i} ref={el => { pulses.current[i] = el }} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
          <ringGeometry args={[0.9, 0.96, 48]} />
          <meshBasicMaterial color={T.cyan} transparent opacity={0.2} depthWrite={false} />
        </mesh>
      ))}
      <mesh ref={core}>
        <octahedronGeometry args={[0.26, 0]} />
        <meshStandardMaterial color={detected ? T.amber : '#8b6a3a'} emissive="#ff7a00" emissiveIntensity={0.3} />
      </mesh>
      <pointLight color={T.amber} intensity={detected ? 1.4 : 0.35} distance={4} position={[0, 0.7, 0]} />
      {detected && (
        <Html center distanceFactor={9} position={[0, 1.3, 0]} style={{ pointerEvents: 'none' }}>
          <div style={{ color: T.amber, fontSize: 10, fontWeight: 700, background: '#0B1117cc', padding: '3px 7px', borderRadius: 4, whiteSpace: 'nowrap', border: `1px solid ${T.amber}66` }}>
            ◆ POSSIBLE SURVIVOR · SIM
          </div>
        </Html>
      )}
    </group>
  )
}

// ── Floor, gravel and tactical grid ──
function Floor() {
  const gravel = useMemo(() => {
    const rnd = mulberry32(42)
    return Array.from({ length: 70 }, () => ({
      p: [(rnd() - 0.5) * 22, 0.05, (rnd() - 0.5) * 22] as [number, number, number],
      s: 0.05 + rnd() * 0.11,
      r: [rnd() * 3, rnd() * 3, rnd() * 3] as [number, number, number],
    })).filter(g => Math.hypot(g.p[0] + 10, g.p[2] + 9) > 1.8) // keep the spawn pad clear
  }, [])
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[WORLD_HALF * 2, WORLD_HALF * 2]} />
        <meshStandardMaterial color="#1d2834" roughness={1} />
      </mesh>
      <gridHelper args={[WORLD_HALF * 2, 24, '#37506a', '#26384a']} position={[0, 0.012, 0]} />
      {gravel.map((g, i) => (
        <mesh key={i} position={g.p} rotation={g.r} scale={g.s} material={concreteDark}>
          <dodecahedronGeometry args={[1, 0]} />
        </mesh>
      ))}
      {/* spawn pad */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-10, 0.015, -9]}>
        <ringGeometry args={[1.0, 1.08, 40]} />
        <meshBasicMaterial color={T.green} transparent opacity={0.6} />
      </mesh>
    </>
  )
}

// ── Camera presets ──
function CameraRig({ preset, state }: { preset: CameraPreset; state: MissionState }) {
  const { camera } = useThree()
  const controls = useRef<any>(null)
  const want = useMemo(() => new THREE.Vector3(), [])
  const look = useMemo(() => new THREE.Vector3(), [])
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    if (preset === 'topdown') camera.up.set(0, 0, -1)
    else camera.up.set(0, 1, 0)
    if (preset === 'orbit') {
      camera.position.set(-6, 9, 14)
      controls.current?.target.set(0, 0, 0)
      controls.current?.update()
    }
  }, [preset, camera])

  useFrame((_, dt) => {
    if (preset === 'orbit') return
    const r = stateRef.current.robot
    const k = 1 - Math.exp(-4 * Math.min(dt, 0.05))
    if (preset === 'topdown') {
      want.set(0, 30, 0)
      look.set(0, 0, 0)
    } else {
      const h = r.position.heading
      const fx = r.deployed ? r.position.x : -10
      const fz = r.deployed ? r.position.z : -9
      want.set(fx - Math.sin(h) * 5.5, 3.4, fz + Math.cos(h) * 5.5)
      look.set(fx + Math.sin(h) * 2, 0.5, fz - Math.cos(h) * 2)
    }
    camera.position.lerp(want, k)
    camera.lookAt(look)
  })

  return <OrbitControls ref={controls} makeDefault enabled={preset === 'orbit'} minDistance={3} maxDistance={34} maxPolarAngle={Math.PI / 2.05} />
}

function Scene({ state, preset }: { state: MissionState; preset: CameraPreset }) {
  const detected = new Set(state.survivors.map(s => s.id))
  const path = useMemo(
    () => state.robot.pathHistory.map(([x, , z]) => new THREE.Vector3(x, 0.06, z)),
    [state.robot.pathHistory],
  )
  return (
    <>
      <color attach="background" args={[T.bg]} />
      <fog attach="fog" args={[T.bg, 24, 52]} />

      {/* key + rim + fill lighting */}
      <ambientLight intensity={0.7} />
      <hemisphereLight args={['#8fb2d6', '#2a2118', 0.8]} />
      <directionalLight
        position={[9, 14, 8]}
        intensity={1.7}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
      />
      <directionalLight position={[-9, 6, -12]} intensity={0.9} color={T.cyan} />
      <pointLight position={[8, 2.5, -2]} intensity={0.5} color={T.amber} distance={14} />

      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={4} position={[0, 6, -6]} scale={[12, 2, 1]} color="#cfe8ff" />
        <Lightformer form="rect" intensity={2.4} position={[-6, 3, 4]} scale={[6, 3, 1]} color={T.cyan} />
        <Lightformer form="rect" intensity={1.8} position={[6, 2, 4]} scale={[6, 3, 1]} color={T.amber} />
      </Environment>

      <Floor />
      {OBSTACLES.map((o, i) => <RubbleSlab key={o.id} obs={o} index={i} />)}
      {remainingDebris(state.clearedDebrisIds).map(d => <LooseDebrisPiece key={d.id} piece={d} selected={d.id === state.selectedDebrisId} />)}
      {BEAMS.map(b => <FracturedBeam key={b.id} beam={b} />)}
      {NARROW_PASSAGES.map(p => <NarrowPassage key={p.id} passage={p} />)}
      {HAZARD_ZONES.map(hz => <HazardZone key={hz.id} hz={hz} />)}
      {SURVIVOR_BEACONS.map(b => <SurvivorBeacon key={b.id} beacon={b} detected={detected.has(b.id)} />)}

      {state.robot.deployed && <RobotMesh state={state} />}
      {state.robot.deployed && path.length > 1 && <Line points={path} color={T.cyan} lineWidth={1.5} transparent opacity={0.55} />}

      <CameraRig preset={preset} state={state} />
      <GizmoHelper alignment="bottom-right" margin={[56, 56]}>
        <GizmoViewport />
      </GizmoHelper>
    </>
  )
}

const PRESETS: { id: CameraPreset; label: string; Icon: typeof Orbit }[] = [
  { id: 'follow', label: 'Follow Robot', Icon: Crosshair },
  { id: 'orbit', label: 'Tactical Orbit', Icon: Orbit },
  { id: 'topdown', label: 'Top-Down Map', Icon: MapIcon },
]

export default function RescueViewport3D({ state }: { state: MissionState }) {
  const [preset, setPreset] = useState<CameraPreset>('orbit')
  return (
    <div style={{ width: '100%', height: '100%', background: T.bg, position: 'relative', overflow: 'hidden' }}>
      <Canvas shadows camera={{ position: [-6, 9, 14], fov: 50 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}>
        <Suspense fallback={null}>
          <Scene state={state} preset={preset} />
        </Suspense>
      </Canvas>

      {/* top-left badges */}
      <div
        className="max-w-[calc(100%-130px)] md:max-w-[calc(100%-360px)]" // leaves room for the camera buttons
        style={{ position: 'absolute', top: 10, left: 12, display: 'flex', gap: 6, flexWrap: 'wrap', pointerEvents: 'none' }}
      >
        <span style={{ fontSize: 10, border: `1px solid ${T.green}55`, borderRadius: 4, padding: '2px 7px', color: T.green, background: `${T.bg}cc`, fontWeight: 600 }}>
          ● ENVIRONMENT SIMULATED
        </span>
        <span className="hidden md:inline" style={{ fontSize: 10, border: `1px solid ${T.line}`, borderRadius: 4, padding: '2px 7px', color: T.muted, background: `${T.bg}cc` }}>
          W/S MOVE · A/D TURN · Q/E STRAFE · SPACE E-STOP
        </span>
      </div>

      {/* camera presets */}
      <div style={{ position: 'absolute', top: 10, right: 12, display: 'flex', gap: 4 }}>
        {PRESETS.map(({ id, label, Icon }) => {
          const active = preset === id
          return (
            <button
              key={id}
              onClick={() => setPreset(id)}
              title={label}
              aria-pressed={active}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10, fontWeight: 600,
                padding: '4px 8px', borderRadius: 4, cursor: 'pointer',
                color: active ? T.cyan : T.muted,
                background: active ? `${T.cyan}1a` : `${T.bg}cc`,
                border: `1px solid ${active ? `${T.cyan}66` : T.line}`,
              }}
            >
              <Icon size={12} strokeWidth={2} />
              <span className="hidden md:inline">{label}</span>
            </button>
          )
        })}
      </div>

      {/* legend */}
      <div className="hidden sm:flex" style={{ position: 'absolute', bottom: 10, left: 12, gap: 10, background: `${T.bg}dd`, padding: '4px 9px', border: `1px solid ${T.line}`, borderRadius: 4, fontSize: 10, color: T.muted, pointerEvents: 'none', flexWrap: 'wrap', maxWidth: 'calc(100% - 110px)' }}>
        <span style={{ color: '#7b8792' }}>▰ RUBBLE</span>
        <span style={{ color: '#a8704a' }}>▰ UNSTABLE</span>
        <span style={{ color: '#c9b58a' }}>▰ LOOSE DEBRIS</span>
        <span style={{ color: T.cyan }}>● ROBOT / PATH</span>
        <span style={{ color: T.amber }}>◆ POSSIBLE SURVIVOR</span>
        <span style={{ color: T.red }}>▲ HAZARD</span>
      </div>
    </div>
  )
}
