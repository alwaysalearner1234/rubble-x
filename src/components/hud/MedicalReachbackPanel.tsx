/**
 * 05 Medical Reachback. Every value is SIMULATED. Not a medical diagnosis.
 * Scope: first-aid supply delivery and a simulated remote-professional link. No surgery.
 */
import { AlertTriangle, Heart, Lock, Package, Radio, Stethoscope, Thermometer, User, Video } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MissionState } from '../../types/rubblex'
import { store } from '../../simulation/missionStore'
import { canRequestFirstAid } from '../../simulation/safety'
import { Btn, C, PanelHeader, StatusChip } from './ds'
import { MiniBar, SignalTrace } from './gauges'

function Row({ Icon, label, value }: { Icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-line/50 last:border-0">
      <span className="flex items-center gap-2 text-[11px] text-muted">
        <Icon size={12} strokeWidth={2} /> {label}
      </span>
      <span className="text-[11px] text-rx-text font-medium tabular text-right">{value}</span>
    </div>
  )
}

export default function MedicalReachbackPanel({ state }: { state: MissionState }) {
  const mr = state.medicalReachback
  const gate = canRequestFirstAid(state)
  const link = state.robot.linkQuality
  const pendingAid = state.approvalRequest.pending && state.approvalRequest.kind === 'FIRST_AID_DELIVERY'
  const pct = state.ai.survivorConfidence

  if (!mr.unlocked) {
    return (
      <section className="glass-panel overflow-hidden">
        <PanelHeader section="05" title="Medical Reachback" right={<StatusChip variant="default" Icon={Lock} label="LOCKED" />} />
        <div className="p-4 flex flex-col items-center gap-2 text-center">
          <User size={28} strokeWidth={1.5} className="text-muted opacity-40" />
          <p className="text-muted text-[11px] max-w-xs">
            Unlocks when simulated survivor confidence reaches 50%. Current: <span className="tabular text-rx-text">{pct}%</span>.
          </p>
          <StatusChip variant="simulated" label="SIMULATED · NOT A MEDICAL SYSTEM" size="md" />
        </div>
      </section>
    )
  }

  return (
    <section className="glass-panel overflow-hidden">
      <PanelHeader
        section="05"
        title="Medical Reachback"
        right={
          <>
            <StatusChip variant="simulated" label="SIM" />
            <StatusChip variant="warning" Icon={User} label="SURVIVOR LOCATED" pulse />
          </>
        }
      />

      <div className="p-3 space-y-3">
        <div className="bg-red/10 border border-red/30 rounded-[8px] px-3 py-2 text-[10px] text-red flex items-start gap-2 ring-1 ring-inset ring-white/5">
          <AlertTriangle size={14} strokeWidth={2} className="shrink-0 mt-0.5" />
          <span>
            <strong>Simulated Telemetry — Not a Medical Diagnosis.</strong> Indicators are mock data for demonstration.
            First-aid reachback only. No surgical or clinical actions.
          </span>
        </div>

        <div className="glass-card p-3">
          <div className="flex items-center gap-2 mb-1">
            <Stethoscope size={14} strokeWidth={2} className="text-cyan" />
            <span className="text-[11px] font-semibold uppercase tracking-wide">Visual patient assessment</span>
            <StatusChip variant="simulated" label="SIM" />
          </div>
          <Row Icon={User} label="Posture / movement" value={mr.patientAssessment.postureStatus} />
          <Row Icon={Heart} label="Responsiveness" value={mr.patientAssessment.responsiveness} />
          <Row Icon={Thermometer} label="Thermal indicator" value={mr.patientAssessment.thermalReading} />
          <Row Icon={Heart} label="Respiratory indicator" value={mr.patientAssessment.respiratoryRate} />
          <div className="mt-2 space-y-2">
            <MiniBar value={pct} color={C.amber} label="Survivor confidence · SIM" />
            <MiniBar value={link} color={link > 50 ? C.green : link > 15 ? C.amber : C.red} label="Reachback link quality · SIM" />
            <SignalTrace active={mr.doctorRelayActive} intensity={link} color={C.green} />
          </div>
          <p className="text-[9px] text-muted mt-1 uppercase tracking-wide">
            Bars show simulated signal levels, not patient vitals. Not a medical diagnosis.
          </p>
        </div>

        <div className="glass-card p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide">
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
                  <span className="block text-[8px] text-muted tracking-widest">{k} · SIM</span>
                  <span className="block text-[10px] text-green readout font-semibold">{v}</span>
                </div>
              ))}
            </div>
          )}
          <Btn
            variant={mr.doctorRelayActive ? 'warn' : 'primary'}
            onClick={() => store.toggleDoctorRelay()}
            Icon={Radio}
            className="w-full"
            disabled={!mr.doctorRelayActive && state.robot.fault === 'COMMS_LOSS'}
          >
            {mr.doctorRelayActive ? 'Disconnect Doctor Relay' : 'Connect Doctor Relay'}
          </Btn>
          {state.robot.fault === 'COMMS_LOSS' && <p className="text-[10px] text-red">Communications lost. Relay unavailable.</p>}
        </div>

        <div className="glass-card p-3 space-y-2">
          <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide">
            <Package size={14} strokeWidth={2} className={state.moduleBay.docked === 'MEDICAL_POD' ? 'text-green' : 'text-muted'} />
            Deliver first-aid supplies
          </span>
          {mr.suppliesDelivered ? (
            <StatusChip variant="nominal" label="SUPPLIES DELIVERED (SIM)" size="md" />
          ) : (
            <>
              <p className="text-[10px] text-muted">First-aid kit only. Requires MEDICAL POD docked and operator approval.</p>
              <Btn variant="primary" onClick={() => store.requestFirstAid()} disabled={!gate.ok} Icon={Package} className="w-full">
                {pendingAid ? 'Awaiting Approval…' : 'Deliver First-Aid Supplies'}
              </Btn>
              {!gate.ok && !pendingAid && <p className="text-[10px] text-amber">{gate.reason}</p>}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
