/**
 * 06 Mission Report, styled as an executive mission dossier.
 * Compiled from live simulated state. Copy Summary, Copy JSON, Download JSON.
 */
import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  CheckCircle, ClipboardList, Copy, Download, FileText, Gauge, Map as MapIcon, Route, ShieldAlert, Timer, Trash2, User, X, XCircle,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MissionReport } from '../../types/rubblex'
import { buildSummaryText } from '../../simulation/report'
import { C, StatusChip } from './ds'
import { useDialog } from './useDialog'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="glass-card overflow-hidden">
      <div className="bg-panel2 px-3 py-2 border-b border-line">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-muted">{title}</span>
      </div>
      <div className="px-3 py-2 space-y-1">{children}</div>
    </div>
  )
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex justify-between items-baseline gap-3 py-0.5">
      <span className="text-[12px] text-muted">{label}</span>
      <span className={`readout text-[12px] font-semibold text-right ${accent ? 'text-amber' : 'text-rx-text'}`}>{value}</span>
    </div>
  )
}

function Tile({ Icon, label, value, unit, color }: { Icon: LucideIcon; label: string; value: string; unit?: string; color: string }) {
  return (
    <div className="glass-card p-3 min-w-0">
      <div className="flex items-center gap-1.5 mb-1.5">
        <Icon size={12} strokeWidth={2} style={{ color }} />
        <span className="text-[11px] text-muted uppercase tracking-[1.2px] truncate">{label}</span>
      </div>
      <div className="flex items-baseline gap-1">
        <strong className="readout text-[20px] font-bold leading-none text-rx-text">{value}</strong>
        {unit && <span className="text-[11px] text-muted">{unit}</span>}
      </div>
    </div>
  )
}

/** Finite number or 'NO SIGNAL'; confidence is clamped to [0, 100]. */
const fmtNum = (n: number, suffix = '') => (Number.isFinite(n) ? `${n}${suffix}` : 'NO SIGNAL')
const fmtConf = (n: number) => (Number.isFinite(n) ? `${Math.min(100, Math.max(0, Math.round(n)))}%` : 'NO SIGNAL')

const List = ({ items, empty }: { items: string[]; empty: string }) =>
  items.length === 0 ? (
    <p className="text-[12px] text-muted py-1">{empty}</p>
  ) : (
    <>{items.map((e, i) => <div key={i} className="readout text-[12px] text-muted py-0.5 break-words">{e}</div>)}</>
  )

function fmtTs(ts: number | null) {
  return ts ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'
}
function fmtDuration(sec: number) {
  const m = Math.floor(sec / 60)
  return m > 0 ? `${m}m ${sec % 60}s` : `${sec}s`
}

