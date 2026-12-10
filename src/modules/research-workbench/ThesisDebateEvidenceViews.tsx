import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
} from '../../components/ui/TerminalPrimitives.tsx';
import { formatIDR, formatPct } from '../../lib/finance.ts';
import {
  exportHtmlFile,
  exportInstitutionalReportPDF,
  exportJsonFile,
  exportToCSV,
  exportWorkbookSheets,
} from '../../lib/exporters.ts';
import type { ResearchWorkspacePayload } from './types.ts';

// 14. Investment Thesis Builder
export function ThesisBuilderView({
  payload,
  onSaveThesis,
  saving,
}: {
  payload: ResearchWorkspacePayload;
  onSaveThesis: (body: Record<string, unknown>) => Promise<void>;
  saving: boolean;
}) {
  const th = payload.thesis;
  const h = payload.companyHeader;
  const [title, setTitle] = useState(th?.title ?? `Tesis Investasi ${h.symbol}`);
  const [conviction, setConviction] = useState<'HIGH' | 'MEDIUM' | 'LOW'>(th?.conviction ?? 'MEDIUM');
  const [rating, setRating] = useState(h.rating);
  const [horizon, setHorizon] = useState(th?.horizon ?? '1-3 Tahun');
  const [targetPrice, setTargetPrice] = useState(String(th?.targetPrice ? Number(th.targetPrice) : h.targetPrice ?? h.lastPrice));
  const [entryRationale, setEntryRationale] = useState(th?.entryRationale ?? payload.businessModel.narrativeSummary);
  const [exitRationale, setExitRationale] = useState(th?.exitRationale ?? 'Penurunan ROE di bawah cost of equity selama 2 kuartal beruntun.');
  const [riskFactors, setRiskFactors] = useState(th?.riskFactors ?? payload.risks.map((r) => r.riskTitle).join('; '));
  const [catalysts, setCatalysts] = useState(th?.catalysts ?? payload.catalysts.map((c) => c.title).join('; '));
  const [status, setStatus] = useState<'ACTIVE' | 'CLOSED' | 'WATCHING'>(th?.status ?? 'ACTIVE');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void onSaveThesis({
      title,
      conviction,
      rating,
      horizon,
      targetPrice: Number(targetPrice),
      entryRationale,
      exitRationale,
      riskFactors,
      catalysts,
      status,
    });
  };

  return (
    <Panel>
      <SectionHeader title="14. Structured Investment Thesis Builder" meta={[`Emiten ${h.symbol}`, `Status ${status}`]} />
      <form onSubmit={handleSubmit} className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="lg:col-span-2">
          <label htmlFor="th-title" className="block text-[11px] text-[var(--wt-muted)] mb-1">Judul Tesis Investasi</label>
          <input id="th-title" value={title} onChange={(e) => setTitle(e.target.value)} className="wt-input w-full" required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="th-rating" className="block text-[11px] text-[var(--wt-muted)] mb-1">Rekomendasi</label>
            <select id="th-rating" value={rating} onChange={(e) => setRating(e.target.value as typeof rating)} className="wt-select w-full">
              <option value="STRONG_BUY">STRONG_BUY</option>
              <option value="BUY">BUY</option>
              <option value="HOLD">HOLD</option>
              <option value="UNDERPERFORM">UNDERPERFORM</option>
              <option value="SELL">SELL</option>
            </select>
          </div>
          <div>
            <label htmlFor="th-conv" className="block text-[11px] text-[var(--wt-muted)] mb-1">Conviction</label>
            <select id="th-conv" value={conviction} onChange={(e) => setConviction(e.target.value as typeof conviction)} className="wt-select w-full">
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label htmlFor="th-tp" className="block text-[11px] text-[var(--wt-muted)] mb-1">Target Harga (IDR)</label>
            <input id="th-tp" type="number" value={targetPrice} onChange={(e) => setTargetPrice(e.target.value)} className="wt-input w-full font-mono" required />
          </div>
          <div>
            <label htmlFor="th-hor" className="block text-[11px] text-[var(--wt-muted)] mb-1">Horizon</label>
            <input id="th-hor" value={horizon} onChange={(e) => setHorizon(e.target.value)} className="wt-input w-full" required />
          </div>
          <div>
            <label htmlFor="th-st" className="block text-[11px] text-[var(--wt-muted)] mb-1">Status</label>
            <select id="th-st" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="wt-select w-full">
              <option value="ACTIVE">ACTIVE</option>
              <option value="WATCHING">WATCHING</option>
              <option value="CLOSED">CLOSED</option>
            </select>
          </div>
        </div>
        <div className="lg:col-span-2">
          <label htmlFor="th-entry" className="block text-[11px] text-[var(--wt-muted)] mb-1">Pilar Nilai & Rasional Masuk</label>
          <textarea id="th-entry" rows={3} value={entryRationale} onChange={(e) => setEntryRationale(e.target.value)} className="wt-input w-full py-1.5" required />
        </div>
        <div>
          <label htmlFor="th-exit" className="block text-[11px] text-[var(--wt-muted)] mb-1">Syarat Invalidation / Exit Triggers</label>
          <textarea id="th-exit" rows={2} value={exitRationale} onChange={(e) => setExitRationale(e.target.value)} className="wt-input w-full py-1.5" required />
        </div>
        <div>
          <label htmlFor="th-risk" className="block text-[11px] text-[var(--wt-muted)] mb-1">Faktor Risiko Utama</label>
          <textarea id="th-risk" rows={2} value={riskFactors} onChange={(e) => setRiskFactors(e.target.value)} className="wt-input w-full py-1.5" required />
        </div>
        <div className="lg:col-span-2">
          <label htmlFor="th-cat" className="block text-[11px] text-[var(--wt-muted)] mb-1">Katalis Penggerak Nilai</label>
          <input id="th-cat" value={catalysts} onChange={(e) => setCatalysts(e.target.value)} className="wt-input w-full" />
        </div>
        <div className="lg:col-span-2 flex justify-end">
          <button type="submit" disabled={saving} className="px-4 py-2 rounded bg-[var(--wt-blue-fill)] text-white font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0">
            {saving ? 'Menyimpan...' : 'Simpan & Sinkronkan Tesis'}
          </button>
        </div>
      </form>
    </Panel>
  );
}

