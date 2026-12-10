import React, { useMemo, useState } from 'react';
import {
  EChartBox,
  MetricStrip,
  Panel,
  SectionHeader,
  SegmentedControl,
  StatusTextBadge,
} from '../../components/ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import type {
  CoverageUniverseRow,
  ResearchOverviewResponse,
  ResearchSubmoduleKey,
  ResearchWorkspacePayload,
} from './types.ts';

// 01. Research Overview
export function ResearchOverviewView({
  overview,
  onSelectSymbol,
  onRunWorkflow,
  runningSymbol,
}: {
  overview: ResearchOverviewResponse | null;
  onSelectSymbol: (symbol: string, sub?: ResearchSubmoduleKey) => void;
  onRunWorkflow: (symbol: string) => void;
  runningSymbol: string | null;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'APPROVED' | 'NOT_STARTED'>('ALL');

  const rows = useMemo(() => {
    const base = overview?.coverageUniverse ?? [];
    const q = search.trim().toLowerCase();
    return base.filter((row: CoverageUniverseRow) => {
      const matchesQ =
        !q ||
        row.symbol.toLowerCase().includes(q) ||
        row.companyName.toLowerCase().includes(q) ||
        row.sectorName.toLowerCase().includes(q);
      if (!matchesQ) return false;
      if (statusFilter === 'APPROVED') return row.researchStatus === 'APPROVED';
      if (statusFilter === 'NOT_STARTED') return row.researchStatus === 'NOT_STARTED';
      if (statusFilter === 'ACTIVE') return row.researchStatus !== 'NOT_STARTED';
      return true;
    });
  }, [overview, search, statusFilter]);

  const summary = overview?.summary;

  return (
    <div className="space-y-4">
      <MetricStrip
        columns={6}
        items={[
          { label: 'Universe Emiten', value: String(summary?.totalUniverse ?? 0), subValue: `Per ${overview?.asOfDate ?? '—'}` },
          { label: 'Workspace Aktif', value: String(summary?.activeWorkspaces ?? 0), tone: 'positive' },
          { label: 'Riset Disetujui', value: String(summary?.approvedCount ?? 0), tone: 'positive' },
          { label: 'Dalam Review', value: String(summary?.inReviewCount ?? 0), tone: 'warning' },
          { label: 'Bukti Terverifikasi', value: String(summary?.totalVerifiedEvidence ?? 0), tone: 'neutral' },
          { label: 'Katalis Mendatang', value: String(summary?.upcomingCatalystsCount ?? 0), tone: 'neutral' },
        ]}
      />

      <Panel>
        <SectionHeader
          title="01. Universe Cakupan Riset Institusional (BEI)"
          meta={[`${rows.length} emiten ditampilkan`, 'Klik Open Workspace untuk melihat 20 submodul terintegrasi']}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="Cari kode saham, nama perusahaan, atau sektor"
                placeholder="Cari kode / sektor..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="wt-input !h-8 w-48 text-xs"
              />
              <SegmentedControl
                value={statusFilter}
                ariaLabel="Filter status riset emiten"
                onChange={(v) => setStatusFilter(v as typeof statusFilter)}
                options={[
                  { value: 'ALL', label: 'Semua' },
                  { value: 'ACTIVE', label: 'Aktif' },
                  { value: 'APPROVED', label: 'Approved' },
                  { value: 'NOT_STARTED', label: 'Belum Riset' },
                ]}
              />
            </div>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase tracking-wider text-[var(--wt-muted)]">
                <th className="py-2 px-3 text-left">Ticker</th>
                <th className="py-2 px-3 text-left">Emiten & Sektor</th>
                <th className="py-2 px-3 text-right">Harga Terakhir</th>
                <th className="py-2 px-3 text-right">Target Model</th>
                <th className="py-2 px-3 text-right">Upside</th>
                <th className="py-2 px-3 text-left">Rating & Status</th>
                <th className="py-2 px-3 text-right">Bukti / Risiko</th>
                <th className="py-2 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--wt-border)]">
              {rows.map((row) => (
                <tr key={row.symbol} className="hover:bg-[var(--wt-elevated)]/60">
                  <td className="py-2.5 px-3 font-mono font-semibold text-[var(--wt-text)] whitespace-nowrap">
                    {row.symbol}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-[var(--wt-text)]">{row.companyName}</div>
                    <div className="text-[11px] text-[var(--wt-muted)]">
                      {row.sectorName} <span aria-hidden="true">·</span> {row.board}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    <div>{formatIDR(row.lastPrice)}</div>
                    <div className={`text-[10.5px] ${row.changePct >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>
                      {formatPct(row.changePct)}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {row.targetPrice !== null ? formatIDR(row.targetPrice) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {row.impliedUpsidePct !== null ? (
                      <span className={row.impliedUpsidePct >= 0 ? 'text-[#166534] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#F87171]'}>
                        {formatPct(row.impliedUpsidePct)}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <StatusTextBadge
                        label={row.rating}
                        tone={row.rating.includes('BUY') ? 'positive' : row.rating === 'SELL' ? 'negative' : 'neutral'}
                      />
                      <span className="font-mono text-[10.5px] text-[var(--wt-muted)]">
                        {row.researchStatus} · v{row.activeVersion}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--wt-muted)] whitespace-nowrap">
                    {row.evidenceCount} bukti · {row.activeRisks} risiko
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectSymbol(row.symbol, 'workspace')}
                        className="px-2.5 py-1 rounded border border-[var(--wt-border)] text-[11px] font-medium text-[var(--wt-text)] hover:border-[var(--wt-blue)] hover:text-[var(--wt-blue)] whitespace-nowrap shrink-0"
                      >
                        Buka Workspace
                      </button>
                      <button
                        type="button"
                        disabled={runningSymbol === row.symbol}
                        onClick={() => onRunWorkflow(row.symbol)}
                        className="px-2.5 py-1 rounded bg-[var(--wt-blue-fill)] text-white text-[11px] font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {runningSymbol === row.symbol ? 'Menjalankan...' : 'Run Pipeline'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-[var(--wt-muted)]">
                    Tidak ada emiten yang cocok dengan filter pencarian Anda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// 03. Company Profile & Corporate Intelligence
export function ProfileView({ payload }: { payload: ResearchWorkspacePayload }) {
  const h = payload.companyHeader;
  return (
    <div className="space-y-4">
      <MetricStrip
        columns={5}
        items={[
          { label: 'Exchange & Ticker', value: `${h.exchangeCode}: ${h.symbol}` },
          { label: 'Papan Pencatatan', value: h.board },
          { label: 'Status Syariah', value: h.isSyariah ? 'ISSI / Syariah' : 'Non-Syariah', tone: h.isSyariah ? 'positive' : 'neutral' },
          { label: 'Market Cap', value: h.marketCapIdr ? formatCompactIDR(h.marketCapIdr) : '—' },
          { label: 'Auditor Eksternal', value: h.auditor ?? 'Belum Tercatat', tone: h.auditor ? 'neutral' : 'warning' },
        ]}
      />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel className="lg:col-span-2">
          <SectionHeader title="03. Identitas Korporasi & Narasi Perusahaan" meta={[h.sectorName, `Listing: ${h.listingDate ?? '—'}`]} />
          <div className="p-4 space-y-3 text-xs leading-relaxed text-[var(--wt-text)]">
            <p>{h.overview || 'Deskripsi profil perusahaan belum dilengkapi pada repositori master. Gunakan Business Model Intelligence untuk melengkapi analisis operasional.'}</p>
            <div className="pt-3 border-t border-[var(--wt-border)] grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
              <div>
                <div className="text-[10px] uppercase text-[var(--wt-muted)]">Saham Beredar</div>
                <div className="mt-0.5 font-semibold">{h.sharesOutstanding ? h.sharesOutstanding.toLocaleString('id-ID') : '—'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[var(--wt-muted)]">Keanggotaan Indeks</div>
                <div className="mt-0.5 font-semibold">{h.indicesMembership.length > 0 ? h.indicesMembership.join(', ') : 'IHSG'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[var(--wt-muted)]">Kualitas Data</div>
                <div className="mt-0.5 font-semibold">{h.dataQualityStatus}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[var(--wt-muted)]">Kesegaran Feed</div>
                <div className="mt-0.5 font-semibold">{h.dataFreshnessStatus}</div>
              </div>
            </div>
          </div>
        </Panel>
        <Panel>
          <SectionHeader title="Provenance Dataset Governed" meta={[payload.governedMetadata.ohlcv.datasetCode]} />
          <div className="p-4 space-y-2.5 text-xs">
            <div className="flex justify-between py-1 border-b border-[var(--wt-border)]">
              <span className="text-[var(--wt-muted)]">OHLCV Feed</span>
              <span className="font-mono font-semibold">{payload.governedMetadata.ohlcv.sourceId}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--wt-border)]">
              <span className="text-[var(--wt-muted)]">Bar Historis</span>
              <span className="font-mono tabular-nums">{payload.governedMetadata.ohlcv.recordCount}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--wt-border)]">
              <span className="text-[var(--wt-muted)]">Sumber LK PiT</span>
              <span className="font-mono font-semibold">{payload.governedMetadata.financials?.sourceId ?? 'POSTGRES_GOVERNED'}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--wt-border)]">
              <span className="text-[var(--wt-muted)]">Future Filings Terfilter</span>
              <span className="font-mono tabular-nums">{payload.governedMetadata.excludedFutureCount}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[var(--wt-muted)]">Revisi Audit Tercatat</span>
              <span className="font-mono tabular-nums">{payload.governedMetadata.revisionsCount}</span>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

// 04. Business Model Intelligence
export function BusinessModelView({
  payload,
  onSave,
  saving,
}: {
  payload: ResearchWorkspacePayload;
  onSave: (form: Record<string, unknown>) => Promise<void>;
  saving: boolean;
}) {
  const bm = payload.businessModel;
  const [revenueModel, setRevenueModel] = useState(bm.revenueModel);
  const [costStructure, setCostStructure] = useState(bm.costStructure);
  const [productsText, setProductsText] = useState(bm.productsServices.join(', '));
  const [customersText, setCustomersText] = useState(bm.customerSegments.join(', '));
  const [channelsText, setChannelsText] = useState(bm.distributionChannels.join(', '));
  const [supplierDependencies, setSupplierDependencies] = useState(bm.supplierDependencies);
  const [competitivePositioning, setCompetitivePositioning] = useState(bm.competitivePositioning);
  const [businessCycle, setBusinessCycle] = useState(bm.businessCycle);
  const [revenueConcentrationNote, setRevenueConcentrationNote] = useState(bm.revenueConcentrationNote);
  const [narrativeSummary, setNarrativeSummary] = useState(bm.narrativeSummary);
  const [evidenceCategory, setEvidenceCategory] = useState(bm.evidenceCategory);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void onSave({
      productsServices: productsText.split(',').map((s) => s.trim()).filter(Boolean),
      revenueModel,
      costStructure,
      customerSegments: customersText.split(',').map((s) => s.trim()).filter(Boolean),
      distributionChannels: channelsText.split(',').map((s) => s.trim()).filter(Boolean),
      supplierDependencies,
      competitivePositioning,
      businessCycle,
      revenueConcentrationNote,
      narrativeSummary,
      evidenceCategory,
    });
  };

  return (
    <div className="space-y-4">
      {bm.dataWarnings.length > 0 && (
        <Panel emphasis="warning">
          <div className="p-3 text-xs text-[#92400E] dark:text-[#F59E0B]">
            <strong>Peringatan Data Model Bisnis:</strong> {bm.dataWarnings.join(' · ')}
          </div>
        </Panel>
      )}
      <Panel>
        <SectionHeader
          title="04. Business Model Intelligence & Competitive Economics"
          meta={[bm.businessCycle, `Kategori Epistemik: ${bm.evidenceCategory}`]}
        />
        <form onSubmit={handleSubmit} className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div>
            <label htmlFor="bm-products" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">Produk & Layanan Utama (pisahkan koma)</label>
            <input id="bm-products" value={productsText} onChange={(e) => setProductsText(e.target.value)} className="wt-input w-full" required />
          </div>
          <div>
            <label htmlFor="bm-customers" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">Segmen Pelanggan (pisahkan koma)</label>
            <input id="bm-customers" value={customersText} onChange={(e) => setCustomersText(e.target.value)} className="wt-input w-full" />
          </div>
          <div>
            <label htmlFor="bm-rev" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">Model Pendapatan & Monetisasi</label>
            <textarea id="bm-rev" rows={2} value={revenueModel} onChange={(e) => setRevenueModel(e.target.value)} className="wt-input w-full py-1.5" required />
          </div>
          <div>
            <label htmlFor="bm-cost" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">Struktur Biaya & Operating Leverage</label>
            <textarea id="bm-cost" rows={2} value={costStructure} onChange={(e) => setCostStructure(e.target.value)} className="wt-input w-full py-1.5" required />
          </div>
          <div>
            <label htmlFor="bm-channels" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">Kanal Distribusi (pisahkan koma)</label>
            <input id="bm-channels" value={channelsText} onChange={(e) => setChannelsText(e.target.value)} className="wt-input w-full" />
          </div>
          <div>
            <label htmlFor="bm-suppliers" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">Ketergantungan Pemasok / Pendanaan</label>
            <input id="bm-suppliers" value={supplierDependencies} onChange={(e) => setSupplierDependencies(e.target.value)} className="wt-input w-full" required />
          </div>
          <div>
            <label htmlFor="bm-pos" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">Posisi Kompetitif</label>
            <input id="bm-pos" value={competitivePositioning} onChange={(e) => setCompetitivePositioning(e.target.value)} className="wt-input w-full" required />
          </div>
          <div>
            <label htmlFor="bm-conc" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">Konsentrasi Pendapatan</label>
            <input id="bm-conc" value={revenueConcentrationNote} onChange={(e) => setRevenueConcentrationNote(e.target.value)} className="wt-input w-full" required />
          </div>
          <div>
            <label htmlFor="bm-cycle" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">Siklus Bisnis</label>
            <select id="bm-cycle" value={businessCycle} onChange={(e) => setBusinessCycle(e.target.value as typeof businessCycle)} className="wt-select w-full">
              <option value="DEFENSIVE_STABLE">DEFENSIVE_STABLE</option>
              <option value="SECULAR_GROWTH">SECULAR_GROWTH</option>
              <option value="CYCLICAL_RATE_SENSITIVE">CYCLICAL_RATE_SENSITIVE</option>
              <option value="COMMODITY_CYCLICAL">COMMODITY_CYCLICAL</option>
            </select>
          </div>
          <div>
            <label htmlFor="bm-cat" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">Kategori Epistemik</label>
            <select id="bm-cat" value={evidenceCategory} onChange={(e) => setEvidenceCategory(e.target.value as typeof evidenceCategory)} className="wt-select w-full">
              <option value="VERIFIED_FACT">VERIFIED_FACT</option>
              <option value="CALCULATED_METRIC">CALCULATED_METRIC</option>
              <option value="ANALYST_ASSUMPTION">ANALYST_ASSUMPTION</option>
              <option value="AI_INTERPRETATION">AI_INTERPRETATION</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="bm-narrative" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">Narasi Model Bisnis Lengkap</label>
            <textarea id="bm-narrative" rows={3} value={narrativeSummary} onChange={(e) => setNarrativeSummary(e.target.value)} className="wt-input w-full py-1.5" required />
          </div>
          <div className="lg:col-span-2 flex justify-end">
            <button type="submit" disabled={saving} className="px-4 py-2 rounded bg-[var(--wt-blue-fill)] text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0">
              {saving ? 'Menyimpan...' : 'Simpan Analisis Model Bisnis'}
            </button>
          </div>
        </form>
      </Panel>
    </div>
  );
}

// 05. Segment & Geographic Revenue Analysis
export function SegmentsView({
  payload,
  onAddSegment,
  saving,
}: {
  payload: ResearchWorkspacePayload;
  onAddSegment: (body: Record<string, unknown>) => Promise<void>;
  saving: boolean;
}) {
  const sum = payload.segmentSummary;
  const [segmentType, setSegmentType] = useState<'BUSINESS' | 'GEOGRAPHIC'>('BUSINESS');
  const [segmentName, setSegmentName] = useState('');
  const [fiscalYear, setFiscalYear] = useState(sum.latestFiscalYear ?? 2024);
  const [revenueSharePct, setRevenueSharePct] = useState('25');
  const [yoyGrowthPct, setYoyGrowthPct] = useState('10');
  const [operatingMarginPct, setOperatingMarginPct] = useState('20');
  const [sourceRef, setSourceRef] = useState('IDX_ANNUAL_REPORT');
  const [dataStatus, setDataStatus] = useState<'REPORTED' | 'ANALYST_ESTIMATE' | 'MISSING'>('REPORTED');

  const chartOption = useMemo(() => {
    const segs = payload.segments;
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 48, right: 18, top: 24, bottom: 40 },
      xAxis: { type: 'category', data: segs.map((s) => `${s.segmentName} (${s.segmentType.slice(0, 3)})`), axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value', name: 'Share %', max: 100 },
      series: [
        {
          name: 'Revenue Share (%)',
          type: 'bar',
          data: segs.map((s) => s.revenueSharePct),
          itemStyle: { color: '#2563EB', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [payload.segments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!segmentName.trim()) return;
    await onAddSegment({
      segmentType,
      segmentName: segmentName.trim(),
      fiscalYear: Number(fiscalYear),
      revenueSharePct: Number(revenueSharePct),
      yoyGrowthPct: yoyGrowthPct ? Number(yoyGrowthPct) : null,
      operatingMarginPct: operatingMarginPct ? Number(operatingMarginPct) : null,
      sourceRef,
      dataStatus,
    });
    setSegmentName('');
  };

  return (
    <div className="space-y-4">
      <MetricStrip
        columns={5}
        items={[
          { label: 'Total Segmen', value: String(sum.totalSegments) },
          { label: 'Akumulasi Porsi', value: `${sum.shareSumPct}%`, tone: sum.shareSumPct > 105 ? 'warning' : 'neutral' },
          { label: 'HHI Konsentrasi', value: sum.herfindahlConcentrationIndex !== null ? String(sum.herfindahlConcentrationIndex) : '—' },
          { label: 'Pertumbuhan Tercepat', value: sum.fastestGrowingSegment ?? '—', tone: 'positive' },
          { label: 'Margin Tertinggi', value: sum.highestMarginSegment ?? '—' },
        ]}
      />
      {sum.warnings.length > 0 && (
        <Panel emphasis="warning">
          <div className="p-3 text-xs text-[#92400E] dark:text-[#F59E0B]">{sum.warnings.join(' · ')}</div>
        </Panel>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel className="lg:col-span-2">
          <SectionHeader title="05. Kontribusi Segmen Bisnis & Geografis" meta={[`Tahun Buku ${sum.latestFiscalYear ?? '—'}`]} />
          <div className="p-3">
            <EChartBox
              option={chartOption}
              height={240}
              empty={payload.segments.length === 0}
              emptyMessage="Belum ada data segmen pendapatan yang tercatat."
            />
          </div>
          <div className="overflow-x-auto border-t border-[var(--wt-border)]">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase text-[var(--wt-muted)]">
                  <th className="py-2 px-3 text-left">Tipe</th>
                  <th className="py-2 px-3 text-left">Nama Segmen</th>
                  <th className="py-2 px-3 text-right">Share</th>
                  <th className="py-2 px-3 text-right">YoY</th>
                  <th className="py-2 px-3 text-right">Op. Margin</th>
                  <th className="py-2 px-3 text-left">Status & Sumber</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--wt-border)]">
                {payload.segments.map((s, idx) => (
                  <tr key={`${s.segmentName}-${idx}`}>
                    <td className="py-2 px-3 font-mono">{s.segmentType}</td>
                    <td className="py-2 px-3 font-medium">{s.segmentName}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{s.revenueSharePct.toFixed(1)}%</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{s.yoyGrowthPct !== null ? `${s.yoyGrowthPct.toFixed(1)}%` : '—'}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{s.operatingMarginPct !== null ? `${s.operatingMarginPct.toFixed(1)}%` : '—'}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-[var(--wt-muted)]">{s.dataStatus} · {s.sourceRef}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel>
          <SectionHeader title="Tambah Segmen Baru" meta={['Reported / Estimate']} />
          <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
            <div>
              <label htmlFor="seg-type" className="block text-[11px] text-[var(--wt-muted)] mb-1">Tipe Segmen</label>
              <select id="seg-type" value={segmentType} onChange={(e) => setSegmentType(e.target.value as 'BUSINESS' | 'GEOGRAPHIC')} className="wt-select w-full">
                <option value="BUSINESS">BUSINESS</option>
                <option value="GEOGRAPHIC">GEOGRAPHIC</option>
              </select>
            </div>
            <div>
              <label htmlFor="seg-name" className="block text-[11px] text-[var(--wt-muted)] mb-1">Nama Segmen</label>
              <input id="seg-name" value={segmentName} onChange={(e) => setSegmentName(e.target.value)} placeholder="Contoh: Corporate Banking / Jawa" className="wt-input w-full" required />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="seg-year" className="block text-[11px] text-[var(--wt-muted)] mb-1">Tahun Buku</label>
                <input id="seg-year" type="number" value={fiscalYear} onChange={(e) => setFiscalYear(Number(e.target.value))} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="seg-share" className="block text-[11px] text-[var(--wt-muted)] mb-1">Porsi (%)</label>
                <input id="seg-share" type="number" step="0.1" value={revenueSharePct} onChange={(e) => setRevenueSharePct(e.target.value)} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="seg-yoy" className="block text-[11px] text-[var(--wt-muted)] mb-1">YoY Growth (%)</label>
                <input id="seg-yoy" type="number" step="0.1" value={yoyGrowthPct} onChange={(e) => setYoyGrowthPct(e.target.value)} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="seg-margin" className="block text-[11px] text-[var(--wt-muted)] mb-1">Op. Margin (%)</label>
                <input id="seg-margin" type="number" step="0.1" value={operatingMarginPct} onChange={(e) => setOperatingMarginPct(e.target.value)} className="wt-input w-full font-mono" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="seg-status" className="block text-[11px] text-[var(--wt-muted)] mb-1">Status Data</label>
                <select id="seg-status" value={dataStatus} onChange={(e) => setDataStatus(e.target.value as typeof dataStatus)} className="wt-select w-full">
                  <option value="REPORTED">REPORTED</option>
                  <option value="ANALYST_ESTIMATE">ANALYST_ESTIMATE</option>
                  <option value="MISSING">MISSING</option>
                </select>
              </div>
              <div>
                <label htmlFor="seg-src" className="block text-[11px] text-[var(--wt-muted)] mb-1">Sumber</label>
                <input id="seg-src" value={sourceRef} onChange={(e) => setSourceRef(e.target.value)} className="wt-input w-full" />
              </div>
            </div>
            <button type="submit" disabled={saving} className="w-full py-2 rounded bg-[var(--wt-blue-fill)] text-white font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0">
              {saving ? 'Menyimpan...' : 'Tambah Segmen'}
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}

// 06. Industry & Competitor Intelligence
export function IndustryPeersView({
  payload,
  onSelectSymbol,
}: {
  payload: ResearchWorkspacePayload;
  onSelectSymbol: (sym: string) => void;
}) {
  const m = payload.moatAndFiveForces;
  return (
    <div className="space-y-4">
      <MetricStrip
        columns={3}
        items={[
          { label: 'Skor Moat Keseluruhan', value: `${m.totalMoatScore}/100`, subValue: m.moatRating, tone: m.totalMoatScore >= 70 ? 'positive' : 'neutral' },
          { label: 'Sektor Industri', value: payload.companyHeader.sectorName },
          { label: 'Jumlah Peer Sektor', value: `${payload.peers.length} Emiten`, subValue: 'Benchmark Langsung BEI' },
        ]}
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel>
          <SectionHeader title="06. Evaluasi Economic Moat (5 Dimensi)" meta={[m.moatRating]} />
          <div className="divide-y divide-[var(--wt-border)] text-xs">
            {m.moatDimensions.map((d) => (
              <div key={d.id} className="p-3 flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-[var(--wt-text)]">{d.dimension}</div>
                  <div className="text-[11px] text-[var(--wt-muted)] mt-0.5">{d.evidence}</div>
                </div>
                <div className="font-mono tabular-nums font-semibold text-sm shrink-0">{d.score}/{d.maxScore}</div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel>
          <SectionHeader title="Porter Five Forces Sektor" meta={[payload.companyHeader.sectorName]} />
          <div className="divide-y divide-[var(--wt-border)] text-xs">
            {m.porterFiveForces.map((f) => (
              <div key={f.force} className="p-3 flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-[var(--wt-text)]">{f.force}</div>
                  <div className="text-[11px] text-[var(--wt-muted)] mt-0.5">{f.rationale}</div>
                </div>
                <StatusTextBadge
                  label={f.intensity}
                  tone={f.intensity.startsWith('RENDAH') ? 'positive' : f.intensity.startsWith('TINGGI') ? 'negative' : 'warning'}
                />
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <Panel>
        <SectionHeader title="Perbandingan Peer Kompetitor BEI" meta={['Klik ticker peer untuk berpindah workspace']} />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase text-[var(--wt-muted)]">
                <th className="py-2 px-3 text-left">Ticker</th>
                <th className="py-2 px-3 text-left">Perusahaan</th>
                <th className="py-2 px-3 text-right">Harga</th>
                <th className="py-2 px-3 text-right">Market Cap</th>
                <th className="py-2 px-3 text-right">PER</th>
                <th className="py-2 px-3 text-right">PBV</th>
                <th className="py-2 px-3 text-right">ROE</th>
                <th className="py-2 px-3 text-right">DER</th>
                <th className="py-2 px-3 text-right">Net Margin</th>
                <th className="py-2 px-3 text-right">Div Yield</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--wt-border)]">
              {payload.peers.map((p) => (
                <tr key={p.symbol} className="hover:bg-[var(--wt-elevated)]/60">
                  <td className="py-2 px-3 font-mono">
                    <button type="button" onClick={() => onSelectSymbol(p.symbol)} className="text-[var(--wt-blue)] hover:underline font-semibold">
                      {p.symbol}
                    </button>
                  </td>
                  <td className="py-2 px-3">{p.name}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{formatIDR(p.close)}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{p.marketCap ? formatCompactIDR(p.marketCap) : '—'}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{p.per !== null ? `${p.per.toFixed(1)}x` : '—'}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{p.pbv !== null ? `${p.pbv.toFixed(2)}x` : '—'}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{p.roePct !== null ? `${p.roePct.toFixed(1)}%` : '—'}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{p.der !== null ? `${p.der.toFixed(2)}x` : '—'}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{p.netMarginPct !== null ? `${p.netMarginPct.toFixed(1)}%` : '—'}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{p.dividendYieldPct !== null ? `${p.dividendYieldPct.toFixed(2)}%` : '—'}</td>
                </tr>
              ))}
              {payload.peers.length === 0 && (
                <tr><td colSpan={10} className="py-6 text-center text-[var(--wt-muted)]">Belum ada peer pada sektor yang sama di database.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// 07. Management & Corporate Governance
export function GovernanceView({ payload }: { payload: ResearchWorkspacePayload }) {
  const g = payload.governance;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel>
          <SectionHeader title="07. Struktur Pemegang Saham & Pengendali" meta={[`Papan ${g.board}`, g.isSyariah ? 'Syariah Compliant' : 'Reguler']} />
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--wt-border)] text-[10.5px] uppercase text-[var(--wt-muted)]">
                  <th className="py-2 px-3 text-left">Pemegang Saham</th>
                  <th className="py-2 px-3 text-left">Tipe</th>
                  <th className="py-2 px-3 text-right">Kepemilikan</th>
                  <th className="py-2 px-3 text-right">Per Tanggal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--wt-border)]">
                {g.shareholders.map((s, idx) => (
                  <tr key={`${s.holderName}-${idx}`}>
                    <td className="py-2 px-3 font-medium">{s.holderName}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-[var(--wt-muted)]">{s.holderType}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">{s.ownershipPct.toFixed(2)}%</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-[var(--wt-muted)]">{s.asOfDate}</td>
                  </tr>
                ))}
                {g.shareholders.length === 0 && (
                  <tr><td colSpan={4} className="py-6 text-center text-[var(--wt-muted)]">Data komposisi pemegang saham belum tersedia.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel>
          <SectionHeader title="Manajemen Eksekutif & Auditor" meta={[`Auditor: ${g.auditor ?? 'Tidak Tercatat'}`]} />
          <div className="divide-y divide-[var(--wt-border)] text-xs">
            {g.management.map((mgr, idx) => (
              <div key={`${mgr.name}-${idx}`} className="p-3 flex items-center justify-between">
                <div>
                  <div className="font-medium text-[var(--wt-text)]">{mgr.name}</div>
                  <div className="text-[11px] text-[var(--wt-muted)]">{mgr.role}</div>
                </div>
                <span className="font-mono text-[11px] text-[var(--wt-muted)]">
                  {mgr.tenureYears ? `${mgr.tenureYears} thn` : 'Aktif'}
                </span>
              </div>
            ))}
            {g.management.length === 0 && (
              <div className="p-6 text-center text-xs text-[var(--wt-muted)]">
                Daftar direksi & komisaris rinci belum terisi untuk emiten ini; catatan tata kelola mengacu pada pengungkapan BEI dan auditor {g.auditor ?? 'eksternal'}.
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
