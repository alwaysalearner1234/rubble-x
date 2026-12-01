import { useRef, useEffect } from 'react'
import type { MissionState } from '../../types/rubblex'
import { PanelHeader, StatusChip } from './ds'
import { TUNNEL_WALLS, remainingDebris } from '../../simulation/worldQueries'
import { OBSTACLES, HAZARD_ZONES, WORLD_HALF } from '../../simulation/worldConfig'

interface Props { state: MissionState }

// Square, because the world is square. Any other shape cuts part of it off.
const MAP_PX = 360
const MAP_SCALE = 3

function worldToCanvas(wx: number, wz: number, cw: number, ch: number): [number, number] {
  const span = WORLD_HALF * 2
  return [((wx + WORLD_HALF) / span) * cw, ((wz + WORLD_HALF) / span) * ch]
}

export default function TacticalMap({ state }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    // Draw in MAP_PX units. The bitmap is larger so that it stays sharp.
    const cw = MAP_PX, ch = MAP_PX
    ctx.setTransform(MAP_SCALE, 0, 0, MAP_SCALE, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
    // background
    ctx.fillStyle = '#0d1922'
    ctx.fillRect(0, 0, cw, ch)
    // grid
    ctx.strokeStyle = '#1e3040'
    ctx.lineWidth = 0.5
    const step = cw / 12
    for (let i = 0; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, ch); ctx.stroke() }
    for (let i = 0; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(cw, i * step); ctx.stroke() }
    // obstacles
    OBSTACLES.forEach(obs => {
      const [ox, , oz] = obs.position
      const [sw, , sd] = obs.size
      const scale = cw / (WORLD_HALF * 2)
      const px = (ox - sw / 2 + WORLD_HALF) * scale
      const py = (oz - sd / 2 + WORLD_HALF) * scale
      ctx.fillStyle = obs.unstable ? '#c0683a88' : '#4a5a6588'
      ctx.strokeStyle = obs.unstable ? '#ff9d42' : '#697780'
      ctx.lineWidth = 1
      ctx.fillRect(px, py, sw * scale, sd * scale)
      ctx.strokeRect(px, py, sw * scale, sd * scale)
    })
    // loose debris: removed once cleared, outlined when selected
    remainingDebris(state.clearedDebrisIds).forEach(d => {
      const scale = cw / (WORLD_HALF * 2)
      const [px, py] = worldToCanvas(d.position[0] - d.size[0] / 2, d.position[2] - d.size[2] / 2, cw, ch)
      ctx.fillStyle = '#c9b58a'
      ctx.fillRect(px, py, d.size[0] * scale, d.size[2] * scale)
      if (d.id === state.selectedDebrisId) {
        ctx.strokeStyle = '#38BDF8'; ctx.lineWidth = 2
        ctx.strokeRect(px - 3, py - 3, d.size[0] * scale + 6, d.size[2] * scale + 6)
      }
    })
    // tunnel walls
    ctx.fillStyle = '#697780'
    TUNNEL_WALLS.forEach(w => {
      const scale = cw / (WORLD_HALF * 2)
      const [px, py] = worldToCanvas(w.position[0] - w.size[0] / 2, w.position[2] - w.size[2] / 2, cw, ch)
      ctx.fillRect(px, py, w.size[0] * scale, w.size[2] * scale)
    })
    // hazard zones
    HAZARD_ZONES.forEach(hz => {
      const [hx, , hz2] = hz.position
      const [cx2, cy2] = worldToCanvas(hx, hz2, cw, ch)
      const r = hz.radius * (cw / (WORLD_HALF * 2))
      ctx.beginPath(); ctx.arc(cx2, cy2, r, 0, Math.PI * 2)
      ctx.fillStyle = '#ff5e6230'; ctx.fill()
      ctx.strokeStyle = '#EF4444'; ctx.lineWidth = 1; ctx.stroke()
    })
    // explored path
    const path = state.robot.pathHistory
    if (path.length > 1) {
      ctx.beginPath()
      const [x0, , z0] = path[0]
      const [sx, sy] = worldToCanvas(x0, z0, cw, ch)
      ctx.moveTo(sx, sy)
      for (let i = 1; i < path.length; i++) {
        const [xi, , zi] = path[i]
        const [px, py] = worldToCanvas(xi, zi, cw, ch)
        ctx.lineTo(px, py)
      }
      ctx.strokeStyle = '#48d6e860'; ctx.lineWidth = 1.5; ctx.stroke()
    }
    // Only signals marked by a scan. The map must not reveal one the robot hasn't found.
    state.survivors.forEach(sv => {
      const [bx, by] = worldToCanvas(sv.position[0], sv.position[2], cw, ch)
      ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2)
      ctx.fillStyle = '#F59E0B'; ctx.fill()
      ctx.strokeStyle = '#F59E0B'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2); ctx.stroke()
      ctx.font = '600 11px Inter,sans-serif'
      // Below the marker on a dark plate, kept inside the map edges.
      const text = 'POSSIBLE SURVIVOR'
      const w = ctx.measureText(text).width + 8
      const left = Math.min(Math.max(bx - w / 2, 2), cw - w - 2)
      ctx.fillStyle = '#0B1117e6'
      ctx.fillRect(left, by + 14, w, 17)
      ctx.fillStyle = '#F59E0B'
      ctx.fillText(text, left + 4, by + 26)
    })
    // robot
    if (state.robot.deployed) {
      const { x, z } = state.robot.position
      const [rx, ry] = worldToCanvas(x, z, cw, ch)
      ctx.beginPath(); ctx.arc(rx, ry, 5, 0, Math.PI * 2)
      const rColor = state.robot.stopped ? '#EF4444' : '#38BDF8'
      ctx.fillStyle = rColor; ctx.fill()
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke()
      // heading arrow
      const h = state.robot.position.heading
      ctx.beginPath(); ctx.moveTo(rx, ry)
      ctx.lineTo(rx + Math.sin(h) * 10, ry - Math.cos(h) * 10)
      ctx.strokeStyle = rColor; ctx.lineWidth = 1.5; ctx.stroke()
    }
  }, [state])

  return (
    <section className="glass-panel overflow-hidden">
      <PanelHeader title="Tactical Map" right={<><StatusChip variant="simulated" label="SIMULATED" /><span className="text-[11px] text-muted readout">SECTOR 04</span></>} />
      <div className="p-3">
        <canvas
          ref={canvasRef}
          width={MAP_PX * MAP_SCALE}
          height={MAP_PX * MAP_SCALE}
          style={{ width: '100%', height: 'auto', borderRadius: 6, border: '1px solid #263746', display: 'block' }}
          aria-label="Simulated 2D tactical rescue map"
        />
        <div className="mt-2 flex gap-3 flex-wrap text-[11px] text-muted">
          <span className="text-[#4a5a65]">▰ RUBBLE</span>
          <span className="text-[#c0683a]">▰ UNSTABLE</span>
          <span className="text-[#c9b58a]">▰ LOOSE DEBRIS</span>
          <span className="text-cyan">● ROBOT</span>
          <span className="text-amber">◆ SURVIVOR</span>
          <span className="text-red">● HAZARD</span>
        </div>
        <p className="text-[11px] text-muted mt-1">Simulated positions only. No real GPS or structural data.</p>
      </div>
    </section>
  )
}