// 15. Bull / Bear Adversarial Debate
export function DebateView({
  payload,
  onRunDebate,
  running,
}: {
  payload: ResearchWorkspacePayload;
  onRunDebate: (bullNote?: string, bearNote?: string) => Promise<void>;
  running: boolean;
}) {
  const deb = payload.latestDebate;
  const [bullNote, setBullNote] = useState('');
  const [bearNote, setBearNote] = useState('');

  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeader
          title="15. Sesi Debat Bull vs Bear & Independent Adjudicator"
          meta={[deb ? deb.adjudicatorVerdictJson.verdictLabel : 'Belum Dijalankan', `${payload.debatesHistory.length} riwayat`]}
        />
        <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs border-b border-[var(--wt-border)]">
          <div>
            <label htmlFor="deb-bull" className="block text-[11px] text-[var(--wt-muted)] mb-1">Catatan Argumen Bull Analis (Opsional)</label>
            <input id="deb-bull" value={bullNote} onChange={(e) => setBullNote(e.target.value)} placeholder="Tambahkan argumen bull spesifik..." className="wt-input w-full" />
          </div>
          <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
            <div className="flex-1">
              <label htmlFor="deb-bear" className="block text-[11px] text-[var(--wt-muted)] mb-1">Catatan Argumen Bear / Bantahan (Opsional)</label>
              <input id="deb-bear" value={bearNote} onChange={(e) => setBearNote(e.target.value)} placeholder="Tambahkan argumen bear / risiko margin..." className="wt-input w-full" />
            </div>
            <button
              type="button"
              disabled={running}
              onClick={() => void onRunDebate(bullNote || undefined, bearNote || undefined)}
              className="px-4 py-2 rounded bg-[var(--wt-blue-fill)] text-white font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {running ? 'Menimbang Bukti...' : 'Jalankan Adjudicator'}
            </button>
          </div>
        </div>
        {deb && (
          <div className="p-4 space-y-4 text-xs">
            <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)]/40 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusTextBadge label={deb.adjudicatorVerdictJson.verdictLabel} tone="info" />
                <span className="font-mono text-[11px] text-[var(--wt-muted)]">
                  Conviction: {deb.adjudicatorVerdictJson.consensusConviction} · Evidence Coverage: {deb.adjudicatorVerdictJson.evidenceCoveragePct}%
                </span>
              </div>
              <p className="text-[var(--wt-text)]">{deb.adjudicatorVerdictJson.summary}</p>
              <div className="text-[11px] font-medium text-[var(--wt-blue)]">Rekomendasi Tindakan: {deb.adjudicatorVerdictJson.recommendedAction}</div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="border border-[var(--wt-border)] rounded p-3 space-y-2">
                <div className="font-semibold text-[#166534] dark:text-[#22C55E]">Bull Case — {deb.bullCaseJson.headline}</div>
                <ul className="space-y-2">
                  {deb.bullCaseJson.pillars.map((p, i) => (
                    <li key={i} className="border-t border-[var(--wt-border)] pt-2">
                      <div>{p.point}</div>
                      <div className="text-[10.5px] font-mono text-[var(--wt-muted)] mt-0.5">
                        {p.evidenceCategory} · {p.metricRef} · {p.hasVerifiedEvidence ? 'VERIFIED' : 'UNVERIFIED'}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="border border-[var(--wt-border)] rounded p-3 space-y-2">
                <div className="font-semibold text-[#B91C1C] dark:text-[#F87171]">Bear Case — {deb.bearCaseJson.headline}</div>
                <ul className="space-y-2">
                  {deb.bearCaseJson.pillars.map((p, i) => (
                    <li key={i} className="border-t border-[var(--wt-border)] pt-2">
                      <div>{p.point}</div>
                      <div className="text-[10.5px] font-mono text-[var(--wt-muted)] mt-0.5">
                        {p.evidenceCategory} · {p.metricRef} · {p.hasVerifiedEvidence ? 'VERIFIED' : 'UNVERIFIED'}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {deb.unsupportedClaimsJson.length > 0 && (
              <div className="p-3 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#92400E] dark:text-[#F59E0B]">
                <strong>Klaim Tanpa Dukungan Bukti Terverifikasi:</strong> {deb.unsupportedClaimsJson.join(' | ')}
              </div>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}

// 16. Research Evidence Manager
export function EvidenceManagerView({
  payload,
  onAddEvidence,
  onPatchStatus,
  saving,
}: {
  payload: ResearchWorkspacePayload;
  onAddEvidence: (body: Record<string, unknown>) => Promise<void>;
  onPatchStatus: (id: string, verificationStatus: 'VERIFIED' | 'PENDING' | 'DISPUTED' | 'STALE') => Promise<void>;
  saving: boolean;
}) {
  const [claim, setClaim] = useState('');
  const [source, setSource] = useState('');
  const [publicationDate, setPublicationDate] = useState(payload.companyHeader.lastFinancialUpdate.slice(0, 10));
  const [dataPeriod, setDataPeriod] = useState('FY2024');
  const [referencePage, setReferencePage] = useState('Hal. 12');
  const [evidenceCategory, setEvidenceCategory] = useState<'VERIFIED_FACT' | 'CALCULATED_METRIC' | 'ANALYST_ASSUMPTION' | 'AI_INTERPRETATION'>('VERIFIED_FACT');
  const [confidence, setConfidence] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('HIGH');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claim.trim() || !source.trim()) return;
    await onAddEvidence({
      claim: claim.trim(),
      source: source.trim(),
      publicationDate,
      dataPeriod,
      referencePage,
      evidenceCategory,
      confidence,
      verificationStatus: 'VERIFIED',
    });
    setClaim('');
    setSource('');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Panel className="xl:col-span-8">
          <SectionHeader title="16. Registri Bukti Riset & Pemisahan Epistemik" meta={[`${payload.evidence.length} item tercatat`]} />
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase text-[var(--wt-muted)]">
                  <th className="py-2 px-3 text-left">Klaim</th>
                  <th className="py-2 px-3 text-left">Sumber & Periode</th>
                  <th className="py-2 px-3 text-left">Kategori</th>
                  <th className="py-2 px-3 text-left">Status</th>
                  <th className="py-2 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--wt-border)]">
                {payload.evidence.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 px-3 max-w-xs">{ev.claim}</td>
                    <td className="py-2.5 px-3 text-[11px] text-[var(--wt-muted)]">
                      <div>{ev.source}</div>
                      <div className="font-mono">{ev.dataPeriod} · {ev.publicationDate} ({ev.referencePage})</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[10.5px]">{ev.evidenceCategory}</td>
                    <td className="py-2.5 px-3">
                      <StatusTextBadge
                        label={ev.verificationStatus}
                        tone={ev.verificationStatus === 'VERIFIED' ? 'positive' : ev.verificationStatus === 'DISPUTED' ? 'negative' : 'warning'}
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => void onPatchStatus(ev.id, 'VERIFIED')} className="text-[11px] text-[#166534] dark:text-[#22C55E] hover:underline mr-2">Verify</button>
                      <button type="button" onClick={() => void onPatchStatus(ev.id, 'DISPUTED')} className="text-[11px] text-[#B91C1C] dark:text-[#F87171] hover:underline">Dispute</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel className="xl:col-span-4">
          <SectionHeader title="Catat Bukti Baru" meta={['Traceable Evidence']} />
          <form onSubmit={handleSubmit} className="p-4 space-y-2.5 text-xs">
            <div>
              <label htmlFor="ev-claim" className="block text-[11px] text-[var(--wt-muted)] mb-1">Pernyataan / Klaim</label>
              <textarea id="ev-claim" rows={2} value={claim} onChange={(e) => setClaim(e.target.value)} placeholder="Contoh: NIM stabil di 5.6%..." className="wt-input w-full py-1.5" required />
            </div>
            <div>
              <label htmlFor="ev-src" className="block text-[11px] text-[var(--wt-muted)] mb-1">Sumber Dokumen</label>
              <input id="ev-src" value={source} onChange={(e) => setSource(e.target.value)} placeholder="Public Expose / LK Q4 IDX" className="wt-input w-full" required />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ev-date" className="block text-[11px] text-[var(--wt-muted)] mb-1">Tgl Publikasi</label>
                <input id="ev-date" type="date" value={publicationDate} onChange={(e) => setPublicationDate(e.target.value)} className="wt-input w-full font-mono" required />
              </div>
              <div>
                <label htmlFor="ev-per" className="block text-[11px] text-[var(--wt-muted)] mb-1">Periode Data</label>
                <input id="ev-per" value={dataPeriod} onChange={(e) => setDataPeriod(e.target.value)} className="wt-input w-full font-mono" required />
              </div>
              <div>
                <label htmlFor="ev-page" className="block text-[11px] text-[var(--wt-muted)] mb-1">Halaman / Ref</label>
                <input id="ev-page" value={referencePage} onChange={(e) => setReferencePage(e.target.value)} className="wt-input w-full" />
              </div>
              <div>
                <label htmlFor="ev-conf" className="block text-[11px] text-[var(--wt-muted)] mb-1">Keyakinan</label>
                <select id="ev-conf" value={confidence} onChange={(e) => setConfidence(e.target.value as typeof confidence)} className="wt-select w-full">
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="ev-cat" className="block text-[11px] text-[var(--wt-muted)] mb-1">Kategori Epistemik</label>
              <select id="ev-cat" value={evidenceCategory} onChange={(e) => setEvidenceCategory(e.target.value as typeof evidenceCategory)} className="wt-select w-full">
                <option value="VERIFIED_FACT">VERIFIED_FACT</option>
                <option value="CALCULATED_METRIC">CALCULATED_METRIC</option>
                <option value="ANALYST_ASSUMPTION">ANALYST_ASSUMPTION</option>
                <option value="AI_INTERPRETATION">AI_INTERPRETATION</option>
              </select>
            </div>
            <button type="submit" disabled={saving} className="w-full py-2 rounded bg-[var(--wt-blue-fill)] text-white font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0">
              {saving ? 'Menyimpan...' : 'Tambah Bukti Terverifikasi'}
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}

// 17. Catalyst & Risk Monitor
export function CatalystsRisksView({
  payload,
  onAddItem,
  saving,
}: {
  payload: ResearchWorkspacePayload;
  onAddItem: (body: Record<string, unknown>) => Promise<void>;
  saving: boolean;
}) {
  const [kind, setKind] = useState<'CATALYST' | 'RISK'>('CATALYST');
  const [title, setTitle] = useState('');
  const [windowOrTrigger, setWindowOrTrigger] = useState('Q3 Mendatang');
  const [summaryOrMitigation, setSummaryOrMitigation] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (kind === 'CATALYST') {
      await onAddItem({
        kind: 'CATALYST',
        title: title.trim(),
        expectedWindow: windowOrTrigger,
        expectedImpactSummary: summaryOrMitigation || 'Potensi ekspansi kelipatan valuasi.',
        direction: 'POSITIVE',
        probabilityPct: 70,
      });
    } else {
      await onAddItem({
        kind: 'RISK',
        riskTitle: title.trim(),
        earlyWarningIndicator: windowOrTrigger,
        mitigationPlan: summaryOrMitigation || 'Evaluasi ulang alokasi bobot posisi.',
        probability: 'MEDIUM',
        impact: 'HIGH',
      });
    }
    setTitle('');
    setSummaryOrMitigation('');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 space-y-4">
          <Panel>
            <SectionHeader title="17. Monitor Katalis Investasi" meta={[`${payload.catalysts.length} katalis aktif`]} />
            <div className="divide-y divide-[var(--wt-border)] text-xs">
              {payload.catalysts.map((c) => (
                <div key={c.id} className="p-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium">{c.title}</div>
                    <div className="text-[11px] text-[var(--wt-muted)] mt-0.5">{c.expectedImpactSummary}</div>
                  </div>
                  <div className="text-right font-mono text-[11px] shrink-0">
                    <StatusTextBadge label={`${c.direction} · ${c.probabilityPct}%`} tone={c.direction === 'POSITIVE' ? 'positive' : 'warning'} />
                    <div className="text-[var(--wt-muted)] mt-1">{c.expectedWindow}</div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
          <Panel>
            <SectionHeader title="Matriks Risiko & Early Warning" meta={[`${payload.risks.length} risiko dipantau`]} />
            <div className="divide-y divide-[var(--wt-border)] text-xs">
              {payload.risks.map((r) => (
                <div key={r.id} className="p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium">{r.riskTitle}</div>
                    <StatusTextBadge label={`P:${r.probability} · I:${r.impact}`} tone={r.impact === 'HIGH' ? 'negative' : 'warning'} />
                  </div>
                  <div className="text-[11px] text-[var(--wt-muted)]">Early Warning: {r.earlyWarningIndicator} · Mitigasi: {r.mitigationPlan}</div>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <Panel className="xl:col-span-4">
          <SectionHeader title="Tambah Katalis / Risiko" meta={['Early Warning Tracking']} />
          <form onSubmit={handleSubmit} className="p-4 space-y-2.5 text-xs">
            <div>
              <label htmlFor="cr-kind" className="block text-[11px] text-[var(--wt-muted)] mb-1">Tipe Catatan</label>
              <select id="cr-kind" value={kind} onChange={(e) => setKind(e.target.value as 'CATALYST' | 'RISK')} className="wt-select w-full">
                <option value="CATALYST">CATALYST</option>
                <option value="RISK">RISK</option>
              </select>
            </div>
            <div>
              <label htmlFor="cr-title" className="block text-[11px] text-[var(--wt-muted)] mb-1">{kind === 'CATALYST' ? 'Judul Katalis' : 'Judul Risiko'}</label>
              <input id="cr-title" value={title} onChange={(e) => setTitle(e.target.value)} className="wt-input w-full" required />
            </div>
            <div>
              <label htmlFor="cr-win" className="block text-[11px] text-[var(--wt-muted)] mb-1">{kind === 'CATALYST' ? 'Target Waktu / Window' : 'Early Warning Indicator'}</label>
              <input id="cr-win" value={windowOrTrigger} onChange={(e) => setWindowOrTrigger(e.target.value)} className="wt-input w-full" required />
            </div>
            <div>
              <label htmlFor="cr-sum" className="block text-[11px] text-[var(--wt-muted)] mb-1">{kind === 'CATALYST' ? 'Dampak yang Diharapkan' : 'Rencana Mitigasi'}</label>
              <textarea id="cr-sum" rows={2} value={summaryOrMitigation} onChange={(e) => setSummaryOrMitigation(e.target.value)} className="wt-input w-full py-1.5" required />
            </div>
            <button type="submit" disabled={saving} className="w-full py-2 rounded bg-[var(--wt-blue-fill)] text-white font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0">
              {saving ? 'Menyimpan...' : kind === 'CATALYST' ? 'Simpan Katalis' : 'Simpan Risiko'}
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}

// 18. Research Version Control & Step 12 Decision Hub Handoff
export function VersionsControlView({
  payload,
  onCreateVersion,
  onApproveVersion,
  onHandoffDecisionHub,
  saving,
}: {
  payload: ResearchWorkspacePayload;
  onCreateVersion: (approveImmediately: boolean) => Promise<void>;
  onApproveVersion: (versionId: string) => Promise<void>;
  onHandoffDecisionHub: (body: Record<string, unknown>) => Promise<void>;
  saving: boolean;
}) {
  const [decisionType, setDecisionType] = useState<'BUY' | 'SELL' | 'HOLD' | 'TRIM' | 'REBALANCE' | 'WATCH'>('BUY');
  const [horizon, setHorizon] = useState<'1W' | '1M' | '3M' | '6M' | '12M' | 'CUSTOM'>('6M');
  const [notes, setNotes] = useState('');

  const handleHandoff = (e: React.FormEvent) => {
    e.preventDefault();
    void onHandoffDecisionHub({
      decisionType,
      alternativeChosen: 'PROCEED',
      horizon,
      versionId: payload.versions[0]?.id,
      notes: notes || undefined,
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Panel className="xl:col-span-8">
          <SectionHeader
            title="18. Immutable Research Version History & Snapshot Diff"
            meta={[`Aktif v${payload.workspace.activeVersion}`, `${payload.versions.length} snapshot tersimpan`]}
            actions={
              <div className="flex items-center gap-2">
                <button type="button" disabled={saving} onClick={() => void onCreateVersion(false)} className="px-3 py-1.5 rounded border border-[var(--wt-border)] text-xs font-medium hover:border-[var(--wt-blue)] whitespace-nowrap shrink-0">
                  Rekam Versi Review
                </button>
                <button type="button" disabled={saving} onClick={() => void onCreateVersion(true)} className="px-3 py-1.5 rounded bg-[var(--wt-blue-fill)] text-white text-xs font-medium hover:opacity-90 whitespace-nowrap shrink-0">
                  Snapshot & Approve
                </button>
              </div>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase text-[var(--wt-muted)]">
                  <th className="py-2 px-3 text-left">Versi</th>
                  <th className="py-2 px-3 text-left">Hash Snapshot</th>
                  <th className="py-2 px-3 text-right">Nilai Wajar</th>
                  <th className="py-2 px-3 text-left">Diff Asumsi / Delta</th>
                  <th className="py-2 px-3 text-left">Approval</th>
                  <th className="py-2 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--wt-border)]">
                {payload.versions.map((v) => (
                  <tr key={v.id}>
                    <td className="py-2.5 px-3 font-mono font-semibold">{v.versionTag}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--wt-muted)]">{v.snapshotHash}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {v.valuationFairValue ? formatIDR(Number(v.valuationFairValue)) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-[var(--wt-muted)]">
                      {v.assumptionsDiffJson.length > 0
                        ? `${v.assumptionsDiffJson.length} perubahan asumsi`
                        : v.thesisChangeJson.summary}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusTextBadge label={v.approvalStatus} tone={v.approvalStatus === 'APPROVED' ? 'positive' : 'warning'} />
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {v.approvalStatus !== 'APPROVED' && (
                        <button type="button" onClick={() => void onApproveVersion(v.id)} className="text-[11px] text-[var(--wt-blue)] hover:underline">
                          Approve
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {payload.versions.length === 0 && (
                  <tr><td colSpan={6} className="py-6 text-center text-[var(--wt-muted)]">Belum ada snapshot versi. Klik &ldquo;Rekam Versi Review&rdquo; di kanan atas.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel className="xl:col-span-4">
          <SectionHeader title="Step 12: Kirim ke Decision Hub" meta={['Phase 3 Decision Ledger']} />
          <form onSubmit={handleHandoff} className="p-4 space-y-3 text-xs">
            <p className="text-[var(--wt-muted)]">
              Mengirim ringkasan riset, nilai wajar, dan snapshot bukti ke Decision Hub untuk persetujuan komite investasi.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ho-type" className="block text-[11px] text-[var(--wt-muted)] mb-1">Aksi Keputusan</label>
                <select id="ho-type" value={decisionType} onChange={(e) => setDecisionType(e.target.value as typeof decisionType)} className="wt-select w-full">
                  <option value="BUY">BUY</option>
                  <option value="HOLD">HOLD</option>
                  <option value="TRIM">TRIM</option>
                  <option value="SELL">SELL</option>
                  <option value="WATCH">WATCH</option>
                </select>
              </div>
              <div>
                <label htmlFor="ho-hor" className="block text-[11px] text-[var(--wt-muted)] mb-1">Horizon</label>
                <select id="ho-hor" value={horizon} onChange={(e) => setHorizon(e.target.value as typeof horizon)} className="wt-select w-full">
                  <option value="1M">1M</option>
                  <option value="3M">3M</option>
                  <option value="6M">6M</option>
                  <option value="12M">12M</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="ho-notes" className="block text-[11px] text-[var(--wt-muted)] mb-1">Catatan Komite / Eksekusi</label>
              <input id="ho-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Siap dialokasikan bertahap..." className="wt-input w-full" />
            </div>
            <button type="submit" disabled={saving} className="w-full py-2 rounded bg-[var(--wt-blue-fill)] text-white font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0">
              {saving ? 'Mengirim...' : 'Kirim Temuan ke Decision Hub'}
            </button>
            <div className="pt-1 text-right">
              <Link to="/decision-hub" className="text-[11px] text-[var(--wt-blue)] hover:underline">
                Buka Decision Workspace →
              </Link>
            </div>
          </form>
        </Panel>
      </div>
    </div>
  );
}

// 19. Analyst Report Generator
export function ReportGeneratorView({
  payload,
  onGenerateReport,
  saving,
}: {
  payload: ResearchWorkspacePayload;
  onGenerateReport: () => Promise<{
    report: ResearchWorkspacePayload['reports'][number];
    exports: { markdown: string; csv: string; html: string };
  } | null>;
  saving: boolean;
}) {
  const latestReport = payload.reports[0] ?? null;

  const handleExportPdf = () => {
    exportInstitutionalReportPDF({
      title: `Equity Research Report — ${payload.companyHeader.symbol}`,
      reportType: 'INSTITUTIONAL_RESEARCH',
      generatedAt: new Date().toISOString(),
      symbol: payload.companyHeader.symbol,
      warnings: [...payload.scorecard.missingDataWarnings, ...payload.valuation.provenance.warnings],
      sections: [
        {
          heading: '1. Executive Summary & Thesis',
          source: 'Institutional Research Workbench',
          body: payload.thesis?.entryRationale || payload.businessModel.narrativeSummary,
          metrics: [
            { label: 'Last Price', value: formatIDR(payload.companyHeader.lastPrice) },
            { label: 'Composite Fair Value', value: payload.valuation.weightedCompositeFairValue ? formatIDR(payload.valuation.weightedCompositeFairValue) : '—' },
            { label: 'Rating', value: payload.companyHeader.rating },
            { label: 'Fundamental Score', value: `${payload.scorecard.totalScore}/100` },
          ],
        },
        {
          heading: '2. Multi-Model Valuation Range',
          source: 'valuationAndDebateEngine',
          body: `CAPM WACC ${payload.valuation.capmWacc.effectiveWaccPct}% | Upside ${payload.valuation.weightedUpsidePct !== null ? formatPct(payload.valuation.weightedUpsidePct) : '—'}`,
          metrics: payload.valuation.footballField.slice(0, 6).map((f) => ({
            label: f.modelName,
            value: f.midValue !== null ? formatIDR(f.midValue) : 'Insufficient Data',
          })),
        },
      ],
    });
  };

  const handleExportXlsx = () => {
    exportWorkbookSheets(
      [
        {
          name: 'FootballField',
          rows: payload.valuation.footballField.map((f) => ({
            Model: f.modelName,
            Status: f.status,
            Low: f.lowValue,
            Mid: f.midValue,
            High: f.highValue,
            UpsidePct: f.upsideMidPct,
            WeightPct: f.weightInCompositePct,
          })),
        },
        {
          name: 'Scorecard',
          rows: payload.scorecard.dimensions.map((d) => ({
            Dimension: d.label,
            WeightPct: d.weightPct,
            Score: d.rawScore,
            Status: d.status,
          })),
        },
      ],
      `WealthRio_Research_${payload.companyHeader.symbol}.xlsx`
    );
  };

  const handleExportCsv = () => {
    exportToCSV(
      `WealthRio_Research_${payload.companyHeader.symbol}.csv`,
      ['Model', 'Status', 'Low', 'Mid', 'High', 'WeightPct'],
      payload.valuation.footballField.map((f) => [f.modelName, f.status, f.lowValue, f.midValue, f.highValue, f.weightInCompositePct])
    );
  };

  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeader
          title="19. Generator Laporan Analis Institusional"
          meta={[`${payload.reports.length} versi laporan tersimpan`]}
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" disabled={saving} onClick={() => void onGenerateReport()} className="px-3 py-1.5 rounded bg-[var(--wt-blue-fill)] text-white text-xs font-medium hover:opacity-90 whitespace-nowrap shrink-0">
                {saving ? 'Menyusun...' : 'Generate Snapshot Report'}
              </button>
              <button type="button" onClick={handleExportPdf} className="px-2.5 py-1.5 rounded border border-[var(--wt-border)] text-xs hover:border-[var(--wt-blue)] whitespace-nowrap shrink-0">PDF</button>
              <button type="button" onClick={handleExportXlsx} className="px-2.5 py-1.5 rounded border border-[var(--wt-border)] text-xs hover:border-[var(--wt-blue)] whitespace-nowrap shrink-0">XLSX</button>
              <button type="button" onClick={handleExportCsv} className="px-2.5 py-1.5 rounded border border-[var(--wt-border)] text-xs hover:border-[var(--wt-blue)] whitespace-nowrap shrink-0">CSV</button>
              <button type="button" onClick={() => exportJsonFile(latestReport?.reportPayloadJson ?? payload.valuation, `WealthRio_Research_${payload.companyHeader.symbol}.json`)} className="px-2.5 py-1.5 rounded border border-[var(--wt-border)] text-xs hover:border-[var(--wt-blue)] whitespace-nowrap shrink-0">JSON</button>
              {latestReport && typeof latestReport.reportPayloadJson?.htmlContent === 'string' && (
                <button type="button" onClick={() => exportHtmlFile(String(latestReport.reportPayloadJson.htmlContent), `WealthRio_Research_${payload.companyHeader.symbol}.html`)} className="px-2.5 py-1.5 rounded border border-[var(--wt-border)] text-xs hover:border-[var(--wt-blue)] whitespace-nowrap shrink-0">HTML</button>
              )}
            </div>
          }
        />
        <div className="p-4">
          {latestReport ? (
            <pre className="whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed p-4 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] overflow-x-auto">
              {latestReport.markdownContent}
            </pre>
          ) : (
            <div className="py-8 text-center text-xs text-[var(--wt-muted)]">
              Klik &ldquo;Generate Snapshot Report&rdquo; untuk menyusun laporan riset lengkap yang dapat diekspor ke PDF, XLSX, CSV, JSON, dan HTML.
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}

// 20. Research History & Archive
export function ArchiveView({ payload }: { payload: ResearchWorkspacePayload }) {
  return (
    <div className="space-y-4">
      <MetricStrip
        columns={3}
        items={[
          { label: 'Snapshot Pipeline', value: String(payload.snapshots.length) },
          { label: 'Arsip Laporan Analis', value: String(payload.reports.length) },
          { label: 'Keputusan Terhubung', value: String(payload.linkedDecisions.length) },
        ]}
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel>
          <SectionHeader title="20. Arsip Snapshot Riset" meta={[payload.companyHeader.symbol]} />
          <div className="divide-y divide-[var(--wt-border)] text-xs">
            {payload.snapshots.map((sn) => (
              <div key={sn.id} className="p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-mono font-semibold">{sn.snapshotCode}</div>
                  <div className="text-[11px] text-[var(--wt-muted)]">
                    As of {sn.asOfDate} · Harga {formatIDR(Number(sn.lastPrice))}
                  </div>
                </div>
                <span className="font-mono text-[11px] text-[var(--wt-muted)]">{sn.createdAt.slice(0, 10)}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel>
          <SectionHeader title="Riwayat Keputusan Investasi (Decision Hub)" meta={[`${payload.linkedDecisions.length} record`]} />
          <div className="divide-y divide-[var(--wt-border)] text-xs">
            {payload.linkedDecisions.map((d) => (
              <div key={d.id} className="p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{d.decisionType} · Target {d.targetPrice ? formatIDR(Number(d.targetPrice)) : '—'}</div>
                  <div className="text-[11px] text-[var(--wt-muted)] font-mono">
                    Status: {d.status} · Approval: {d.approvalStatus}
                  </div>
                </div>
                <Link to="/decision-hub" className="text-[11px] text-[var(--wt-blue)] hover:underline whitespace-nowrap shrink-0">
                  Lihat di Hub
                </Link>
              </div>
            ))}
            {payload.linkedDecisions.length === 0 && (
              <div className="p-6 text-center text-[var(--wt-muted)]">Belum ada keputusan investasi yang dikirim dari workspace ini.</div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
