import { lazy, Suspense, useState } from 'react'
import type { ReactElement } from 'react'
import { FileText } from 'lucide-react'
import { useMission } from '../simulation/useMission'
import { store } from '../simulation/missionStore'
import type { MissionReport } from '../types/rubblex'
import TelemetryPanel from '../components/hud/TelemetryPanel'
import SensorPanel from '../components/hud/SensorPanel'
import AIIntelPanel from '../components/hud/AIIntelPanel'
import TacticalMap from '../components/hud/TacticalMap'
import EventLog from '../components/hud/EventLog'
import ControlPanel from '../components/hud/ControlPanel'
import ModuleBaySelector from '../components/hud/ModuleBaySelector'
import RescueOpsPanel from '../components/hud/RescueOpsPanel'
import MedicalReachbackPanel from '../components/hud/MedicalReachbackPanel'
import ConfirmationModal from '../components/hud/ConfirmationModal'
import MissionReportModal from '../components/hud/MissionReportModal'
import FaultBanner from '../components/hud/FaultBanner'
import { PanelHeader, StatusChip } from '../components/hud/ds'
import MissionStatusBar from '../components/hud/MissionStatusBar'
import MissionHeader from './MissionHeader'
import ViewFilterBar, { GuardrailStrip, type ViewFilter } from './ViewFilterBar'
import { useKeyboardControls } from './useKeyboardControls'

const RescueViewport3D = lazy(() => import('../components/simulation/RescueViewport3D'))

export default function App() {
  const [state] = useMission()
  const [view, setView] = useState<ViewFilter>('all')
  const [report, setReport] = useState<MissionReport | null>(null)
  useKeyboardControls(report !== null)

  const openReport = () => setReport(store.generateReport())

  const viewport = (
    <section key="viewport" className="glass-panel overflow-hidden">
      <PanelHeader
        title="Live Environment Simulation"
        right={
          <>
            <StatusChip variant="simulated" label="SIMULATED" />
            <StatusChip variant="info" label={state.robot.operatingMode} />
          </>
        }
      />
      <div style={{ height: 'clamp(300px, 52vh, 560px)', position: 'relative' }}>
        <Suspense fallback={<div className="flex items-center justify-center h-full text-muted text-sm">Loading 3D environment…</div>}>
          <RescueViewport3D state={state} />
        </Suspense>
      </div>
    </section>
  )
  const telemetry = <TelemetryPanel key="telemetry" state={state} />
  const controls = <ControlPanel key="controls" state={state} />
  const bay = <ModuleBaySelector key="bay" state={state} />
  const sensors = <SensorPanel key="sensors" state={state} />
  const ai = <AIIntelPanel key="ai" state={state} />
  const rescue = <RescueOpsPanel key="rescue" state={state} />
  const medical = <MedicalReachbackPanel key="medical" state={state} />
  const map = <TacticalMap key="map" state={state} />
  const log = <EventLog key="log" state={state} />
  const operations = (
    // The log grows to fill whatever height is left, so neither column ends in a gap.
    <div key="operations" className="grid gap-4 md:max-lg:grid-cols-2 xl:grid-cols-2">
      <div className="flex flex-col gap-4 min-w-0">
        {rescue}
        {map}
      </div>
      <div className="flex flex-col gap-4 min-w-0 [&>*:last-child]:flex-1">
        {medical}
        {log}
      </div>
    </div>
  )
  const mapLog = (
    <div key="maplog" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <TacticalMap state={state} />
      <EventLog state={state} />
    </div>
  )
  const reportCard = (
    <section key="reportCard" className="glass-panel overflow-hidden">
      <PanelHeader title="Mission Report" right={<StatusChip variant="simulated" label="SIMULATED DATA" />} />
      <div className="p-6 flex flex-col items-center gap-4 text-center">
        <FileText size={32} strokeWidth={1.5} className="text-muted" />
        <p className="text-muted text-[13px] max-w-md">
          Compile duration, area mapped, mode and pod history, survivor coordinates and confidence, medical actions,
          loose-debris interventions and the full human approval audit log.
        </p>
        <button
          onClick={openReport}
          className="inline-flex items-center gap-2 border border-amber bg-amber text-[#1b1208] rounded-[8px] px-4 py-2.5 text-[13px] font-bold hover:opacity-90 transition-opacity"
        >
          <FileText size={14} strokeWidth={2} />
          Generate Mission Report
        </button>
      </div>
    </section>
  )

  const layouts: Record<ViewFilter, { left: ReactElement[]; right: ReactElement[] }> = {
    all: { left: [viewport, sensors, operations], right: [controls, bay, ai, telemetry] },
    mission: { left: [viewport, mapLog], right: [controls, telemetry] },
    robot: { left: [viewport, telemetry], right: [controls, bay] },
    sensors: { left: [viewport, sensors], right: [ai, map] },
    rescue: { left: [viewport, rescue, log], right: [controls, bay] },
    medical: { left: [viewport, medical], right: [controls, bay, ai] },
    report: { left: [reportCard], right: [log] },
  }
  const { left, right } = layouts[view]

  return (
    <div className="min-h-screen bg-bg text-rx-text font-sans flex flex-col">
      <header className="sticky top-0 z-30 bg-panel border-b border-line">
        <MissionHeader state={state} onReport={openReport} />
        <ViewFilterBar active={view} onChange={setView} />
        <GuardrailStrip />
      </header>

      <main className="flex-1 max-w-[1680px] w-full mx-auto px-3 md:px-5 py-4 grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(340px,0.9fr)]">
        <div className="lg:col-span-2 space-y-4 min-w-0">
          <FaultBanner state={state} />
          <MissionStatusBar state={state} />
        </div>
        {/* One column on small screens: main view, the first two right-hand panels, then the rest. */}
        <div className="contents lg:flex flex-col gap-4 min-w-0 max-lg:[&>*]:order-3 max-lg:[&>*:first-child]:order-1 [&>*]:min-w-0">
          {left}
        </div>
        <div className="contents lg:flex flex-col gap-4 min-w-0 max-lg:[&>*]:order-4 max-lg:[&>*:nth-child(-n+2)]:order-2 [&>*]:min-w-0">{right}</div>
      </main>

      <footer className="max-w-[1680px] w-full mx-auto px-4 md:px-6 pb-6 pt-2">
        <p className="text-[11px] text-muted border-t border-line pt-3 leading-relaxed">
          <strong className="text-amber">SIMULATED / PROTOTYPE.</strong> RUBBLE-X is a concept-stage software simulation. Robot movement,
          transformation, telemetry, sensor detections, survivor confidence, medical indicators, pod operations and AI advisories are
          simulated and not connected to hardware. Confidence values are illustrative, not validated probabilities. Scope is loose
          non-structural debris and first-aid reachback only. Not a medical diagnosis. Do not use for real rescue or medical decisions.
        </p>
      </footer>

      <ConfirmationModal state={state} />
      {report && <MissionReportModal report={report} onClose={() => setReport(null)} />}
    </div>
  )
}