export default function MissionReportModal({ report, onClose }: { report: MissionReport; onClose: () => void }) {
  const [copied, setCopied] = useState<'summary' | 'json' | null>(null)
  const dialogRef = useDialog(true, onClose)
  const json = JSON.stringify(report, null, 2)
  const summary = buildSummaryText(report)

  const copy = (text: string, which: 'summary' | 'json') => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(which)
        setTimeout(() => setCopied(null), 1800)
      })
      .catch(() => setCopied(null))
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `rubble-x-report-${report.missionId}-${report.generatedAt}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const sv = report.survivorSignals[0]
  const peak = report.survivorSignals.reduce((m, s) => Math.max(m, Number.isFinite(s.confidence) ? Math.min(100, Math.max(0, s.confidence)) : 0), 0)

  const btn = 'inline-flex items-center justify-center gap-2 border rounded-[8px] px-3 py-2.5 text-[13px] font-semibold transition-all'

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-start justify-center p-4 overflow-y-auto"
      style={{ background: 'rgba(5,10,16,0.78)', backdropFilter: 'blur(10px)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-title"
    >
      <div
        className="modal-in bg-[#111922]/90 backdrop-blur-xl border border-[#263342]/80 ring-1 ring-inset ring-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.6)] rounded-[12px] w-full max-w-3xl flex flex-col overflow-hidden"
        style={{ maxHeight: 'calc(100vh - 32px)' }}
      >
        {/* dossier header */}
        <div className="relative px-5 pt-4 pb-3 border-b border-line shrink-0 bg-gradient-to-b from-cyan/[0.06] to-transparent">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img src="/logo.png" alt="" className="h-9 w-auto shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] text-muted tracking-[2px] uppercase">RUBBLE-X · Executive mission dossier</p>
                <h2 id="report-title" className="text-[16px] font-bold text-rx-text tracking-wide">Mission Report</h2>
                <p className="readout text-[11px] text-muted truncate">
                  MISSION {report.missionId} · GENERATED {fmtTs(report.generatedAt)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <StatusChip variant="simulated" Icon={ShieldAlert} label="SIMULATED / PROTOTYPE" />
              <button onClick={onClose} aria-label="Close report" className="p-1.5 rounded-[4px] text-muted hover:text-rx-text hover:bg-panel2 transition-colors">
                <X size={18} strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="bg-amber/5 border border-amber/25 rounded-[8px] px-3 py-2 text-[11px] text-amber">{report.disclaimer}</div>

          {/* metric tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <Tile Icon={Timer} label="Duration" value={fmtDuration(report.deploymentDurationSec)} color={C.cyan} />
            <Tile Icon={Route} label="Distance (SIM)" value={fmtNum(report.distanceTravelledM)} unit="m" color={C.cyan} />
            <Tile Icon={MapIcon} label="Area mapped (SIM)" value={fmtNum(report.areaMappedM2)} unit="m²" color={C.cyan} />
            <Tile Icon={Gauge} label="Coverage (SIM)" value={fmtNum(report.missionProgress)} unit="%" color={C.green} />
            <Tile Icon={User} label="Signals · peak SIM conf." value={`${report.survivorSignals.length} · ${Math.round(peak)}`} unit="%" color={C.amber} />
            <Tile Icon={Trash2} label="Completed loose-debris clearances" value={`${report.looseDebrisClearances}`} color={C.amber} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Section title="Mode history"><List items={report.modeHistory} empty="No mode changes recorded." /></Section>
            <Section title="Pod history"><List items={report.podHistory} empty="No pod changes recorded." /></Section>
          </div>

          <Section title="Survivor detection (illustrative)">
            {sv ? (
              <>
                <Row label="Signal" value={sv.id} />
                <Row label="Simulated confidence" value={fmtConf(sv.confidence)} accent />
                <Row label="Coordinates (X / Y / Z)" value={sv.position.map(n => n.toFixed(1)).join(' / ')} />
                <Row label="Thermal / acoustic evidence" value={`${sv.thermalEvidence ? 'yes' : 'no'} / ${sv.acousticEvidence ? 'yes' : 'no'}`} />
                <Row label="Operator confirmed" value={sv.confirmedByOperator ? 'yes' : 'not yet'} />
              </>
            ) : (
              <p className="text-[12px] text-muted py-1">No survivor signal marked this mission.</p>
            )}
          </Section>

          <Section title="Medical reachback actions (first-aid only)"><List items={report.medicalActions} empty="No medical actions recorded." /></Section>

          <Section title="Field action outcomes · an approval is not a completion">
            {report.fieldActions.length === 0 && <p className="text-[12px] text-muted py-1">No field actions requested.</p>}
            {report.fieldActions.map(a => (
              <div key={a.id} className="py-1">
                <Row label={`${a.target.label} (${a.target.id})`} value={a.status} accent={a.status !== 'COMPLETED'} />
                <p className="readout text-[11px] text-muted">{a.history.map(h => `${fmtTs(h.at)} ${h.status}`).join(' → ')}</p>
                <p className="text-[11px] text-muted">{a.history[a.history.length - 1].note}</p>
              </div>
            ))}
          </Section>

          {/* timeline audit log */}
          <Section title="Human approval audit log · timeline">
            {report.approvalAuditLog.length === 0 && <p className="text-[12px] text-muted py-1">No approval decisions recorded.</p>}
            <ol className="relative ml-2 border-l border-line pl-4 space-y-2.5 py-1">
              {report.approvalAuditLog.map(r => (
                <li key={r.id} className="relative">
                  <span
                    className="absolute -left-[22px] top-0.5 w-3 h-3 rounded-full border flex items-center justify-center bg-panel"
                    style={{ borderColor: r.approved ? C.green : C.red }}
                  >
                    {r.approved ? <CheckCircle size={8} strokeWidth={3} color={C.green} /> : <XCircle size={8} strokeWidth={3} color={C.red} />}
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <ClipboardList size={12} strokeWidth={2} className="text-muted shrink-0" />
                    <span className="text-[12px] text-rx-text">{r.action}</span>
                    <StatusChip variant={r.approved ? 'nominal' : 'critical'} Icon={r.approved ? CheckCircle : XCircle} label={r.approved ? 'APPROVED' : 'REJECTED'} />
                  </div>
                  <div className="readout text-[11px] text-muted mt-0.5">{fmtTs(r.timestamp)} · {r.note}</div>
                </li>
              ))}
            </ol>
          </Section>
        </div>

        <div className="shrink-0 px-5 py-4 border-t border-line grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button onClick={() => copy(summary, 'summary')} className={`${btn} border-line bg-panel2 text-muted hover:border-cyan/60 hover:text-rx-text`}>
            {copied === 'summary' ? <CheckCircle size={14} strokeWidth={2} /> : <FileText size={14} strokeWidth={2} />}
            {copied === 'summary' ? 'Copied' : 'Copy Summary'}
          </button>
          <button onClick={() => copy(json, 'json')} className={`${btn} border-line bg-panel2 text-muted hover:border-cyan/60 hover:text-rx-text`}>
            {copied === 'json' ? <CheckCircle size={14} strokeWidth={2} /> : <Copy size={14} strokeWidth={2} />}
            {copied === 'json' ? 'Copied' : 'Copy JSON'}
          </button>
          <button onClick={download} className={`${btn} border-amber bg-amber text-[#1b1208] font-bold hover:brightness-110`}>
            <Download size={14} strokeWidth={2} />
            Download JSON
          </button>
        </div>
      </div>
    </div>
  )
}
