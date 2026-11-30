/**
 * 05 Medical Reachback. Every value is SIMULATED. Not a medical diagnosis.
 * Scope: first-aid supply delivery and a simulated remote-professional link. No surgery.
 */
import { AlertTriangle, Heart, Lock, Package, Radio, Stethoscope, Thermometer, User, Video } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MissionState } from '../../types/rubblex'
import { store } from '../../simulation/missionStore'
import { DROP_RANGE_M, activeAction, canRequestFirstAid } from '../../simulation/safety'
import { survivorStatus } from '../../simulation/survivorStatus'
import ActionOutcome from './ActionOutcome'
import TargetPicker from './TargetPicker'
import { Btn, C, PanelHeader, StatusChip } from './ds'
import { MiniBar, SignalTrace } from './gauges'

function Row({ Icon, label, value }: { Icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-line/50 last:border-0">
      <span className="flex items-center gap-2 text-[12px] text-muted">
        <Icon size={12} strokeWidth={2} /> {label}
      </span>
      <span className="text-[12px] text-rx-text font-medium tabular text-right">{value}</span>
    </div>
  )
}

export default function MedicalReachbackPanel({ state }: { state: MissionState }) {
  const mr = state.medicalReachback
  const gate = canRequestFirstAid(state)
  const link = state.robot.linkQuality
  const pendingAid = state.approvalRequest.pending && state.approvalRequest.kind === 'FIRST_AID_DELIVERY'
  const pct = state.ai.survivorConfidence
  const status = survivorStatus(state)
  const { x, z } = state.robot.position

  if (!mr.unlocked) {
    return (
      <section className="glass-panel overflow-hidden">
        <PanelHeader title="Medical Reachback" right={<StatusChip variant="default" Icon={Lock} label="LOCKED" />} />
        <div className="p-4 flex flex-col items-center gap-2 text-center">
          <User size={28} strokeWidth={1.5} className="text-muted opacity-40" />
          <p className="text-muted text-[12px] max-w-xs">
            Unlocks when simulated survivor confidence reaches 50%. {status.stale ? 'Last known' : 'Current'}: <span className="tabular text-rx-text">{pct}%</span>.
          </p>
          <StatusChip variant="simulated" label="SIMULATED · NOT A MEDICAL SYSTEM" size="md" />
        </div>
      </section>
    )
  }

  return (
    <section className="glass-panel overflow-hidden">
      <PanelHeader
        title="Medical Reachback"
        right={
          <>
            <StatusChip variant="simulated" label="SIM" />
            <StatusChip variant={status.level === 'NONE' ? 'default' : 'warning'} Icon={User} label={status.label} pulse={status.level === 'MARKED' && !status.stale} />
          </>
        }
      />

      <div className="p-3 space-y-3">
        <p className="text-[11px] text-muted">{status.detail}</p>
        <div className="bg-red/10 border border-red/30 rounded-[8px] px-3 py-2 text-[11px] text-red flex items-start gap-2 ring-1 ring-inset ring-white/5">
          <AlertTriangle size={14} strokeWidth={2} className="shrink-0 mt-0.5" />
          <span>
            <strong>Simulated Telemetry — Not a Medical Diagnosis.</strong> Indicators are mock data for demonstration.
            First-aid reachback only. No surgical or clinical actions.
          </span>
        </div>

        <div className="glass-card p-3">
          <div className="flex items-center gap-2 mb-1">
            <Stethoscope size={14} strokeWidth={2} className="text-cyan" />
            <span className="text-[12px] font-semibold uppercase tracking-wide">Visual patient assessment</span>
            <StatusChip variant="simulated" label="SIM" />
          </div>
          {mr.patientAssessment.generatedAt === null ? (
            <p className="text-[11px] text-amber">No assessment yet. Run a sensor scan where confidence is at least 50%.</p>
          ) : (
            <p className="text-[11px] text-muted">From the scan at {new Date(mr.patientAssessment.generatedAt).toLocaleTimeString()}. Not a live reading.</p>
          )}
          <Row Icon={User} label="Posture / movement" value={mr.patientAssessment.postureStatus} />
          <Row Icon={Heart} label="Responsiveness" value={mr.patientAssessment.responsiveness} />
          <Row Icon={Thermometer} label="Thermal indicator" value={mr.patientAssessment.thermalReading} />
          <Row Icon={Heart} label="Respiratory indicator" value={mr.patientAssessment.respiratoryRate} />
          <div className="mt-2 space-y-2">
            <MiniBar value={pct} color={C.amber} label={`${status.stale ? 'Last known' : 'Current'} confidence at robot · SIM`} />
            <MiniBar value={link} color={link > 50 ? C.green : link > 15 ? C.amber : C.red} label="Reachback link quality · SIM" />
            <SignalTrace active={mr.doctorRelayActive} intensity={link} color={C.green} />
          </div>
          <p className="text-[11px] text-muted mt-1 uppercase tracking-wide">
            Bars show simulated signal levels, not patient vitals. Not a medical diagnosis.
          </p>
        </div>

        <div className="glass-card p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide">
              <Video size={14} strokeWidth={2} className={mr.doctorRelayActive ? 'text-green' : 'text-muted'} />
              Remote medical professional link
            </span>
            {mr.doctorRelayActive ? <StatusChip variant="nominal" Icon={Radio} label="CONNECTED" pulse /> : <StatusChip variant="default" label="OFFLINE" />}
          </div>
          {mr.doctorRelayActive && (
            <div className="grid grid-cols-3 gap-1.5 text-center">
              {[
                ['AUDIO', `${Math.max(8, Math.round(link * 0.48))} kbps`],
                ['VIDEO', link > 60 ? '360p · 15 fps' : '180p · 6 fps'],
                ['LATENCY', `${80 + Math.round((100 - link) * 6)} ms`],
              ].map(([k, v]) => (
                <div key={k} className="bg-bg border border-line rounded-[4px] py-1">
                  <span className="block text-[11px] text-muted tracking-widest">{k} · SIM</span>
                  <span className="block text-[11px] text-green readout font-semibold">{v}</span>
                </div>
              ))}
            </div>
          )}
          <Btn
            variant={mr.doctorRelayActive ? 'warn' : 'default'}
            onClick={() => store.toggleDoctorRelay()}
            Icon={Radio}
            className="w-full"
            disabled={!mr.doctorRelayActive && state.robot.fault === 'COMMS_LOSS'}
          >
            {mr.doctorRelayActive ? 'Disconnect Doctor Relay' : 'Connect Doctor Relay'}
          </Btn>
          {state.robot.fault === 'COMMS_LOSS' && <p className="text-[11px] text-red">Communications lost. Relay unavailable.</p>}
        </div>

        <div className="glass-card p-3 space-y-2">
          <span className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide">
            <Package size={14} strokeWidth={2} className={state.moduleBay.docked === 'MEDICAL_POD' ? 'text-green' : 'text-muted'} />
            Deliver first-aid supplies
          </span>
          {mr.suppliesDelivered ? (
            <StatusChip variant="nominal" label="SUPPLIES DELIVERED (SIM)" size="md" />
          ) : (
            <>
              <p className="text-[11px] text-muted">First-aid kit only. Requires MEDICAL POD docked, a marked drop-off point in range and operator approval.</p>
              <TargetPicker
                title="Drop-off point"
                options={state.survivors.map(sv => ({
                  id: sv.id,
                  label: 'Marked survivor signal',
                  distanceM: Math.hypot(x - sv.position[0], z - sv.position[2]),
                }))}
                selectedId={state.selectedDropPointId}
                rangeM={DROP_RANGE_M}
                emptyText="No drop-off point. Run a sensor scan to mark one."
                disabled={state.approvalRequest.pending || activeAction(state) !== null}
                onSelect={id => store.selectDropPoint(id)}
              />
              <Btn variant="primary" onClick={() => store.requestFirstAid()} disabled={!gate.ok} Icon={Package} className="w-full">
                {pendingAid ? 'Awaiting Approval…' : 'Deliver First-Aid Supplies'}
              </Btn>
              {!gate.ok && !pendingAid && <p className="text-[11px] text-amber">{gate.reason}</p>}
            </>
          )}
          <ActionOutcome state={state} kind="FIRST_AID_DELIVERY" />
        </div>
      </div>
    </section>
  )
}
