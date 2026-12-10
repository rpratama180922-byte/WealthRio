import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Trash2,
  Plus,
  RefreshCw,
  FileSpreadsheet,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  Play,
  Database,
  Terminal as TerminalIcon,
} from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { useDesktopUpdater } from '../hooks/useDesktopUpdater.tsx';
import { fetchJson } from '../lib/apiClient.ts';
import {
  getBrowserPythonState,
  initBrowserPython,
  runBrowserPythonSnippet,
  subscribeBrowserPythonState,
  type BrowserPythonSnippetResult,
  type BrowserPythonState,
} from '../lib/browserPythonRuntime.ts';
import {
  Panel,
  SectionHeader,
  PageHeader,
  MetricStrip,
  EmptyState,
  TableSkeleton,
} from '../components/ui/TerminalPrimitives.tsx';
import { NominalInput } from '../components/ui/NominalInput.tsx';
import { formatIDR, formatPct, calculateRiskMetrics, type CostBasisMethod } from '../lib/finance.ts';
import {
  exportToCSV,
  exportPortfolioExcel,
  exportPortfolioPDF,
  exportWorkbookSheets,
  exportJsonFile,
  exportHtmlFile,
  exportInstitutionalReportPDF,
} from '../lib/exporters.ts';
import { buildInstitutionalReportHtml, type InstitutionalReportType } from '../lib/phase3/modelGovernanceAndLearning.ts';
import { analyzePortfolioCashFlowAndLiquidity, REGULATORY_DISCLOSURES } from '../lib/wealthIntelligence.ts';
import {
  analyzeThesisDrift,
  auditStockUniverseDataQuality,
  type ThesisSnapshotRecord,
} from '../lib/quantExpansion.ts';
import { MethodologyTransparencyPanel } from '../components/intelligence/PortfolioIntelligencePanels.tsx';
import { InstitutionalReportPrintPanel } from '../components/reports/InstitutionalReportPrintPanel.tsx';
import { ModelRiskAndEventBusPanel } from '../components/datacenter/ModelRiskAndEventBusPanel.tsx';
import { SecurityAiNetworkPanels } from '../components/settings/SecurityAiNetworkPanels.tsx';
import { GoogleDriveBackupPanel } from '../components/settings/GoogleDriveBackupPanel.tsx';
import { collectClientAppState } from '../lib/googleDriveBackup.ts';

