import React, { useState } from 'react';
import { Sparkles, Copy, Download, ShieldAlert, CheckCircle2, History } from 'lucide-react';
import {
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
} from '../ui/TerminalPrimitives.tsx';
import type { SavedSmartMoneyReportItem, StructuredResearchReport } from './smartMoneyTypes.ts';

interface SmartMoneyResearchTabProps {
  symbol: string;
  availableSymbols: Array<{ symbol: string; name: string }>;
  onSelectSymbol: (sym: string) => void;
  report: StructuredResearchReport | null;
  savedReports: SavedSmartMoneyReportItem[];
  generating: boolean;
  onGenerateReport: (symbol: string, userFocus?: string) => Promise<void>;
  onSelectSavedReport: (r: StructuredResearchReport) => void;
  onNotify: (type: 'info' | 'success' | 'error', msg: string) => void;
}

export function SmartMoneyResearchTab({
  symbol,
  availableSymbols,
  onSelectSymbol,
  report,
  savedReports,
  generating,
  onGenerateReport,
  onSelectSavedReport,
  onNotify,
}: SmartMoneyResearchTabProps) {
  const [userFocus, setUserFocus] = useState('');
  const [activeLevel, setActiveLevel] = useState<number>(0); // 0 = Semua 5 Level (22 Bagian)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onGenerateReport(symbol, userFocus.trim() || undefined);
  };

  const handleCopyMarkdown = async () => {
    if (!report?.markdownContent) return;
    try {
      await navigator.clipboard.writeText(report.markdownContent);
      onNotify('success', `Laporan 5-Level ${report.symbol} berhasil disalin ke clipboard (Markdown).`);
    } catch {
      onNotify('error', 'Browser memblokir akses clipboard.');
    }
  };

  const handleExportJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WealthRio_SmartMoney_Research_${report.symbol}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const visibleSections = report
    ? activeLevel === 0
      ? report.sections
      : report.sections.filter((s) => s.level === activeLevel)
    : [];

  return (
    <div className="space-y-3 min-w-0">
      {/* Research Generator Controls */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="Komite Riset Strategis AI — Kerangka 5-Level (22 Bagian) & Opsi A–E"
          meta={['WHAT → WHY → SO WHAT → WHAT NEXT', 'Angka murni dari Python Engine']}
        />
        <form onSubmit={handleSubmit} className="wt-panel-pad space-y-2.5 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
            <div className="lg:col-span-3">
              <label htmlFor="sm-res-sym" className="block text-[10px] font-semibold uppercase text-[var(--wt-muted)] mb-1">
                Emiten BEI
              </label>
              <select
                id="sm-res-sym"
                value={symbol}
                onChange={(e) => onSelectSymbol(e.target.value)}
                className="wt-select w-full !h-8 font-mono font-semibold"
              >
                {availableSymbols.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} — {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-6">
              <label htmlFor="sm-res-focus" className="block text-[10px] font-semibold uppercase text-[var(--wt-muted)] mb-1">
                Fokus Riset / Hipotesis Investor (Opsional, otomatis disanitasi)
              </label>
              <input
                id="sm-res-focus"
                type="text"
                maxLength={300}
                value={userFocus}
                onChange={(e) => setUserFocus(e.target.value)}
                placeholder="Contoh: Evaluasi breakout volume 20D, risiko distribusi, dan opsi masuk teraman 3-5 hari"
                className="wt-input w-full !h-8"
              />
            </div>
            <div className="lg:col-span-3 flex gap-1.5">
              <button
                type="submit"
                disabled={generating}
                className="wt-btn-primary w-full !h-8 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{generating ? 'Menyusun 22 Bagian...' : 'Susun Laporan 5-Level'}</span>
              </button>
            </div>
          </div>

          {savedReports.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--wt-border)]">
              <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--wt-muted)]">
                <History className="w-3 h-3" />
                <span>Riwayat Tersimpan:</span>
              </span>
              {savedReports.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSavedReport(item.report)}
                  className="wt-btn-secondary !h-6 !px-2 text-[10.5px] font-mono whitespace-nowrap shrink-0"
                >
                  {item.symbol} · {item.createdAt.slice(0, 10)}
                </button>
              ))}
            </div>
          )}
        </form>
      </Panel>

      {!report ? (
        <Panel className="p-6 text-center text-xs text-[var(--wt-muted)]">
          Klik <strong>&ldquo;Susun Laporan 5-Level&rdquo;</strong> untuk menghasilkan 22 bagian riset institusional terstruktur (WHAT &rarr; WHY &rarr; SO WHAT &rarr; WHAT NEXT), Matriks Opsi Strategis A&ndash;E, dan Autopsi Strategi untuk {symbol}.
        </Panel>
      ) : (
        <div className="space-y-3">
          {/* Executive Summary */}
          <Panel className="overflow-hidden" emphasis="blue">
            <SectionHeader
              title={report.executiveHeadline}
              meta={[`Model: ${report.modelUsed}`, `Dibuat: ${report.generatedAt.slice(0, 16).replace('T', ' ')}`]}
              actions={
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={handleCopyMarkdown} className="wt-btn-secondary !h-7 !px-2.5 text-[11px] whitespace-nowrap shrink-0">
                    <Copy className="w-3 h-3" />
                    <span>Salin Markdown</span>
                  </button>
                  <button type="button" onClick={handleExportJson} className="wt-btn-secondary !h-7 !px-2.5 text-[11px] whitespace-nowrap shrink-0">
                    <Download className="w-3 h-3" />
                    <span>JSON</span>
                  </button>
                </div>
              }
            />
            <MetricStrip
              columns={5}
              items={[
                { label: 'Skor Komposit', value: `${report.compositeScore.toFixed(1)}`, subValue: report.direction, tone: report.compositeScore >= 18 ? 'positive' : report.compositeScore <= -18 ? 'negative' : 'neutral' },
                { label: 'Stance Rekomendasi', value: report.actionStance, subValue: `Confidence: ${report.confidenceLevel}`, tone: 'neutral' },
                { label: 'Opsi Terpilih', value: `Opsi ${report.selectedOptionCode}`, subValue: report.strategicAlternatives.find((o) => o.code === report.selectedOptionCode)?.name ?? '', tone: 'positive' },
                { label: 'Data Quality', value: `${report.dataQualityScore.toFixed(1)}/100`, subValue: `${report.sections.length} Bagian Riset`, tone: 'neutral' },
                { label: 'Cakupan Level', value: `${report.levels.length} Level`, subValue: 'Level 1 s.d. Level 5', tone: 'neutral' },
              ]}
            />
          </Panel>

          {/* Option A-E Matrix */}
          <Panel className="overflow-hidden">
            <SectionHeader
              title="Matriks 5 Alternatif Strategis (Opsi A–E) & Strategy Selection Score"
              meta={[`Opsi Terbaik Rezim: Opsi ${report.selectedOptionCode}`]}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="wt-table-head">
                    <th className="px-3 py-2 text-left whitespace-nowrap">Opsi &amp; Strategi</th>
                    <th className="px-3 py-2 text-left whitespace-nowrap">Rezim Cocok</th>
                    <th className="px-3 py-2 text-left">Pemicu Entry</th>
                    <th className="px-3 py-2 text-left">Aturan Invalidasi</th>
                    <th className="px-3 py-2 text-left whitespace-nowrap">Sizing</th>
                    <th className="px-3 py-2 text-right whitespace-nowrap">Skor</th>
                  </tr>
                </thead>
                <tbody>
                  {report.strategicAlternatives.map((opt) => {
                    const selected = opt.code === report.selectedOptionCode;
                    return (
                      <tr
                        key={opt.code}
                        className={`wt-table-row ${selected ? 'bg-[var(--wt-blue-soft)]' : ''}`}
                      >
                        <td className="px-3 py-2.5 align-top min-w-[190px]">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-[var(--wt-text)]">Opsi {opt.code}</span>
                            {selected && <StatusTextBadge label="TERPILIH" tone="positive" />}
                          </div>
                          <div className="font-medium text-[var(--wt-text)] mt-0.5">{opt.name}</div>
                        </td>
                        <td className="px-3 py-2.5 align-top text-[11px] text-[var(--wt-muted)] min-w-[140px]">
                          {opt.suitableRegime}
                        </td>
                        <td className="px-3 py-2.5 align-top text-[11px] min-w-[200px]">
                          {opt.entryTrigger}
                        </td>
                        <td className="px-3 py-2.5 align-top text-[11px] text-[#B91C1C] dark:text-[#F87171] min-w-[180px]">
                          {opt.invalidationRule}
                        </td>
                        <td className="px-3 py-2.5 align-top text-[11px] font-mono min-w-[150px]">
                          {opt.positionSizingGuidance}
                        </td>
                        <td className="px-3 py-2.5 align-top text-right font-mono tabular-nums font-bold">
                          {opt.selectionScore}/100
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* Strategy Autopsy */}
          <Panel className="overflow-hidden">
            <SectionHeader title="Autopsi Strategi & Titik Kerapuhan Utama" />
            <div className="wt-panel-pad grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="border border-[var(--wt-border)] rounded p-2.5 space-y-1.5">
                <div className="font-semibold text-[#166534] dark:text-[#22C55E] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Pendorong Terkuat</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-[var(--wt-text)]">
                  {report.strategyAutopsy.strongestDrivers.map((d, i) => <li key={i}>{d}</li>)}
                </ul>
              </div>
              <div className="border border-[var(--wt-border)] rounded p-2.5 space-y-1.5">
                <div className="font-semibold text-[#92400E] dark:text-[#F59E0B] flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Titik Kerapuhan &amp; Keterbatasan Data</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-[var(--wt-text)]">
                  {report.strategyAutopsy.fragilityPoints.map((d, i) => <li key={i}>{d}</li>)}
                </ul>
              </div>
              <div className="border border-[var(--wt-border)] rounded p-2.5 space-y-1.5">
                <div className="font-semibold text-[#B91C1C] dark:text-[#F87171]">Kondisi False Positive Historis</div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-[var(--wt-muted)]">
                  {report.strategyAutopsy.historicalFalsePositiveConditions.map((d, i) => <li key={i}>{d}</li>)}
                </ul>
              </div>
              <div className="border border-[var(--wt-border)] rounded p-2.5 space-y-1.5">
                <div className="font-semibold text-[var(--wt-blue)]">Pemicu Monitoring Harian</div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-[var(--wt-muted)]">
                  {report.strategyAutopsy.monitoringTriggers.map((d, i) => <li key={i}>{d}</li>)}
                </ul>
              </div>
            </div>
          </Panel>

          {/* 5-Level Filter Bar + 22 Sections */}
          <Panel className="overflow-hidden">
            <SectionHeader
              title="Laporan Lengkap 5-Level / 22 Bagian (WHAT → WHY → SO WHAT → WHAT NEXT)"
              meta={[`${visibleSections.length} bagian ditampilkan`]}
              actions={
                <div className="flex flex-wrap gap-1">
                  {[
                    { id: 0, label: 'Semua (22)' },
                    { id: 1, label: 'Level 1' },
                    { id: 2, label: 'Level 2' },
                    { id: 3, label: 'Level 3' },
                    { id: 4, label: 'Level 4' },
                    { id: 5, label: 'Level 5' },
                  ].map((lv) => (
                    <button
                      key={lv.id}
                      type="button"
                      onClick={() => setActiveLevel(lv.id)}
                      className={`h-6 px-2 rounded text-[10.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        activeLevel === lv.id
                          ? 'bg-[var(--wt-blue-fill)] text-white'
                          : 'border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
                      }`}
                    >
                      {lv.label}
                    </button>
                  ))}
                </div>
              }
            />
            <div className="divide-y divide-[var(--wt-border)]">
              {visibleSections.map((sec) => {
                const tagTone =
                  sec.statusTag === 'VERIFIED'
                    ? 'positive'
                    : sec.statusTag === 'PROXY'
                      ? 'warning'
                      : sec.statusTag === 'DATA_NOT_AVAILABLE'
                        ? 'negative'
                        : 'info';
                return (
                  <div key={sec.id} className="p-3 sm:p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--wt-muted)]">
                          {sec.levelTitle}
                        </div>
                        <h3 className="font-heading text-[13px] font-semibold text-[var(--wt-text)]">
                          {sec.title}
                        </h3>
                      </div>
                      <StatusTextBadge label={sec.statusTag} tone={tagTone} />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11.5px] leading-relaxed">
                      <div className="p-2 rounded bg-[var(--wt-elevated)]/60 border border-[var(--wt-border)]">
                        <span className="font-mono text-[10px] font-bold uppercase text-[var(--wt-blue)]">WHAT · </span>
                        <span>{sec.what}</span>
                      </div>
                      <div className="p-2 rounded bg-[var(--wt-elevated)]/60 border border-[var(--wt-border)]">
                        <span className="font-mono text-[10px] font-bold uppercase text-[var(--wt-muted)]">WHY · </span>
                        <span>{sec.why}</span>
                      </div>
                      <div className="p-2 rounded bg-[var(--wt-elevated)]/60 border border-[var(--wt-border)]">
                        <span className="font-mono text-[10px] font-bold uppercase text-[#92400E] dark:text-[#F59E0B]">SO WHAT · </span>
                        <span>{sec.soWhat}</span>
                      </div>
                      <div className="p-2 rounded bg-[var(--wt-elevated)]/60 border border-[var(--wt-border)]">
                        <span className="font-mono text-[10px] font-bold uppercase text-[#166534] dark:text-[#22C55E]">WHAT NEXT · </span>
                        <span>{sec.whatNext}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