// 1. /watchlists — Watchlists & Price/RSI Alerts
export function WatchlistsPage() {
  const { watchlists, alerts, stocks, addWatchlistItem, removeWatchlistItem, createAlert, deleteAlert } = useTerminal();
  const [sym, setSym] = useState('BBCA');
  const [targetBuy, setTargetBuy] = useState('');
  const [note, setNote] = useState('');

  const [alertSym, setAlertSym] = useState('BBRI');
  const [condType, setCondType] = useState('PRICE_BELOW');
  const [threshold, setThreshold] = useState('4200');

  const stockMap = useMemo(() => new Map(stocks.map((s) => [s.symbol, s])), [stocks]);
  const activeWl = watchlists[0];

  const handleAddWl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWl) return;
    await addWatchlistItem(activeWl.id, sym, targetBuy ? Number(targetBuy) : undefined, note || undefined);
    setTargetBuy('');
    setNote('');
  };

  const handleAddAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(threshold);
    if (!val || val <= 0) return;
    await createAlert(alertSym, condType, val);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Watchlist & Price Alert Saham Incaran"
        subtitle="Kumpulkan saham target Anda, catat area buy on weakness, dan pasang alarm biar tidak ketinggalan momen."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel className="lg:col-span-2">
          <SectionHeader title={activeWl?.name ?? 'Daftar Pantauan'} meta={[`${activeWl?.items.length ?? 0} Emiten`]} />
          <form onSubmit={handleAddWl} className="px-4 py-3 border-b border-[#E2E7F0] dark:border-[#232A3B] flex flex-wrap gap-2 text-xs">
            <select
              value={sym}
              onChange={(e) => setSym(e.target.value)}
              aria-label="Pilih saham untuk watchlist"
              className="wt-select"
            >
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>{s.symbol}</option>
              ))}
            </select>
            <NominalInput
              value={targetBuy}
              onValueChange={(_, raw) => setTargetBuy(raw)}
              placeholder="Target Beli (IDR)"
              aria-label="Target harga beli"
              className="wt-input w-full sm:w-36 font-mono"
            />
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Catatan singkat..."
              aria-label="Catatan watchlist"
              className="wt-input w-full sm:w-auto sm:flex-1 sm:min-w-[140px]"
            />
            <button type="submit" className="wt-btn-primary">
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="wt-table-head">
                  <th className="text-left px-3 sm:px-4 py-2 font-medium wt-sticky-col">Emiten</th>
                  <th className="text-right px-3 py-2 font-medium whitespace-nowrap">Harga Pasar</th>
                  <th className="text-right px-3 py-2 font-medium whitespace-nowrap">1D %</th>
                  <th className="text-right px-3 py-2 font-medium whitespace-nowrap">Target Beli</th>
                  <th className="text-left px-3 py-2 font-medium whitespace-nowrap">Catatan</th>
                  <th className="text-right px-4 py-2 font-medium whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {(activeWl?.items ?? []).map((item) => {
                  const st = stockMap.get(item.symbol);
                  const nearBuy = item.targetBuyPrice && st && st.close <= item.targetBuyPrice;
                  return (
                    <tr key={item.id} className="wt-table-row">
                      <td className="px-3 sm:px-4 py-2.5 wt-sticky-col">
                        <Link
                          to={`/stocks/${item.symbol}`}
                          className="font-mono font-semibold text-[var(--wt-blue)] hover:underline"
                        >
                          {item.symbol}
                        </Link>
                        <div className="text-[11px] text-[#475569] dark:text-[#8C95AA] truncate max-w-[100px] sm:max-w-[150px]">{item.name}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatIDR(st?.close)}</td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                          (st?.changePct ?? 0) >= 0
                            ? 'text-[#065F46] dark:text-[#1FD195]'
                            : 'text-[#B91C1C] dark:text-[#F05A66]'
                        }`}
                      >
                        {formatPct(st?.changePct)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                          nearBuy ? 'text-[#065F46] dark:text-[#1FD195] font-semibold' : ''
                        }`}
                      >
                        {formatIDR(item.targetBuyPrice)}
                      </td>
                      <td className="px-3 py-2.5 text-[#475569] dark:text-[#8C95AA]">{item.note ?? '—'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => activeWl && removeWatchlistItem(activeWl.id, item.id)}
                          aria-label={`Hapus ${item.symbol} dari watchlist`}
                          className="p-1 text-[#475569] dark:text-[#8C95AA] hover:text-[#B91C1C] dark:hover:text-[#F05A66] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel>
          <SectionHeader title="Pemicu Alert Harga & RSI" meta={[`${alerts.length} Aktif`]} />
          <form onSubmit={handleAddAlert} className="px-4 py-3 border-b border-[#E2E7F0] dark:border-[#232A3B] space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={alertSym}
                onChange={(e) => setAlertSym(e.target.value)}
                aria-label="Emiten alert"
                className="wt-select w-full"
              >
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>{s.symbol}</option>
                ))}
              </select>
              <select
                value={condType}
                onChange={(e) => setCondType(e.target.value)}
                aria-label="Kondisi alert"
                className="wt-select w-full"
              >
                <option value="PRICE_BELOW">Harga &lt;=</option>
                <option value="PRICE_ABOVE">Harga &gt;=</option>
                <option value="RSI_BELOW">RSI(14) &lt;=</option>
                <option value="RSI_ABOVE">RSI(14) &gt;=</option>
              </select>
            </div>
            <div className="flex gap-2">
              <NominalInput
                allowDecimal={!condType.startsWith('PRICE')}
                value={threshold}
                onValueChange={(_, raw) => setThreshold(raw)}
                placeholder={condType.startsWith('PRICE') ? 'mis. 8.800' : 'mis. 30'}
                aria-label="Ambang batas alert"
                className="wt-input flex-1 font-mono"
              />
              <button type="submit" className="wt-btn-primary">
                Buat Alert
              </button>
            </div>
          </form>

          <div className="divide-y divide-[#E2E7F0] dark:divide-[#232A3B] text-xs">
            {alerts.map((al) => {
              const st = stockMap.get(al.symbol);
              const triggered =
                (al.conditionType === 'PRICE_BELOW' && st && st.close <= al.thresholdValue) ||
                (al.conditionType === 'PRICE_ABOVE' && st && st.close >= al.thresholdValue) ||
                (al.conditionType === 'RSI_BELOW' && st?.technicals.rsi14 !== null && st?.technicals.rsi14 !== undefined && st.technicals.rsi14 <= al.thresholdValue) ||
                (al.conditionType === 'RSI_ABOVE' && st?.technicals.rsi14 !== null && st?.technicals.rsi14 !== undefined && st.technicals.rsi14 >= al.thresholdValue);

              return (
                <div
                  key={al.id}
                  className="px-4 py-3 flex items-center justify-between"
                >
                  <div>
                    <div className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {al.symbol} · {al.conditionType} {al.thresholdValue.toLocaleString('id-ID')}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        triggered
                          ? 'text-[#065F46] dark:text-[#1FD195] font-semibold'
                          : 'text-[#475569] dark:text-[#8C95AA]'
                      }`}
                    >
                      {triggered ? 'TERPICU (Kondisi terpenuhi)' : 'Menunggu kondisi pasar'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteAlert(al.id)}
                    aria-label={`Hapus alert ${al.symbol}`}
                    className="p-1 text-[#475569] dark:text-[#8C95AA] hover:text-[#B91C1C] dark:hover:text-[#F05A66] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
    </div>
  );
}

// 2. /journal — Investment Journal (Theses, Versioning & Research Notes)
const THESIS_HISTORY_STORAGE_KEY = 'wt_thesis_history_v1';

export function JournalPage() {
  const { theses, notes, stocks, createThesis, createNote, notify } = useTerminal();
  const [search, setSearch] = useState('');
  const [versionHistory, setVersionHistory] = useState<Record<string, ThesisSnapshotRecord[]>>(() => {
    try {
      const raw = localStorage.getItem(THESIS_HISTORY_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, ThesisSnapshotRecord[]>) : {};
    } catch {
      return {};
    }
  });
  const [revisingId, setRevisingId] = useState<string | null>(null);
  const [revConviction, setRevConviction] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('HIGH');
  const [revTarget, setRevTarget] = useState('');
  const [revRationale, setRevRationale] = useState('');

  const stockPriceMap = useMemo(() => new Map(stocks.map((s) => [s.symbol, s.close])), [stocks]);

  const persistVersionHistory = (next: Record<string, ThesisSnapshotRecord[]>) => {
    setVersionHistory(next);
    try {
      localStorage.setItem(THESIS_HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  // Thesis form
  const [tSym, setTSym] = useState('BBCA');
  const [tTitle, setTTitle] = useState('');
  const [tConviction, setTConviction] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('HIGH');
  const [tHorizon, setTHorizon] = useState('3-5 Tahun');
  const [tTarget, setTTarget] = useState('');
  const [tEntry, setTEntry] = useState('');
  const [tRisk, setTRisk] = useState('');

  // Note form
  const [nSym, setNSym] = useState('BMRI');
  const [nTitle, setNTitle] = useState('');
  const [nCat, setNCat] = useState('RESEARCH');
  const [nContent, setNContent] = useState('');

  const handleAddThesis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim() || !tEntry.trim()) return;
    await createThesis({
      symbol: tSym || null,
      portfolioId: null,
      title: tTitle.trim(),
      conviction: tConviction,
      horizon: tHorizon,
      targetPrice: tTarget ? Number(tTarget) : null,
      entryRationale: tEntry.trim(),
      exitRationale: null,
      riskFactors: tRisk.trim() || 'Risiko pasar dan eksekusi.',
      catalysts: null,
    });
    setTTitle('');
    setTEntry('');
    setTRisk('');
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nTitle.trim() || !nContent.trim()) return;
    await createNote({
      symbol: nSym || null,
      title: nTitle.trim(),
      category: nCat,
      content: nContent.trim(),
      tags: [nSym.toLowerCase(), nCat.toLowerCase()],
    });
    setNTitle('');
    setNContent('');
  };

  const q = search.trim().toLowerCase();
  const filteredTheses = theses.filter(
    (t) => !q || t.title.toLowerCase().includes(q) || (t.symbol ?? '').toLowerCase().includes(q) || t.entryRationale.toLowerCase().includes(q)
  );
  const filteredNotes = notes.filter(
    (n) => !q || n.title.toLowerCase().includes(q) || (n.symbol ?? '').toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Trading & Investing Journal — Catat Alasan Keputusan Anda"
        subtitle="Dokumentasikan alasan beli, target jual, dan evaluasi setiap transaksi supaya strategi Anda makin tajam dari waktu ke waktu."
        actions={
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari tesis atau catatan..."
            aria-label="Cari jurnal investasi"
            className="wt-input w-full sm:w-64"
          />
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel>
          <SectionHeader title="Tesis Investasi Terstruktur" meta={[`${filteredTheses.length} Tesis`]} />
          <form onSubmit={handleAddThesis} className="p-3 sm:p-4 border-b border-[#E2E7F0] dark:border-[#232A3B] space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select value={tSym} onChange={(e) => setTSym(e.target.value)} aria-label="Emiten tesis" className="wt-select w-full">
                {stocks.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol}</option>)}
              </select>
              <select value={tConviction} onChange={(e) => setTConviction(e.target.value as 'HIGH' | 'MEDIUM' | 'LOW')} aria-label="Conviction" className="wt-select w-full">
                <option value="HIGH">Keyakinan: HIGH</option>
                <option value="MEDIUM">Keyakinan: MEDIUM</option>
                <option value="LOW">Keyakinan: LOW</option>
              </select>
              <NominalInput
                value={tTarget}
                onValueChange={(_, raw) => setTTarget(raw)}
                placeholder="Target Harga (IDR)"
                aria-label="Target harga tesis"
                className="wt-input w-full font-mono"
              />
            </div>
            <input required aria-label="Judul tesis investasi" value={tTitle} onChange={(e) => setTTitle(e.target.value)} placeholder="Judul Tesis..." className="wt-input w-full" />
            <textarea required aria-label="Alasan fundamental entry" rows={2} value={tEntry} onChange={(e) => setTEntry(e.target.value)} placeholder="Alasan fundamental / katalis entry..." className="wt-input !h-auto w-full py-2" />
            <div className="flex flex-wrap gap-2">
              <input aria-label="Faktor risiko utama" value={tRisk} onChange={(e) => setTRisk(e.target.value)} placeholder="Faktor risiko utama..." className="wt-input w-full sm:w-auto sm:flex-1 sm:min-w-[160px]" />
              <input aria-label="Horizon investasi" value={tHorizon} onChange={(e) => setTHorizon(e.target.value)} placeholder="Horizon" className="wt-input w-28" />
              <button type="submit" className="wt-btn-primary">Simpan Tesis</button>
            </div>
          </form>

          <div className="divide-y divide-[#E2E7F0] dark:divide-[#232A3B] text-xs">
            {filteredTheses.map((t) => {
              const baseSnap: ThesisSnapshotRecord = {
                version: 1,
                savedAt: new Date().toISOString().slice(0, 10),
                conviction: (t.conviction as 'HIGH' | 'MEDIUM' | 'LOW') || 'MEDIUM',
                targetPrice: t.targetPrice,
                horizon: t.horizon,
                entryRationale: t.entryRationale,
                riskFactors: t.riskFactors,
              };
              const snaps = versionHistory[t.id]?.length ? versionHistory[t.id] : [baseSnap];
              const latestSnap = snaps[snaps.length - 1];
              const prevSnap = snaps.length >= 2 ? snaps[snaps.length - 2] : null;
              const livePrice = t.symbol ? stockPriceMap.get(t.symbol) ?? null : null;
              const drift = analyzeThesisDrift({
                latest: latestSnap,
                previous: prevSnap,
                currentPrice: livePrice,
              });

              return (
                <div key={t.id} className="px-3 sm:px-4 py-3 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[var(--wt-blue)]">{t.symbol ?? 'UMUM'}</span>
                      <span className="px-1.5 py-0.5 rounded border border-[#E2E7F0] dark:border-[#323C54] font-mono text-[10px] text-[#475569] dark:text-[#8C95AA]">
                        v{latestSnap.version}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums text-[11px] text-[#475569] dark:text-[#8C95AA]">
                        {latestSnap.conviction} · {latestSnap.horizon} · Target {formatIDR(latestSnap.targetPrice)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (revisingId === t.id) {
                            setRevisingId(null);
                          } else {
                            setRevisingId(t.id);
                            setRevConviction(latestSnap.conviction);
                            setRevTarget(latestSnap.targetPrice ? String(latestSnap.targetPrice) : '');
                            setRevRationale(latestSnap.entryRationale);
                          }
                        }}
                        className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline"
                      >
                        {revisingId === t.id ? 'Batal' : 'Catat Revisi'}
                      </button>
                    </div>
                  </div>
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{t.title}</div>
                  <p className="text-[#475569] dark:text-[#8C95AA] leading-relaxed">{latestSnap.entryRationale}</p>
                  <div className="text-[11px] text-[#B91C1C] dark:text-[#F05A66]">Risiko: {latestSnap.riskFactors}</div>

                  {(drift.hasDrift || drift.invalidationAlert || drift.upsideToTargetPct !== null) && (
                    <div className="p-2 rounded border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9] dark:bg-[#0B0D13] text-[10px] sm:text-[11px] space-y-0.5">
                      <div className="font-mono text-[#475569] dark:text-[#8C95AA]">
                        {drift.upsideToTargetPct !== null && (
                          <span>Gap ke Target vs Harga Pasar: {drift.upsideToTargetPct >= 0 ? '+' : ''}{drift.upsideToTargetPct.toFixed(1)}% · </span>
                        )}
                        <span>{drift.summary}</span>
                      </div>
                      {drift.invalidationAlert && (
                        <div className="text-[#92400E] dark:text-[#E5A93B] font-medium">
                          Peringatan Drift/Invalidasi: {drift.invalidationAlert}
                        </div>
                      )}
                    </div>
                  )}

                  {revisingId === t.id && (
                    <div className="p-2.5 rounded border border-[#4DB1FF]/35 bg-[#4DB1FF]/5 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          aria-label="Revisi keyakinan tesis"
                          value={revConviction}
                          onChange={(e) => setRevConviction(e.target.value as 'HIGH' | 'MEDIUM' | 'LOW')}
                          className="wt-select w-full"
                        >
                          <option value="HIGH">HIGH</option>
                          <option value="MEDIUM">MEDIUM</option>
                          <option value="LOW">LOW</option>
                        </select>
                        <NominalInput
                          value={revTarget}
                          onValueChange={(_, raw) => setRevTarget(raw)}
                          placeholder="Target Baru (IDR)"
                          aria-label="Revisi target harga"
                          className="wt-input w-full font-mono"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={revRationale}
                        onChange={(e) => setRevRationale(e.target.value)}
                        aria-label="Revisi alasan fundamental"
                        className="wt-input !h-auto w-full py-1.5"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextSnap: ThesisSnapshotRecord = {
                            version: latestSnap.version + 1,
                            savedAt: new Date().toISOString().slice(0, 10),
                            conviction: revConviction,
                            targetPrice: revTarget ? Number(revTarget) : null,
                            horizon: latestSnap.horizon,
                            entryRationale: revRationale.trim() || latestSnap.entryRationale,
                            riskFactors: latestSnap.riskFactors,
                          };
                          persistVersionHistory({
                            ...versionHistory,
                            [t.id]: [...snaps, nextSnap],
                          });
                          setRevisingId(null);
                          notify('success', `Snapshot tesis v${nextSnap.version} disimpan untuk deteksi drift.`);
                        }}
                        className="wt-btn-primary"
                      >
                        Simpan Snapshot v{latestSnap.version + 1}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel>
          <SectionHeader title="Catatan Riset & Post-Mortem" meta={[`${filteredNotes.length} Catatan`]} />
          <form onSubmit={handleAddNote} className="p-4 border-b border-[#E2E7F0] dark:border-[#232A3B] space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <select value={nSym} onChange={(e) => setNSym(e.target.value)} aria-label="Emiten catatan" className="wt-select w-full">
                {stocks.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol}</option>)}
              </select>
              <select value={nCat} onChange={(e) => setNCat(e.target.value)} aria-label="Kategori catatan" className="wt-select w-full">
                <option value="RESEARCH">RESEARCH</option>
                <option value="ENTRY">ENTRY</option>
                <option value="EXIT">EXIT</option>
                <option value="POST_MORTEM">POST_MORTEM</option>
                <option value="CATALYST">CATALYST</option>
              </select>
            </div>
            <input required aria-label="Judul catatan riset" value={nTitle} onChange={(e) => setNTitle(e.target.value)} placeholder="Judul Catatan..." className="wt-input w-full" />
            <textarea required aria-label="Isi catatan riset" rows={3} value={nContent} onChange={(e) => setNContent(e.target.value)} placeholder="Isi catatan riset atau evaluasi transaksi..." className="wt-input !h-auto w-full py-2" />
            <button type="submit" className="wt-btn-primary">Simpan Catatan</button>
          </form>

          <div className="divide-y divide-[#E2E7F0] dark:divide-[#232A3B] text-xs">
            {filteredNotes.map((n) => (
              <div key={n.id} className="px-4 py-3">
                <div className="flex items-center justify-between text-[11px] text-[#475569] dark:text-[#8C95AA]">
                  <span className="font-mono font-semibold text-[var(--wt-blue)]">{n.symbol ?? 'PORTOFOLIO'} · {n.category}</span>
                  <span className="font-mono tabular-nums">{n.createdAt.slice(0, 10)}</span>
                </div>
                <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-1">{n.title}</div>
                <p className="mt-1 text-[#475569] dark:text-[#8C95AA] leading-relaxed">{n.content}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

// 3. /reports — Reports & Export Center (Real Excel, CSV, PDF)
export function ReportsPage() {
  const { activePortfolio, stocks, overview, notify } = useTerminal();
  const [ihsgBars, setIhsgBars] = useState<Array<{ date: string; close: number }>>([]);

  useEffect(() => {
    fetchJson<{ bars?: Array<{ date: string; close: number }> }>('/api/market/indices/%5EJKSE/history')
      .then((d) => {
        if (d.bars) setIhsgBars(d.bars);
      })
      .catch(() => {});
  }, []);

  if (!activePortfolio) {
    return <EmptyState title="Tidak Ada Portofolio Aktif" description="Buat atau pilih portofolio untuk mengekspor laporan." />;
  }

  const handleExcel = () => {
    exportPortfolioExcel(activePortfolio);
    notify('success', 'Laporan multi-sheet Excel (.xlsx) berhasil diunduh.');
  };

  const handleHoldingsCsv = () => {
    exportToCSV(
      `Holdings_${activePortfolio.name}`,
      ['Kode', 'Emiten', 'Sektor', 'Lot', 'Lembar', 'AvgCost_IDR', 'HargaPasar_IDR', 'NilaiPasar_IDR', 'UnrealizedPnL_IDR', 'BobotPct'],
      activePortfolio.summary.holdings.map((h) => [
        h.symbol,
        h.assetName,
        h.sectorName,
        h.lots,
        h.units,
        h.avgCost.toFixed(2),
        h.marketPrice,
        h.marketValue,
        h.unrealizedPnl,
        h.weightPct?.toFixed(2),
      ])
    );
    notify('success', 'CSV Kepemilikan berhasil diunduh.');
  };

  const handleTxCsv = () => {
    exportToCSV(
      `Transaksi_${activePortfolio.name}`,
      ['Tanggal', 'Tipe', 'Kode', 'Unit', 'Harga_IDR', 'Biaya_IDR', 'Pajak_IDR', 'Catatan'],
      activePortfolio.transactions.map((t) => [
        t.txDate.slice(0, 10),
        t.txType,
        t.symbol ?? 'KAS',
        t.units,
        t.price,
        t.feeAmount,
        t.taxAmount,
        t.notes ?? '',
      ])
    );
    notify('success', 'CSV Buku Besar Transaksi berhasil diunduh.');
  };

  const handleCashFlowCsv = () => {
    const cf = analyzePortfolioCashFlowAndLiquidity(activePortfolio.transactions, activePortfolio.summary);
    exportToCSV(
      `ArusKas_${activePortfolio.name}`,
      ['Bulan', 'Setoran_IDR', 'Penarikan_IDR', 'Beli_IDR', 'Jual_IDR', 'Dividen_Bunga_IDR', 'Biaya_Pajak_IDR', 'ArusBersih_IDR'],
      cf.monthlySeries.map((m) => [
        m.month,
        Math.round(m.deposits),
        Math.round(m.withdrawals),
        Math.round(m.buys),
        Math.round(m.sells),
        Math.round(m.dividendsAndInterest),
        Math.round(m.feesAndTaxes),
        Math.round(m.netExternalFlow),
      ])
    );
    notify('success', 'CSV Audit Arus Kas & Biaya Bulanan berhasil diunduh.');
  };

  const handlePdf = () => {
    const bRets: number[] = [];
    for (let i = 1; i < ihsgBars.length; i++) {
      bRets.push(ihsgBars[i - 1].close > 0 ? ihsgBars[i].close / ihsgBars[i - 1].close - 1 : 0);
    }
    const r = calculateRiskMetrics(bRets, bRets, 0.06);
    exportPortfolioPDF(
      activePortfolio,
      {
        volatilityPct: r.annualizedVolatilityPct,
        sharpe: r.sharpeRatio,
        maxDrawdownPct: r.maxDrawdownPct,
        beta: 1.0,
      },
      overview?.freshness.latestDate ?? null
    );
    notify('success', 'Laporan PDF Institusional (.pdf) berhasil dibuat.');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Export & Bagikan Portfolio Report Anda"
        subtitle="Download rangkuman performa, daftar saham, arus kas RDN, dan histori transaksi dalam format PDF, Excel (.xlsx), atau CSV."
        meta={['Mata Uang: IDR', `Data Pasar: ${overview?.freshness.latestDate ?? '—'}`]}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Panel className="p-4 flex flex-col justify-between space-y-3 text-xs">
          <div>
            <div className="flex items-center gap-2 font-heading font-semibold text-sm text-[#0F172A] dark:text-[#F1F5F9]">
              <FileText className="w-4 h-4 text-[#B91C1C] dark:text-[#F05A66]" />
              <span>Laporan Ringkasan Eksekutif (PDF)</span>
            </div>
            <p className="mt-2 text-[#475569] dark:text-[#8C95AA] leading-relaxed">
              Dokumen A4 siap cetak berisi KPI nilai portofolio, metrik risiko, biaya &amp; likuiditas kas, komposisi lot saham, serta catatan pengungkapan.
            </p>
          </div>
          <button type="button" onClick={handlePdf} className="wt-btn-primary !h-9">
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Laporan PDF</span>
          </button>
        </Panel>

        <Panel className="p-4 flex flex-col justify-between space-y-3 text-xs">
          <div>
            <div className="flex items-center gap-2 font-heading font-semibold text-sm text-[#0F172A] dark:text-[#F1F5F9]">
              <FileSpreadsheet className="w-4 h-4 text-[#065F46] dark:text-[#1FD195]" />
              <span>Workbook Portofolio Lengkap (.xlsx)</span>
            </div>
            <p className="mt-2 text-[#475569] dark:text-[#8C95AA] leading-relaxed">
              Workbook Excel dengan 4 sheet terpisah: Ringkasan, Kepemilikan Saham, Buku Besar Transaksi, dan Rekap Arus Kas Bulanan.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExcel}
            className="h-9 px-3.5 rounded-md bg-[#047857] hover:bg-[#065F46] text-white font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Excel (.xlsx)</span>
          </button>
        </Panel>

        <Panel className="p-4 flex flex-col justify-between space-y-3 text-xs">
          <div>
            <div className="flex items-center gap-2 font-heading font-semibold text-sm text-[#0F172A] dark:text-[#F1F5F9]">
              <FileSpreadsheet className="w-4 h-4 text-[#0891B2] dark:text-[#22D3EE]" />
              <span>Ekspor Data Mentah (CSV)</span>
            </div>
            <p className="mt-2 text-[#475569] dark:text-[#8C95AA] leading-relaxed">
              Ekspor tabel kepemilikan, riwayat transaksi, atau audit arus kas &amp; biaya bulanan dalam format CSV standar.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={handleHoldingsCsv} className="wt-btn-secondary !h-9 !px-2">
              Holdings
            </button>
            <button type="button" onClick={handleTxCsv} className="wt-btn-secondary !h-9 !px-2">
              Transaksi
            </button>
            <button type="button" onClick={handleCashFlowCsv} className="wt-btn-secondary !h-9 !px-2">
              Arus Kas
            </button>
          </div>
        </Panel>
      </div>

      <InstitutionalReportBuilderPanel />

      <InstitutionalReportPrintPanel
        portfolio={activePortfolio}
        stocks={stocks}
        latestDate={overview?.freshness.latestDate ?? null}
      />

      <Panel className="p-4 text-xs text-[#475569] dark:text-[#8C95AA] leading-relaxed">
        <strong className="text-[#0F172A] dark:text-[#F1F5F9]">Catatan Pelaporan &amp; Kepatuhan:</strong>{' '}
        {REGULATORY_DISCLOSURES.currencyNotice} {REGULATORY_DISCLOSURES.nonAdvisoryNotice}
      </Panel>
    </div>
  );
}

const REPORT_TYPES: Array<{ value: InstitutionalReportType; label: string }> = [
  { value: 'EXECUTIVE_INTELLIGENCE', label: 'Executive Intelligence Summary' },
  { value: 'COMPANY_RESEARCH', label: 'Company Research Report' },
  { value: 'VALUATION', label: 'Valuation Report (DCF / 3-Statement)' },
  { value: 'QUANT_RESEARCH', label: 'Quant Research Report' },
  { value: 'PORTFOLIO', label: 'Portfolio Performance Report' },
  { value: 'RISK', label: 'Risk Surveillance Report' },
  { value: 'INVESTMENT_DECISION', label: 'Investment Decision Memo' },
];

const REPORT_SECTION_OPTIONS = [
  { id: 'company', label: 'Riset Emiten & Sektor' },
  { id: 'valuation', label: 'Valuasi & CAPM WACC' },
  { id: 'portfolio', label: 'Posisi & Reconciled Portofolio' },
  { id: 'quant', label: 'Riset Kuantitatif & Backtest' },
  { id: 'risk', label: 'Surveillance Risiko' },
  { id: 'decisions', label: 'Decision Ledger & Atribusi' },
];

interface GeneratedInstitutionalPayload {
  title: string;
  reportType: string;
  generatedAt: string;
  symbol?: string | null;
  warnings: string[];
  sections: Array<{ heading: string; source: string; body: string; metrics?: Array<{ label: string; value: string }> }>;
}

function InstitutionalReportBuilderPanel() {
  const { stocks, apiFetch, notify } = useTerminal();
  const [reportType, setReportType] = useState<InstitutionalReportType>('EXECUTIVE_INTELLIGENCE');
  const [title, setTitle] = useState('Laporan Intelijen Investasi Institusional Wealth Management');
  const [symbol, setSymbol] = useState('BBCA');
  const [sectionsRequested, setSectionsRequested] = useState<string[]>(['company', 'valuation', 'portfolio', 'quant', 'risk', 'decisions']);
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<GeneratedInstitutionalPayload | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await apiFetch<{ payload: GeneratedInstitutionalPayload }>('/api/institutional-reports/generate', {
        method: 'POST',
        body: JSON.stringify({
          reportType,
          title,
          symbol,
          sectionsRequested,
          format: 'JSON',
        }),
      });
      setGenerated(res.payload);
      notify('success', `Laporan ${reportType} disusun (${res.payload.sections.length} bagian).`);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyusun laporan institusional.');
    } finally {
      setGenerating(false);
    }
  };

  const downloadFormat = (fmt: 'PDF' | 'XLSX' | 'CSV' | 'JSON' | 'HTML') => {
    if (!generated) return;
    if (fmt === 'PDF') {
      exportInstitutionalReportPDF(generated);
    } else if (fmt === 'JSON') {
      exportJsonFile(generated, `WealthRio_${generated.reportType}_${generated.symbol ?? 'PORT'}.json`);
    } else if (fmt === 'HTML') {
      const html = buildInstitutionalReportHtml(generated);
      exportHtmlFile(html, `WealthRio_${generated.reportType}_${generated.symbol ?? 'PORT'}.html`);
    } else if (fmt === 'CSV') {
      const rows = generated.sections.flatMap((s) =>
        (s.metrics && s.metrics.length > 0 ? s.metrics : [{ label: 'Ringkasan', value: s.body }]).map((m) => [
          s.heading,
          s.source,
          m.label,
          m.value,
        ])
      );
      exportToCSV(`WealthRio_${generated.reportType}_${generated.symbol ?? 'PORT'}`, ['Bagian', 'Sumber', 'Metrik', 'Nilai'], rows);
    } else if (fmt === 'XLSX') {
      const sheets = [
        {
          name: 'Ringkasan_Bagian',
          rows: generated.sections.map((s) => ({ Bagian: s.heading, Sumber: s.source, Ringkasan: s.body })),
        },
        {
          name: 'Metrik_Detail',
          rows: generated.sections.flatMap((s) =>
            (s.metrics ?? []).map((m) => ({ Bagian: s.heading, Metrik: m.label, Nilai: m.value }))
          ),
        },
      ];
      exportWorkbookSheets(sheets, `WealthRio_${generated.reportType}_${generated.symbol ?? 'PORT'}.xlsx`);
    }
    notify('success', `Laporan berhasil diekspor sebagai ${fmt}.`);
  };

  return (
    <Panel testId="m08-institutional-report-builder">
      <SectionHeader
        title="M08 Multi-Module Institutional Report Builder (PDF · XLSX · CSV · JSON · HTML)"
        meta={['7 Tipe Laporan', 'Section Provenance', 'Missing-Section Warnings']}
      />
      <div className="wt-panel-pad space-y-4 text-xs">
        <form onSubmit={handleGenerate} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="m08-type" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                Tipe Laporan (7 Paket)
              </label>
              <select
                id="m08-type"
                value={reportType}
                onChange={(e) => setReportType(e.target.value as InstitutionalReportType)}
                className="wt-select w-full"
              >
                {REPORT_TYPES.map((rt) => (
                  <option key={rt.value} value={rt.value}>
                    {rt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="m08-sym" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                Emiten Fokus
              </label>
              <select id="m08-sym" value={symbol} onChange={(e) => setSymbol(e.target.value)} className="wt-select w-full">
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} — {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="m08-title" className="block text-[11px] text-[var(--wt-muted)] mb-1">
                Judul Dokumen Laporan
              </label>
              <input id="m08-title" required value={title} onChange={(e) => setTitle(e.target.value)} className="wt-input w-full" />
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {REPORT_SECTION_OPTIONS.map((sec) => (
              <label key={sec.id} className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                <input
                  type="checkbox"
                  checked={sectionsRequested.includes(sec.id)}
                  onChange={(e) => {
                    if (e.target.checked) setSectionsRequested((prev) => [...prev, sec.id]);
                    else setSectionsRequested((prev) => prev.filter((x) => x !== sec.id));
                  }}
                  className="accent-[#2563EB]"
                />
                <span>{sec.label}</span>
              </label>
            ))}
          </div>

          <button type="submit" disabled={generating} className="wt-btn-primary !h-9">
            <FileText className="w-3.5 h-3.5" />
            <span>{generating ? 'Menyusun Laporan Lintas Modul...' : 'Susun Laporan Institusional Terverifikasi'}</span>
          </button>
        </form>

        {generated && (
          <div className="space-y-3 pt-3 border-t border-[var(--wt-border)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-heading font-semibold text-sm text-[var(--wt-text)]">{generated.title}</div>
                <div className="font-mono text-[10.5px] text-[var(--wt-muted)]">
                  {generated.reportType} · {generated.sections.length} Bagian · Dibuat {generated.generatedAt.slice(0, 19).replace('T', ' ')}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['PDF', 'XLSX', 'CSV', 'JSON', 'HTML'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => downloadFormat(fmt)}
                    className="wt-btn-secondary !h-7 !px-2.5 text-[11px] font-mono"
                  >
                    <Download className="w-3 h-3" />
                    <span>{fmt}</span>
                  </button>
                ))}
              </div>
            </div>

            {generated.warnings.length > 0 && (
              <div className="p-2.5 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 space-y-1">
                <div className="font-semibold text-[#92400E] dark:text-[#F59E0B] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Peringatan Kelengkapan Bagian Laporan</span>
                </div>
                {generated.warnings.map((w, i) => (
                  <div key={i} className="text-[11px] text-[var(--wt-muted)]">
                    • {w}
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {generated.sections.map((sec, idx) => (
                <div key={idx} className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
                  <div className="font-semibold text-[var(--wt-text)]">{sec.heading}</div>
                  <div className="font-mono text-[10px] text-[var(--wt-blue)]">Sumber: {sec.source}</div>
                  <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">{sec.body}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}

const DEFAULT_BROWSER_PYTHON_CODE = `import sys
from indicators import INDICATOR_DEFINITIONS, compute_indicator

print("Runtime aktif:", sys.version.split()[0], "(Chrome WebAssembly)")
print("Total indikator Quant Engine:", len(INDICATOR_DEFINITIONS))

sample_bars = [
    {"date": f"2026-10-{i+1:02d}", "open": 9000 + i*25, "high": 9080 + i*25, "low": 8960 + i*25, "close": 9020 + i*30, "volume": 1000000}
    for i in range(25)
]
sma = compute_indicator(sample_bars, "SMA", {"period": 10})
print("SMA(10) terbaru:", round(sma["series"]["value"][-1], 2))`;

function BrowserPythonConsolePanel() {
  const { notify } = useTerminal();
  const [pyState, setPyState] = useState<BrowserPythonState>(() => getBrowserPythonState());
  const [code, setCode] = useState(DEFAULT_BROWSER_PYTHON_CODE);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<BrowserPythonSnippetResult | null>(null);

  useEffect(() => subscribeBrowserPythonState(setPyState), []);

  const handleInitOnly = async () => {
    try {
      const st = await initBrowserPython();
      notify('success', `Python aktif langsung di Chrome (${st.version ?? 'Pyodide WASM'}).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat Pyodide di Chrome.');
    }
  };

  const handleRunCode = async () => {
    setRunning(true);
    try {
      const out = await runBrowserPythonSnippet(code);
      setRunResult(out);
      if (out.ok) {
        notify('success', `Kode Python selesai dijalankan di Chrome (${out.durationMs} ms).`);
      } else {
        notify('error', 'Eksekusi Python mengembalikan error.');
      }
    } finally {
      setRunning(false);
    }
  };

  return (
    <Panel testId="browser-python-wasm-panel">
      <SectionHeader
        title="Browser Python Engine (Pyodide WebAssembly di Chrome)"
        meta={[
          pyState.status === 'READY'
            ? pyState.version || 'CPython WASM Ready'
            : pyState.status === 'LOADING'
              ? 'Mengunduh Pyodide WASM...'
              : 'Standby (Klik Aktifkan / Jalankan)',
          `${pyState.loadedModules.length}/8 Modul Quant`,
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleInitOnly}
              disabled={pyState.status === 'LOADING' || running}
              className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
            >
              <TerminalIcon className="w-3.5 h-3.5" />
              <span>{pyState.status === 'READY' ? 'WASM Aktif' : pyState.status === 'LOADING' ? 'Memuat...' : 'Aktifkan Python di Chrome'}</span>
            </button>
            <button
              type="button"
              onClick={handleRunCode}
              disabled={pyState.status === 'LOADING' || running}
              className="wt-btn-primary !h-7 !px-2.5 text-[11px]"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{running ? 'Menjalankan...' : 'Jalankan Python di Chrome'}</span>
            </button>
          </div>
        }
      />
      <div className="p-3 sm:p-4 space-y-3 text-xs">
        <p className="text-[#475569] dark:text-[#8C95AA] leading-relaxed">
          Runtime ini mengeksekusi CPython langsung di dalam tab browser Chrome menggunakan WebAssembly (Pyodide) beserta seluruh 8 modul Quant Engine (<span className="font-mono">quant_cli</span>, <span className="font-mono">engine_v2</span>, <span className="font-mono">analytics_v2</span>, <span className="font-mono">indicators</span>, <span className="font-mono">dsl_evaluator</span>). Anda juga dapat mengaktifkan mode <strong className="text-[#0F172A] dark:text-[#F1F5F9]">Python: Chrome Browser (WASM)</strong> di toolbar Quant Lab.
        </p>

        <textarea
          aria-label="Editor kode Python di browser Chrome"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          rows={7}
          spellCheck={false}
          className="w-full font-mono text-[11.5px] leading-relaxed p-3 rounded-md border border-[#D8DFEB] dark:border-[#2B3347] bg-[#F8FAFC] dark:bg-[#0D111A] text-[#0F172A] dark:text-[#E2E8F0] focus:outline-none focus:border-[#0064D9]"
        />

        {pyState.error && (
          <div className="p-2.5 rounded border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] text-[#B91C1C] dark:text-[#F87171] font-mono text-[11px]">
            {pyState.error}
          </div>
        )}

        {runResult && (
          <div className="rounded-md border border-[#D8DFEB] dark:border-[#232A3B] bg-[#0B0F17] text-[#E2E8F0] p-3 font-mono text-[11px] space-y-1.5 overflow-x-auto">
            <div className="flex items-center justify-between text-[10px] text-[#94A3B8] border-b border-[#1E293B] pb-1">
              <span>Status: {runResult.ok ? 'OK (Chrome WASM)' : 'ERROR'}</span>
              <span>Durasi: {runResult.durationMs} ms</span>
            </div>
            {runResult.stdout && <pre className="whitespace-pre-wrap text-[#34D399]">{runResult.stdout}</pre>}
            {runResult.stderr && <pre className="whitespace-pre-wrap text-[#FBBF24]">{runResult.stderr}</pre>}
            {runResult.error && <pre className="whitespace-pre-wrap text-[#F87171]">{runResult.error}</pre>}
            {!runResult.stdout && !runResult.error && runResult.resultRepr && (
              <pre className="whitespace-pre-wrap text-[#93C5FD]">{runResult.resultRepr}</pre>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}

// 4. /data-center — Data Operations Center (Providers, Sync Logs, Quality Issues, Live Sync)
export function DataCenterPage() {
  const { stocks, refreshMarket, notify } = useTerminal();
  const [ops, setOps] = useState<{
    providers: Array<{ id: string; code: string; name: string; priority: number; healthStatus: string; lastCheckedAt: string | null }>;
    jobs: Array<{ id: string; providerCode: string; jobType: string; status: string; recordsProcessed: number; recordsRejected: number; startedAt: string; errorSummary: string | null }>;
    issues: Array<{ id: string; symbol: string | null; providerCode: string; issueType: string; severity: string; description: string; detectedAt: string }>;
    freshness: { isStale: boolean; daysOld: number };
    latestDate: string | null;
  } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [sysHealth, setSysHealth] = useState<{
    overallStatus: string;
    database: { mode: string; isMock: boolean; engine: string; latencyMs: number | null; fallbackReason: string | null };
    websocket: { connectedClients: number };
    ai: { status: string; configured: boolean };
    pythonEngine: { status: string; version: string | null };
  } | null>(null);

  const loadOps = () => {
    fetchJson<NonNullable<typeof ops>>('/api/market/data-ops')
      .then((d) => setOps(d))
      .catch(() => {});
    fetchJson<NonNullable<typeof sysHealth>>('/api/health/system')
      .then((h) => setSysHealth(h))
      .catch(() => {});
  };

  useEffect(() => {
    loadOps();
  }, []);

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const res = await fetchJson<{ status?: string; updatedSymbols?: string[]; processed?: number }>('/api/market/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      await refreshMarket({ silent: true });
      loadOps();
      const updatedCount = Array.isArray(res.updatedSymbols) ? res.updatedSymbols.length : 0;
      notify('success', `Sinkronisasi selesai (${res.status}): ${updatedCount} instrumen (${res.processed ?? 0} bar) diperbarui.`);
    } catch {
      notify('error', 'Sinkronisasi gagal dijalankan. Data historis sebelumnya tetap dipertahankan.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Market Data Sync & System Health Monitor"
        subtitle="Pantau status koneksi penyedia data BEI, kesehatan database/WebSocket/Python/AI, dan sinkronkan harga terbaru."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/data-intelligence/overview" className="wt-btn-secondary">
              <Database className="w-3.5 h-3.5" />
              <span>Buka Institutional Data Intelligence Center (17 Modul)</span>
            </Link>
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={syncing}
              className="wt-btn-primary"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Menyinkronkan Yahoo IDX...' : 'Sinkronkan Harga Live BEI (.JK)'}</span>
            </button>
          </div>
        }
      />

      <MetricStrip
        columns={5}
        items={[
          { label: 'Tanggal Harga Terbaru', value: ops?.latestDate ?? '—' },
          {
            label: 'Kesegaran Data',
            value: ops?.freshness.isStale ? `Stale (${ops.freshness.daysOld}h)` : 'Mutakhir',
            tone: ops?.freshness.isStale ? 'warning' : 'positive',
          },
          {
            label: 'Penyimpanan Data',
            value: sysHealth
              ? sysHealth.database.isMock
                ? `Lokal (.data · ${sysHealth.database.latencyMs ?? 0}ms)`
                : `PostgreSQL (${sysHealth.database.latencyMs ?? 0}ms)`
              : 'Memuat...',
            tone: sysHealth?.database.isMock ? 'neutral' : 'positive',
          },
          {
            label: 'Backtest Python & WS',
            value: sysHealth
              ? `${sysHealth.pythonEngine?.status === 'LIVE' ? 'Python Ready' : 'Offline'} · WS ${sysHealth.websocket?.connectedClients ?? 0}`
              : '—',
            tone: sysHealth?.pythonEngine?.status === 'LIVE' ? 'positive' : 'warning',
          },
          {
            label: 'AI Provider',
            value: sysHealth ? (sysHealth.ai?.configured ? 'Terkonfigurasi' : 'Mode Luring') : '—',
            tone: sysHealth?.ai?.configured ? 'positive' : 'neutral',
          },
        ]}
      />

      {!ops ? (
        <TableSkeleton rows={5} cols={4} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Panel>
            <SectionHeader title="Daftar Adapter Provider Pasar Modal" />
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-4 py-2 font-medium">Prioritas</th>
                    <th className="text-left px-3 py-2 font-medium">Provider</th>
                    <th className="text-left px-4 py-2 font-medium">Status Kesehatan</th>
                  </tr>
                </thead>
                <tbody>
                  {ops.providers.map((p) => (
                    <tr key={p.id} className="wt-table-row">
                      <td className="px-4 py-2.5 font-mono">P{p.priority}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{p.name}</div>
                        <div className="text-[10px] font-mono text-[#475569] dark:text-[#8C95AA]">{p.code}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono">
                        <span className="inline-flex items-center gap-1 text-[#065F46] dark:text-[#1FD195]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {p.healthStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel>
            <SectionHeader title="Riwayat Job Sinkronisasi" />
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="wt-table-head">
                    <th className="text-left px-4 py-2 font-medium">Waktu</th>
                    <th className="text-left px-3 py-2 font-medium">Provider</th>
                    <th className="text-left px-3 py-2 font-medium">Status</th>
                    <th className="text-right px-4 py-2 font-medium">Diproses / Ditolak</th>
                  </tr>
                </thead>
                <tbody>
                  {ops.jobs.map((j) => (
                    <tr key={j.id} className="wt-table-row">
                      <td className="px-4 py-2.5 font-mono tabular-nums">{j.startedAt.slice(0, 16).replace('T', ' ')}</td>
                      <td className="px-3 py-2.5 font-mono">{j.providerCode}</td>
                      <td
                        className={`px-3 py-2.5 font-mono font-semibold ${
                          j.status === 'SUCCESS'
                            ? 'text-[#065F46] dark:text-[#1FD195]'
                            : 'text-[#92400E] dark:text-[#E5A93B]'
                        }`}
                      >
                        {j.status}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{j.recordsProcessed} / {j.recordsRejected}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {ops && ops.issues.length > 0 && (
        <Panel>
          <SectionHeader title="Anomali & Isu Kualitas Data Terdeteksi" />
          <div className="divide-y divide-[#E2E7F0] dark:divide-[#232A3B] text-xs">
            {ops.issues.map((iss) => (
              <div key={iss.id} className="flex items-start gap-2.5 px-4 py-3">
                <AlertTriangle className="w-4 h-4 text-[#92400E] dark:text-[#E5A93B] shrink-0 mt-0.5" />
                <div>
                  <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {iss.symbol ?? 'MARKET'} · {iss.issueType}
                  </span>{' '}
                  <span className="text-[#475569] dark:text-[#8C95AA]">— {iss.description}</span>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel testId="universe-quality-audit-panel">
        <SectionHeader
          title="Audit Kualitas & Konsistensi Data Universe BEI"
          meta={[
            `${stocks.length} Emiten Diaudit`,
            `Lolos Bersih: ${auditStockUniverseDataQuality(stocks).cleanCount}`,
          ]}
        />
        {(() => {
          const audit = auditStockUniverseDataQuality(stocks);
          if (audit.discrepancies.length === 0) {
            return (
              <div className="p-4 text-xs text-[#065F46] dark:text-[#1FD195] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Seluruh {audit.totalAudited} emiten lolos uji konsistensi harga penutupan, 52W range, market cap, dan kelengkapan rasio.</span>
              </div>
            );
          }
          return (
            <div className="divide-y divide-[#E2E7F0] dark:divide-[#232A3B] text-[11px] sm:text-xs">
              {audit.discrepancies.map((d, i) => (
                <div key={`${d.symbol}-${d.field}-${i}`} className="px-3 sm:px-4 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-[var(--wt-blue)]">{d.symbol}</span>{' '}
                    <span className="text-[#475569] dark:text-[#8C95AA]">({d.field}) — {d.message}</span>
                  </div>
                  <span
                    className={`font-mono text-[10px] font-semibold ${
                      d.severity === 'WARNING' ? 'text-[#92400E] dark:text-[#E5A93B]' : 'text-[#475569] dark:text-[#8C95AA]'
                    }`}
                  >
                    {d.severity}
                  </span>
                </div>
              ))}
            </div>
          );
        })()}
      </Panel>

      <BrowserPythonConsolePanel />

      <ModelRiskAndEventBusPanel />

      <MethodologyTransparencyPanel stocks={stocks} />
    </div>
  );
}

// 5. /settings — Cost Basis, Fees, Risk Thresholds, Appearance, Charts, Notifications & Backup
export function SettingsPage() {
  const {
    theme,
    toggleTheme,
    settings,
    updateSettings,
    uiPreferences,
    updateUiPreferences,
    applyDashboardWorkspacePreset,
    resetUiPreferences,
    apiFetch,
    notify,
  } = useTerminal();
  const {
    isDesktop,
    appVersion,
    appInfo,
    updateState,
    openUpdateCenter,
    checkForUpdates,
  } = useDesktopUpdater();
  const [form, setForm] = useState(settings);
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings(form);
  };

  const handleBackupDownload = async () => {
    const serverBundle = await apiFetch<Record<string, unknown>>('/api/backup/full-export');
    const fullBundle = {
      ...serverBundle,
      clientState: collectClientAppState(),
    };
    const blob = new Blob([JSON.stringify(fullBundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WealthManagement_FullBackup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'Cadangan JSON lengkap seluruh aplikasi berhasil diunduh.');
  };

  const handleDesktopPermissionToggle = async (checked: boolean) => {
    if (!checked) {
      await updateUiPreferences((prev) => ({
        ...prev,
        notifications: { ...prev.notifications, desktop: false },
      }));
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      notify('error', 'Browser ini tidak mendukung Desktop Notification API.');
      return;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    setNotifPerm(perm);
    if (perm === 'granted') {
      await updateUiPreferences((prev) => ({
        ...prev,
        notifications: { ...prev.notifications, desktop: true },
      }));
      notify('success', 'Izin notifikasi desktop browser diaktifkan.');
    } else {
      notify('error', 'Izin notifikasi browser ditolak oleh pengguna.');
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pengaturan Keamanan PIN, Mesin AI, dan Terminal"
        subtitle="Kelola PIN masuk aplikasi, pilih mesin AI aktif, periksa kesehatan jaringan, serta atur tampilan dan akuntansi portofolio sesuai kenyamanan Anda."
        actions={
          <button type="button" onClick={() => resetUiPreferences()} className="wt-btn-secondary">
            Pulihkan Default Tampilan
          </button>
        }
      />

      <SecurityAiNetworkPanels />

      <GoogleDriveBackupPanel />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Panel 1: Interface & Density */}
        <Panel>
          <SectionHeader title="1. Preferensi Antarmuka & Kepadatan Global" />
          <div className="wt-panel-pad space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="pref-density" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Mode Kepadatan UI
                </label>
                <select
                  id="pref-density"
                  value={uiPreferences.interface.density}
                  onChange={(e) =>
                    updateUiPreferences((prev) => ({
                      ...prev,
                      interface: {
                        ...prev.interface,
                        density: e.target.value as 'compact' | 'default' | 'comfortable',
                      },
                    }))
                  }
                  className="wt-select w-full"
                >
                  <option value="compact">Compact (Institusional)</option>
                  <option value="default">Default (Seimbang)</option>
                  <option value="comfortable">Comfortable (Lega)</option>
                </select>
              </div>
              <div>
                <label htmlFor="pref-font-scale" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Skala Ukuran Font
                </label>
                <select
                  id="pref-font-scale"
                  value={uiPreferences.interface.fontScale}
                  onChange={(e) =>
                    updateUiPreferences((prev) => ({
                      ...prev,
                      interface: {
                        ...prev.interface,
                        fontScale: e.target.value as 'small' | 'medium' | 'large',
                      },
                    }))
                  }
                  className="wt-select w-full"
                >
                  <option value="small">Kecil (Dense)</option>
                  <option value="medium">Sedang (Standar)</option>
                  <option value="large">Besar (Aksesibel)</option>
                </select>
              </div>
              <div>
                <label htmlFor="pref-surface" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Gaya Surface Panel
                </label>
                <select
                  id="pref-surface"
                  value={uiPreferences.interface.surfaceStyle}
                  onChange={(e) =>
                    updateUiPreferences((prev) => ({
                      ...prev,
                      interface: {
                        ...prev.interface,
                        surfaceStyle: e.target.value as 'terminal' | 'glass',
                      },
                    }))
                  }
                  className="wt-select w-full"
                >
                  <option value="terminal">Terminal Matte</option>
                  <option value="glass">Glass &amp; Grain</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {[
                {
                  key: 'sidebarCollapsed' as const,
                  label: 'Ciutkan Sidebar Default',
                  val: uiPreferences.interface.sidebarCollapsed,
                },
                {
                  key: 'stickyHeader' as const,
                  label: 'Header Atas Tetap Menempel',
                  val: uiPreferences.interface.stickyHeader,
                },
                {
                  key: 'reducedMotion' as const,
                  label: 'Kurangi Animasi (Reduced Motion)',
                  val: uiPreferences.interface.reducedMotion,
                },
                {
                  key: 'showSecondaryInfo' as const,
                  label: 'Tampilkan Subtitle & Metadata',
                  val: uiPreferences.interface.showSecondaryInfo,
                },
                {
                  key: 'showEmptyWidgets' as const,
                  label: 'Tampilkan Placeholder Widget Kosong',
                  val: uiPreferences.interface.showEmptyWidgets,
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 min-h-[40px] sm:min-h-0 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] cursor-pointer"
                >
                  <span className="text-[var(--wt-text)]">{item.label}</span>
                  <input
                    type="checkbox"
                    className="w-4 h-4 accent-[#2563EB] shrink-0"
                    checked={item.val}
                    onChange={(e) =>
                      updateUiPreferences((prev) => ({
                        ...prev,
                        interface: { ...prev.interface, [item.key]: e.target.checked },
                      }))
                    }
                  />
                </label>
              ))}
            </div>
          </div>
        </Panel>

        {/* Panel 2: Dashboard & Chart Preferences */}
        <Panel>
          <SectionHeader title="2. Preferensi Dasbor & Grafik Terminal" />
          <div className="wt-panel-pad space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="sm:col-span-2">
                <label htmlFor="pref-dash-preset" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Template Workspace Dasbor
                </label>
                <select
                  id="pref-dash-preset"
                  value={uiPreferences.dashboard.activePreset}
                  onChange={(e) =>
                    applyDashboardWorkspacePreset(
                      e.target.value as
                        | 'MARKET_MONITOR'
                        | 'PORTFOLIO_MONITOR'
                        | 'FUNDAMENTAL_RESEARCH'
                        | 'QUANT_RESEARCH'
                        | 'TRADING_BACKTESTING'
                        | 'RISK_MANAGEMENT'
                    )
                  }
                  className="wt-select w-full"
                >
                  <option value="MARKET_MONITOR">Market Monitor</option>
                  <option value="PORTFOLIO_MONITOR">Portfolio Monitor</option>
                  <option value="FUNDAMENTAL_RESEARCH">Fundamental Research</option>
                  <option value="QUANT_RESEARCH">Quantitative Research</option>
                  <option value="TRADING_BACKTESTING">Trading &amp; Backtesting</option>
                  <option value="RISK_MANAGEMENT">Risk Management</option>
                </select>
              </div>
              {[
                { key: 'showMarketOverview' as const, label: 'Strip Ringkasan Pasar BEI' },
                { key: 'showPortfolioKpis' as const, label: 'KPI Portofolio & Ekuitas' },
                { key: 'showWatchlist' as const, label: 'Widget Watchlist Pantauan' },
                { key: 'showMarketBreadth' as const, label: 'Breadth Naik/Turun Pasar' },
                { key: 'showTopGainersLosers' as const, label: 'Top Gainers & Top Losers' },
                { key: 'showPortfolioAllocation' as const, label: 'Alokasi Sektor Portofolio' },
                { key: 'showRecentTransactions' as const, label: 'Transaksi Terbaru' },
                { key: 'showAiInsights' as const, label: 'Market Intelligence (AI)' },
                { key: 'showRiskSummary' as const, label: 'Ringkasan Risiko & Konsentrasi' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] cursor-pointer"
                >
                  <span className="text-[var(--wt-text)]">{item.label}</span>
                  <input
                    type="checkbox"
                    className="w-4 h-4 accent-[#2563EB] shrink-0"
                    checked={uiPreferences.dashboard[item.key]}
                    onChange={(e) =>
                      updateUiPreferences((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, [item.key]: e.target.checked },
                      }))
                    }
                  />
                </label>
              ))}
            </div>

            <div className="pt-2 border-t border-[var(--wt-border)]">
              <div className="text-[11px] font-semibold text-[var(--wt-muted)] mb-1.5 uppercase tracking-wide">
                Preferensi Grafik Harga &amp; Teknikal
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { key: 'showVolume' as const, label: 'Histogram Volume' },
                  { key: 'showGrid' as const, label: 'Garis Grid' },
                  { key: 'showCrosshair' as const, label: 'Crosshair Aktif' },
                  { key: 'showIndicators' as const, label: 'Overlay Indikator' },
                  { key: 'autoScale' as const, label: 'Auto-Scale Harga' },
                  { key: 'syncCrosshair' as const, label: 'Sinkron Crosshair' },
                ].map((c) => (
                  <label
                    key={c.key}
                    className="flex items-center justify-between gap-1.5 px-2.5 sm:px-2 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] cursor-pointer"
                  >
                    <span className="text-[11px] text-[var(--wt-text)] truncate">{c.label}</span>
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[#2563EB] shrink-0"
                      checked={uiPreferences.charts[c.key]}
                      onChange={(e) =>
                        updateUiPreferences((prev) => ({
                          ...prev,
                          charts: { ...prev.charts, [c.key]: e.target.checked },
                        }))
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        </Panel>

        {/* Panel 3: Notification Preferences */}
        <Panel>
          <SectionHeader title="3. Preferensi Notifikasi, Suara & Jam Tenang" />
          <div className="wt-panel-pad space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="flex items-center justify-between gap-2 px-2.5 py-2 min-h-[40px] sm:min-h-0 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] cursor-pointer">
                <span>Aktifkan Notifikasi</span>
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-[#2563EB] shrink-0"
                  checked={uiPreferences.notifications.enabled}
                  onChange={(e) =>
                    updateUiPreferences((prev) => ({
                      ...prev,
                      notifications: { ...prev.notifications, enabled: e.target.checked },
                    }))
                  }
                />
              </label>
              <label className="flex items-center justify-between gap-2 px-2.5 py-2 min-h-[40px] sm:min-h-0 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] cursor-pointer">
                <span>Suara Alert</span>
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-[#2563EB] shrink-0"
                  checked={uiPreferences.notifications.sound}
                  onChange={(e) =>
                    updateUiPreferences((prev) => ({
                      ...prev,
                      notifications: { ...prev.notifications, sound: e.target.checked },
                    }))
                  }
                />
              </label>
              <label className="flex items-center justify-between gap-2 px-2.5 py-2 min-h-[40px] sm:min-h-0 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] cursor-pointer">
                <span>Desktop Browser ({notifPerm})</span>
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-[#2563EB] shrink-0"
                  checked={uiPreferences.notifications.desktop}
                  onChange={(e) => handleDesktopPermissionToggle(e.target.checked)}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: 'priceAlerts' as const, label: 'Harga & Pasar' },
                { key: 'portfolioAlerts' as const, label: 'Risiko Portofolio' },
                { key: 'technicalAlerts' as const, label: 'Sinyal Teknikal' },
                { key: 'fundamentalAlerts' as const, label: 'Fundamental' },
                { key: 'dividendAlerts' as const, label: 'Dividen BEI' },
                { key: 'backtestAlerts' as const, label: 'Backtest Selesai' },
                { key: 'systemAlerts' as const, label: 'Kesehatan Sistem' },
              ].map((cat) => (
                <label
                  key={cat.key}
                  className="flex items-center justify-between gap-1.5 px-2.5 sm:px-2 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded border border-[var(--wt-border)] bg-[var(--wt-elevated)] cursor-pointer"
                >
                  <span className="text-[11px]">{cat.label}</span>
                  <input
                    type="checkbox"
                    className="w-4 h-4 accent-[#2563EB] shrink-0"
                    checked={uiPreferences.notifications[cat.key]}
                    onChange={(e) =>
                      updateUiPreferences((prev) => ({
                        ...prev,
                        notifications: { ...prev.notifications, [cat.key]: e.target.checked },
                      }))
                    }
                  />
                </label>
              ))}
            </div>

            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-[#2563EB] shrink-0"
                  checked={uiPreferences.notifications.quietHoursEnabled}
                  onChange={(e) =>
                    updateUiPreferences((prev) => ({
                      ...prev,
                      notifications: { ...prev.notifications, quietHoursEnabled: e.target.checked },
                    }))
                  }
                />
                <span className="font-medium">Aktifkan Jam Tenang (Quiet Hours)</span>
              </label>
              <div className="flex items-center gap-2 font-mono">
                <input
                  type="time"
                  aria-label="Jam tenang mulai"
                  value={uiPreferences.notifications.quietHoursStart}
                  onChange={(e) =>
                    updateUiPreferences((prev) => ({
                      ...prev,
                      notifications: { ...prev.notifications, quietHoursStart: e.target.value },
                    }))
                  }
                  className="wt-input !h-7 w-24"
                />
                <span className="text-[var(--wt-muted)]">—</span>
                <input
                  type="time"
                  aria-label="Jam tenang selesai"
                  value={uiPreferences.notifications.quietHoursEnd}
                  onChange={(e) =>
                    updateUiPreferences((prev) => ({
                      ...prev,
                      notifications: { ...prev.notifications, quietHoursEnd: e.target.value },
                    }))
                  }
                  className="wt-input !h-7 w-24"
                />
              </div>
            </div>
            <p className="text-[10.5px] text-[var(--wt-muted)] leading-relaxed">
              WebSocket mengirim peringatan real-time saat terminal terbuka. Service Worker menangani fokus rute saat notifikasi desktop diklik (push background saat browser tertutup penuh memerlukan integrasi Web Push VAPID server).
            </p>
          </div>
        </Panel>

        {/* Panel 4: Accounting, Broker Fees & Risk Thresholds */}
        <Panel>
          <SectionHeader title="4. Preferensi Akuntansi, Biaya Sekuritas & Batas Risiko" />
          <form onSubmit={handleSave} className="wt-panel-pad space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="set-cb" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Metode Cost Basis Default
                </label>
                <select
                  id="set-cb"
                  value={form.costBasisMethod}
                  onChange={(e) => setForm({ ...form, costBasisMethod: e.target.value as CostBasisMethod })}
                  className="wt-select w-full"
                >
                  <option value="AVG_COST">Weighted Average Cost</option>
                  <option value="FIFO">FIFO (First-In First-Out)</option>
                </select>
              </div>
              <div>
                <label htmlFor="set-theme" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Tema Tampilan
                </label>
                <button
                  id="set-theme"
                  type="button"
                  onClick={toggleTheme}
                  className="wt-btn-secondary w-full !justify-start"
                >
                  Saat ini: {theme === 'dark' ? 'Dark Mode Institusional' : 'Light Mode Presisi'} (Klik ubah)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="set-bfee" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Default Fee Beli (%)
                </label>
                <input
                  id="set-bfee"
                  type="number"
                  step="0.01"
                  value={(form.defaultBuyFeePct * 100).toFixed(2)}
                  onChange={(e) => setForm({ ...form, defaultBuyFeePct: Number(e.target.value) / 100 })}
                  className="wt-input w-full font-mono"
                />
              </div>
              <div>
                <label htmlFor="set-sfee" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Default Fee Jual (%)
                </label>
                <input
                  id="set-sfee"
                  type="number"
                  step="0.01"
                  value={(form.defaultSellFeePct * 100).toFixed(2)}
                  onChange={(e) => setForm({ ...form, defaultSellFeePct: Number(e.target.value) / 100 })}
                  className="wt-input w-full font-mono"
                />
              </div>
              <div>
                <label htmlFor="set-dtax" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Pajak Dividen (%)
                </label>
                <input
                  id="set-dtax"
                  type="number"
                  step="0.5"
                  value={(form.dividendTaxPct * 100).toFixed(1)}
                  onChange={(e) => setForm({ ...form, dividendTaxPct: Number(e.target.value) / 100 })}
                  className="wt-input w-full font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <div>
                <label htmlFor="set-rvol" className="block text-[11px] text-[var(--wt-muted)] mb-1">Maks Volatilitas %</label>
                <input id="set-rvol" type="number" value={form.riskMaxVolatilityPct} onChange={(e) => setForm({ ...form, riskMaxVolatilityPct: Number(e.target.value) })} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="set-rstk" className="block text-[11px] text-[var(--wt-muted)] mb-1">Maks Saham %</label>
                <input id="set-rstk" type="number" value={form.riskMaxSingleStockPct} onChange={(e) => setForm({ ...form, riskMaxSingleStockPct: Number(e.target.value) })} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="set-rsec" className="block text-[11px] text-[var(--wt-muted)] mb-1">Maks Sektor %</label>
                <input id="set-rsec" type="number" value={form.riskMaxSectorPct} onChange={(e) => setForm({ ...form, riskMaxSectorPct: Number(e.target.value) })} className="wt-input w-full font-mono" />
              </div>
              <div>
                <label htmlFor="set-rdd" className="block text-[11px] text-[var(--wt-muted)] mb-1">Maks Drawdown %</label>
                <input id="set-rdd" type="number" value={form.riskMaxDrawdownPct} onChange={(e) => setForm({ ...form, riskMaxDrawdownPct: Number(e.target.value) })} className="wt-input w-full font-mono" />
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--wt-border)] flex flex-wrap items-center justify-between gap-2">
              <button type="submit" className="wt-btn-primary">
                Simpan Pengaturan Akuntansi
              </button>
              <button type="button" onClick={handleBackupDownload} className="wt-btn-secondary">
                <Download className="w-3.5 h-3.5" />
                <span>Ekspor Backup JSON</span>
              </button>
            </div>
          </form>
        </Panel>
      </div>

      <Panel>
        <SectionHeader
          title="5. Aplikasi Desktop, Manajemen Versi & Auto-Update (GitHub Releases)"
          meta={[`v${appVersion}`, isDesktop ? 'Electron Desktop' : 'Web Mode']}
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  openUpdateCenter('updates');
                  if (isDesktop) void checkForUpdates();
                }}
                className="wt-btn-primary !h-7.5 !px-2.5 text-[11px]"
                data-testid="settings-check-updates-btn"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Check for Updates</span>
              </button>
              <button
                type="button"
                onClick={() => openUpdateCenter('about')}
                className="wt-btn-secondary !h-7.5 !px-2.5 text-[11px]"
              >
                About Application
              </button>
            </div>
          }
        />
        <div className="wt-panel-pad grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
            <div className="text-[10.5px] text-[var(--wt-muted)]">Aplikasi &amp; Versi Aktif</div>
            <div className="font-mono tabular-nums font-semibold text-[var(--wt-text)] mt-0.5" data-testid="settings-app-version">
              {appInfo?.appName || 'WealthRio'} v{appVersion}
            </div>
            <div className="text-[10.5px] text-[var(--wt-muted)] mt-0.5">
              Created by Rio Pratama · {isDesktop ? `Electron ${appInfo?.electronVersion || ''}`.trim() : 'Web Browser'}
            </div>
          </div>
          <div className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
            <div className="text-[10.5px] text-[var(--wt-muted)]">Versi Terbaru (GitHub)</div>
            <div className="font-mono tabular-nums font-semibold text-[var(--wt-blue)] mt-0.5">
              v{updateState.latestVersion || appVersion}
            </div>
            <div className="text-[10.5px] text-[var(--wt-muted)] mt-0.5 truncate">
              Build: {appInfo?.buildNumber || updateState.buildNumber}
            </div>
          </div>
          <div className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
            <div className="text-[10.5px] text-[var(--wt-muted)]">Status Pembaruan</div>
            <div className="font-semibold text-[var(--wt-text)] mt-0.5 uppercase text-[11px] font-mono">
              {updateState.status}
            </div>
            <div className="text-[10.5px] text-[var(--wt-muted)] mt-0.5 line-clamp-1">
              {updateState.message}
            </div>
          </div>
          <div className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)]">
            <div className="text-[10.5px] text-[var(--wt-muted)]">Direktori Data Lokal</div>
            <div className="font-mono text-[10.5px] text-[var(--wt-text)] mt-0.5 break-all">
              {appInfo?.dataDir || '.data (Server Workspace)'}
            </div>
            <div className="text-[10.5px] text-[var(--wt-muted)] mt-0.5">
              Dipertahankan otomatis saat update
            </div>
          </div>
        </div>
      </Panel>

      <Panel>
        <SectionHeader title="Dokumentasi Arsitektur, Rumus & Integritas Data" />
        <div className="wt-panel-pad grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[var(--wt-muted)] leading-relaxed">
          <div>
            <strong className="text-[var(--wt-text)]">1. Rekonsiliasi Portofolio:</strong> Seluruh posisi kepemilikan, modal pokok (AVG_COST &amp; FIFO), saldo kas RDN, dan Realized P/L dihitung ulang secara deterministik dari ledger transaksi dengan validasi anti-oversell dan aturan 1 lot = 100 lembar BEI.
          </div>
          <div>
            <strong className="text-[var(--wt-text)]">2. Isolasi Workspace &amp; Keamanan:</strong> Preferensi tampilan, layout dasbor, grafik, portofolio, dan histori alert diisolasi per profil user tanpa menyimpan kunci API rahasia di browser.
          </div>
          <div>
            <strong className="text-[var(--wt-text)]">3. Metodologi Risiko &amp; Kuantitatif:</strong> Sharpe &amp; Sortino menggunakan acuan suku bunga bebas risiko (default 6.0% BI Rate), VaR/CVaR berbasis distribusi historis, dan backtesting Python dengan simulasi biaya transaksi BEI serta bootstrap Monte Carlo.
          </div>
          <div>
            <strong className="text-[var(--wt-text)]">4. Kamus Rumus &amp; Kesehatan Sistem:</strong>{' '}
            Lihat transparansi kelengkapan data, definisi formula lengkap, dan status subsistem di{' '}
            <Link to="/data-center" className="text-[var(--wt-blue)] hover:underline font-medium">
              Pusat Operasi Data &amp; Metodologi →
            </Link>
          </div>
        </div>
      </Panel>
    </div>
  );
}
