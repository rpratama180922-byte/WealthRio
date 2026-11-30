import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  Copy,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { formatCompactIDR, formatIDR } from '../../lib/finance.ts';
import {
  exportNarrativeAsMarkdown,
  type DecisionOptionId,
  type NarrativeStage,
  type QuantDecisionOption,
  type QuantNarrativeReport,
} from '../../lib/quantNarrative.ts';
import { EChartBox, Panel, SectionHeader } from '../ui/TerminalPrimitives.tsx';

type LabModuleTab = 'STATISTICS' | 'STOCHASTIC' | 'EXPERIMENTAL' | 'MONTE_CARLO';

interface QuantNarrativePanelProps {
  report: QuantNarrativeReport;
  onJumpToTab?: (tab: LabModuleTab) => void;
}

const STAGE_TO_TAB: Record<NarrativeStage['id'], { tab: LabModuleTab; label: string }> = {
  descriptive: { tab: 'STATISTICS', label: 'Lihat Statistik & Jarque-Bera' },
  diagnostic: { tab: 'STATISTICS', label: 'Lihat OLS Beta, GARCH & Markov' },
  predictive: { tab: 'MONTE_CARLO', label: 'Lihat Proyeksi Monte Carlo & SDE' },
  prescriptive: { tab: 'MONTE_CARLO', label: 'Uji Stress & Target di Monte Carlo' },
};

function formatDelta(before: number, after: number, suffix = '%'): { text: string; tone: 'positive' | 'negative' | 'neutral' } {
  const diff = Number((after - before).toFixed(2));
  if (Math.abs(diff) < 0.01) {
    return { text: `0${suffix}`, tone: 'neutral' };
  }
  return {
    text: `${diff > 0 ? '+' : ''}${diff}${suffix}`,
    tone: diff > 0 ? 'positive' : 'negative',
  };
}

export function QuantNarrativePanel({ report, onJumpToTab }: QuantNarrativePanelProps) {
  const { createNote, notify } = useTerminal();
  const [selectedOptionId, setSelectedOptionId] = useState<DecisionOptionId>(report.recommendedOptionId);
  const [stageFilter, setStageFilter] = useState<'ALL' | NarrativeStage['id']>('ALL');
  const [copied, setCopied] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  // Sync default option when symbol or recommended posture changes
  useEffect(() => {
    setSelectedOptionId(report.recommendedOptionId);
  }, [report.symbol, report.recommendedOptionId]);

  const selectedOption: QuantDecisionOption = useMemo(() => {
    return report.options.find((opt) => opt.id === selectedOptionId) ?? report.options[0];
  }, [report.options, selectedOptionId]);

  const visibleStages = useMemo(() => {
    if (stageFilter === 'ALL') return report.stages;
    return report.stages.filter((st) => st.id === stageFilter);
  }, [report.stages, stageFilter]);

  const impactChartOption = useMemo(() => {
    const imp = selectedOption.impact;
    const categories = [
      `Bobot ${report.symbol}`,
      'Kas RDN',
      'Vol Portofolio',
      'Exp. Return',
      'Peluang Target',
      'Risiko Ruin',
    ];
    const beforeData = [
      imp.assetWeightBeforePct,
      imp.cashWeightBeforePct,
      imp.portfolioVolBeforePct,
      imp.portfolioExpReturnBeforePct,
      imp.goalProbBeforePct,
      imp.ruinRiskBeforePct,
    ];
    const afterData = [
      imp.assetWeightAfterPct,
      imp.cashWeightAfterPct,
      imp.portfolioVolAfterPct,
      imp.portfolioExpReturnAfterPct,
      imp.goalProbAfterPct,
      imp.ruinRiskAfterPct,
    ];

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        valueFormatter: (v: unknown) => `${Number(v).toFixed(1)}%`,
      },
      legend: {
        data: ['Sebelum Aksi', 'Sesudah Aksi'],
        top: 0,
      },
      grid: { left: 48, right: 16, top: 32, bottom: 38 },
      xAxis: {
        type: 'category',
        data: categories,
        axisLabel: { interval: 0, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        name: '%',
      },
      series: [
        {
          name: 'Sebelum Aksi',
          type: 'bar',
          barMaxWidth: 22,
          data: beforeData,
          itemStyle: { color: '#64748B', borderRadius: [3, 3, 0, 0] },
        },
        {
          name: 'Sesudah Aksi',
          type: 'bar',
          barMaxWidth: 22,
          data: afterData,
          itemStyle: { color: '#22D3EE', borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  }, [selectedOption, report.symbol]);

  const handleCopyMarkdown = async () => {
    const md = exportNarrativeAsMarkdown(report, selectedOption);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      notify('success', `Narasi kuantitatif ${report.symbol} disalin ke clipboard.`);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      notify('error', 'Clipboard tidak tersedia pada browser ini.');
    }
  };

  const handleSaveToJournal = async () => {
    if (savingNote) return;
    setSavingNote(true);
    try {
      const md = exportNarrativeAsMarkdown(report, selectedOption);
      await createNote({
        symbol: report.symbol,
        title: `Quant Playbook ${report.symbol}: ${selectedOption.shortActionLabel}`,
        category: 'QUANT_PLAYBOOK',
        content: md,
        tags: ['QuantLab', report.symbol, selectedOption.id, report.overallPosture],
      });
      notify('success', `Playbook ${report.symbol} tersimpan ke Jurnal Riset.`);
    } catch {
      notify('error', 'Gagal menyimpan narasi ke Jurnal Riset.');
    } finally {
      setSavingNote(false);
    }
  };

  const imp = selectedOption.impact;
  const volDelta = formatDelta(imp.portfolioVolBeforePct, imp.portfolioVolAfterPct);
  const retDelta = formatDelta(imp.portfolioExpReturnBeforePct, imp.portfolioExpReturnAfterPct);
  const goalDelta = formatDelta(imp.goalProbBeforePct, imp.goalProbAfterPct);
  const ruinDelta = formatDelta(imp.ruinRiskBeforePct, imp.ruinRiskAfterPct);
  const weightDelta = formatDelta(imp.assetWeightBeforePct, imp.assetWeightAfterPct);
  const cashDelta = formatDelta(imp.cashWeightBeforePct, imp.cashWeightAfterPct);
  const betaDelta = formatDelta(imp.portfolioBetaBefore, imp.portfolioBetaAfter, '');

  const postureTone =
    report.overallPosture === 'OFFENSIVE_ACCUMULATE'
      ? 'text-[#0D946C] dark:text-[#1FD195]'
      : report.overallPosture === 'DEFENSIVE_TRIM'
        ? 'text-[#D63C49] dark:text-[#F05A66]'
        : report.overallPosture === 'WAIT_CONFIRMATION'
          ? 'text-[#D97706] dark:text-[#E5A93B]'
          : 'text-[#0284C7] dark:text-[#22D3EE]';

  return (
    <div className="space-y-4">
      {/* Executive Verdict Panel */}
      <Panel className="overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-[#E2E7F0] dark:border-[#232A3B] flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em]">
              <span className={postureTone}>{report.postureTitle}</span>
              <span className="text-[#94A3B8]" aria-hidden="true">·</span>
              <span className="text-[#475569] dark:text-[#8C95AA]">
                {report.portfolioName}
              </span>
              <span className="text-[#94A3B8]" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#475569] dark:text-[#8C95AA]">
                NAV {formatCompactIDR(report.portfolioTotalValueIdr)}
              </span>
              <span className="text-[#94A3B8]" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#475569] dark:text-[#8C95AA]">
                Bobot {report.symbol}: {report.currentHoldingWeightPct}%
              </span>
            </div>

            <h2 className="font-heading text-[15px] sm:text-[17px] font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
              {report.executiveHeadline}
            </h2>

            <p className="text-xs sm:text-[13px] text-[#334155] dark:text-[#CBD5E1] leading-relaxed max-w-4xl">
              {report.executiveSummary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E7F0] dark:border-[#232A3B] text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F5F7FA] dark:hover:bg-[#1C2233] transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#0D946C] dark:text-[#1FD195]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Tersalin' : 'Salin Markdown'}
            </button>

            <button
              type="button"
              onClick={handleSaveToJournal}
              disabled={savingNote}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F172A] dark:bg-[#22D3EE] text-white dark:text-[#0B0D13] text-[11.5px] font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              {savingNote ? 'Menyimpan...' : 'Simpan ke Jurnal Riset'}
            </button>
          </div>
        </div>

        {/* Stage Quick Filter Bar */}
        <div className="px-4 py-2 sm:px-5 bg-[#F8FAFC] dark:bg-[#0F131E] flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#475569] dark:text-[#8C95AA]">
            Alur Narrative Intelligence (Descriptive → Diagnostic → Predictive → Prescriptive)
          </span>
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Filter Tahap Analisis Naratif">
            {(
              [
                { id: 'ALL', label: 'Semua Tahap (4)' },
                { id: 'descriptive', label: '01. Descriptive' },
                { id: 'diagnostic', label: '02. Diagnostic' },
                { id: 'predictive', label: '03. Predictive' },
                { id: 'prescriptive', label: '04. Prescriptive' },
              ] as const
            ).map((item) => {
              const active = stageFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStageFilter(item.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#1B2234] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#2F3A52]'
                      : 'text-[#475569] dark:text-[#8C95AA] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </Panel>

      {/* 4-Stage Analytical Progression */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {visibleStages.map((stage) => {
          const jump = STAGE_TO_TAB[stage.id];
          return (
            <Panel key={stage.id} className="flex flex-col justify-between overflow-hidden">
              <div>
                <div className="px-4 py-3 border-b border-[#E2E7F0] dark:border-[#232A3B] flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.07em] text-[#475569] dark:text-[#8C95AA]">
                      <span className="font-mono tabular-nums text-[#0284C7] dark:text-[#22D3EE]">
                        {stage.stepNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{stage.subtitle}</span>
                    </div>
                    <h3 className="font-heading text-[13.5px] sm:text-[14.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-0.5 leading-snug">
                      {stage.title}
                    </h3>
                  </div>
                  {onJumpToTab && (
                    <button
                      type="button"
                      onClick={() => onJumpToTab(jump.tab)}
                      className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#0284C7] dark:text-[#22D3EE] hover:underline shrink-0 cursor-pointer"
                    >
                      {jump.label}
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Stage Headline + Persuasive Prose */}
                <div className="p-4 space-y-2.5">
                  <div className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                    {stage.headline}
                  </div>
                  {stage.paragraphs.map((para, idx) => (
                    <p
                      key={idx}
                      className="text-xs text-[#334155] dark:text-[#CBD5E1] leading-relaxed"
                    >
                      {para}
                    </p>
                  ))}
                </div>
              </div>

              {/* Evidence Grid + Persuasive Takeaway */}
              <div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#E2E7F0] dark:bg-[#232A3B] border-t border-b border-[#E2E7F0] dark:border-[#232A3B]">
                  {stage.evidenceMetrics.map((m) => {
                    const mTone =
                      m.tone === 'positive'
                        ? 'text-[#0D946C] dark:text-[#1FD195]'
                        : m.tone === 'negative'
                          ? 'text-[#D63C49] dark:text-[#F05A66]'
                          : m.tone === 'warning'
                            ? 'text-[#D97706] dark:text-[#E5A93B]'
                            : 'text-[#0F172A] dark:text-[#F1F5F9]';
                    return (
                      <div key={m.label} className="px-3 py-2 bg-white dark:bg-[#141824] min-w-0">
                        <div className="text-[9.5px] font-semibold uppercase tracking-[0.05em] text-[#475569] dark:text-[#8C95AA] truncate">
                          {m.label}
                        </div>
                        <div className={`font-mono tabular-nums text-[11.5px] font-semibold mt-0.5 break-words ${mTone}`}>
                          {m.value}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#0F131E] text-[11.5px] text-[#1E293B] dark:text-[#E2E8F0] leading-relaxed">
                  <span className="font-semibold text-[#0284C7] dark:text-[#22D3EE]">Intisari: </span>
                  {stage.persuasiveTakeaway}
                </div>
              </div>
            </Panel>
          );
        })}
      </div>

      {/* Prescriptive Action Selector & Live Portfolio Impact Simulator */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title={`Pilihan Keputusan Strategis & Simulasi Dampak ke ${report.portfolioName}`}
          meta={[
            `Klik salah satu skenario aksi untuk membandingkan efek before vs after pada portofolio`,
            `Basis Nilai: ${formatIDR(report.portfolioTotalValueIdr)}`,
          ]}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E7F0] dark:divide-[#232A3B]">
          {/* Decision Option Selector List */}
          <div className="lg:col-span-5 divide-y divide-[#E2E7F0] dark:divide-[#232A3B]">
            {report.options.map((opt) => {
              const isSelected = opt.id === selectedOption.id;
              const suitTone =
                opt.suitability === 'RECOMMENDED'
                  ? 'text-[#0D946C] dark:text-[#1FD195]'
                  : opt.suitability === 'CAUTIONARY'
                    ? 'text-[#D97706] dark:text-[#E5A93B]'
                    : 'text-[#475569] dark:text-[#8C95AA]';
              const dVol = formatDelta(opt.impact.portfolioVolBeforePct, opt.impact.portfolioVolAfterPct);
              const dGoal = formatDelta(opt.impact.goalProbBeforePct, opt.impact.goalProbAfterPct);

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedOptionId(opt.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left p-3.5 sm:p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#F0F9FF] dark:bg-[#192235]'
                      : 'bg-white dark:bg-[#141824] hover:bg-[#F8FAFC] dark:hover:bg-[#191F2E]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.06em]">
                    <span className={suitTone}>{opt.suitabilityLabel}</span>
                    <span className="font-mono tabular-nums text-[#475569] dark:text-[#8C95AA]">
                      {opt.impact.tradeDirection} · {formatCompactIDR(opt.impact.estimatedTradeValueIdr)}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-heading text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                      {opt.title}
                    </span>
                    {isSelected && (
                      <span className="text-[10px] font-mono font-semibold text-[#0284C7] dark:text-[#22D3EE] shrink-0">
                        AKTIF
                      </span>
                    )}
                  </div>

                  <p className="mt-1.5 text-[11.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    {opt.rationale}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-mono tabular-nums">
                    <span className="text-[#475569] dark:text-[#8C95AA]">
                      Bobot {report.symbol}:{' '}
                      <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                        {opt.impact.assetWeightBeforePct}% → {opt.impact.assetWeightAfterPct}%
                      </strong>
                    </span>
                    <span className="text-[#475569] dark:text-[#8C95AA]">
                      ΔVol:{' '}
                      <strong
                        className={
                          dVol.tone === 'negative'
                            ? 'text-[#0D946C] dark:text-[#1FD195]'
                            : dVol.tone === 'positive'
                              ? 'text-[#D97706] dark:text-[#E5A93B]'
                              : 'text-[#0F172A] dark:text-[#F1F5F9]'
                        }
                      >
                        {dVol.text}
                      </strong>
                    </span>
                    <span className="text-[#475569] dark:text-[#8C95AA]">
                      ΔGoal:{' '}
                      <strong
                        className={
                          dGoal.tone === 'positive'
                            ? 'text-[#0D946C] dark:text-[#1FD195]'
                            : dGoal.tone === 'negative'
                              ? 'text-[#D63C49] dark:text-[#F05A66]'
                              : 'text-[#0F172A] dark:text-[#F1F5F9]'
                        }
                      >
                        {dGoal.text}
                      </strong>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Side: Detailed Before vs After Impact Matrix + ECharts Bar + Execution Playbook */}
          <div className="lg:col-span-7 p-4 space-y-4 bg-white dark:bg-[#141824]">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#E2E7F0] dark:border-[#232A3B]">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#0284C7] dark:text-[#22D3EE]">
                  Simulasi Dampak Portofolio · Skenario Terpilih
                </div>
                <h3 className="font-heading text-[14.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                  {selectedOption.title}
                </h3>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-[10px] uppercase tracking-[0.05em] text-[#475569] dark:text-[#8C95AA]">
                  Estimasi Nilai Eksekusi ({imp.tradeDirection})
                </div>
                <div className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatIDR(imp.estimatedTradeValueIdr)}
                </div>
              </div>
            </div>

            {/* Before vs After Impact Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA] text-left">
                    <th className="py-2 pr-2 font-semibold">Metrik Dampak Portofolio</th>
                    <th className="py-2 pr-2 text-right font-semibold">Sebelum</th>
                    <th className="py-2 pr-2 text-right font-semibold">Sesudah</th>
                    <th className="py-2 text-right font-semibold">Perubahan</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums divide-y divide-[#E2E7F0]/70 dark:divide-[#232A3B]/70">
                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Bobot {report.symbol} dalam Portofolio
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">
                      {imp.assetWeightBeforePct}%
                    </td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {imp.assetWeightAfterPct}%
                    </td>
                    <td className="py-2 text-right font-semibold text-[#0284C7] dark:text-[#22D3EE]">
                      {weightDelta.text}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Penyangga Kas RDN / Likuiditas
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">
                      {imp.cashWeightBeforePct}%
                    </td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {imp.cashWeightAfterPct}%
                    </td>
                    <td className="py-2 text-right font-semibold text-[#475569] dark:text-[#CBD5E1]">
                      {cashDelta.text}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Volatilitas Portofolio (Annualized)
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">
                      {imp.portfolioVolBeforePct}%
                    </td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {imp.portfolioVolAfterPct}%
                    </td>
                    <td
                      className={`py-2 text-right font-semibold ${
                        volDelta.tone === 'negative'
                          ? 'text-[#0D946C] dark:text-[#1FD195]'
                          : volDelta.tone === 'positive'
                            ? 'text-[#D97706] dark:text-[#E5A93B]'
                            : 'text-[#475569] dark:text-[#8C95AA]'
                      }`}
                    >
                      {volDelta.text}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Beta Portofolio vs IHSG
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">
                      {imp.portfolioBetaBefore}
                    </td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {imp.portfolioBetaAfter}
                    </td>
                    <td className="py-2 text-right font-semibold text-[#475569] dark:text-[#CBD5E1]">
                      {betaDelta.text}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Expected Return Portofolio (p.a.)
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">
                      {imp.portfolioExpReturnBeforePct}%
                    </td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {imp.portfolioExpReturnAfterPct}%
                    </td>
                    <td
                      className={`py-2 text-right font-semibold ${
                        retDelta.tone === 'positive'
                          ? 'text-[#0D946C] dark:text-[#1FD195]'
                          : retDelta.tone === 'negative'
                            ? 'text-[#D63C49] dark:text-[#F05A66]'
                            : 'text-[#475569] dark:text-[#8C95AA]'
                      }`}
                    >
                      {retDelta.text}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Probabilitas Capai Target Kekayaan
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">
                      {imp.goalProbBeforePct}%
                    </td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {imp.goalProbAfterPct}%
                    </td>
                    <td
                      className={`py-2 text-right font-semibold ${
                        goalDelta.tone === 'positive'
                          ? 'text-[#0D946C] dark:text-[#1FD195]'
                          : goalDelta.tone === 'negative'
                            ? 'text-[#D63C49] dark:text-[#F05A66]'
                            : 'text-[#475569] dark:text-[#8C95AA]'
                      }`}
                    >
                      {goalDelta.text}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Risiko Ruin / Drawdown Ekstrem
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">
                      {imp.ruinRiskBeforePct}%
                    </td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {imp.ruinRiskAfterPct}%
                    </td>
                    <td
                      className={`py-2 text-right font-semibold ${
                        ruinDelta.tone === 'negative'
                          ? 'text-[#0D946C] dark:text-[#1FD195]'
                          : ruinDelta.tone === 'positive'
                            ? 'text-[#D63C49] dark:text-[#F05A66]'
                            : 'text-[#475569] dark:text-[#8C95AA]'
                      }`}
                    >
                      {ruinDelta.text}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Visual Before vs After Chart */}
            <div className="pt-1">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#475569] dark:text-[#8C95AA] mb-1.5">
                Perbandingan Visual Profil Portofolio (Sebelum vs Sesudah Eksekusi)
              </div>
              <EChartBox
                option={impactChartOption}
                height={220}
                fullscreenTitle={`Dampak Portofolio — ${selectedOption.shortActionLabel}`}
              />
            </div>

            {/* Execution Playbook & Trade-Off */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-[#E2E7F0] dark:bg-[#232A3B] border border-[#E2E7F0] dark:border-[#232A3B] rounded-lg overflow-hidden">
              <div className="p-3 bg-[#F8FAFC] dark:bg-[#0F131E] space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#0D946C] dark:text-[#1FD195]">
                  <TrendingUp className="w-3.5 h-3.5" />
                  Rencana Eksekusi Praktis
                </div>
                <p className="text-[11.5px] text-[#1E293B] dark:text-[#E2E8F0] leading-relaxed">
                  {selectedOption.executionPlan}
                </p>
              </div>
              <div className="p-3 bg-[#F8FAFC] dark:bg-[#0F131E] space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D97706] dark:text-[#E5A93B]">
                  <TrendingDown className="w-3.5 h-3.5" />
                  Trade-Off &amp; Risiko Pilihan Ini
                </div>
                <p className="text-[11.5px] text-[#1E293B] dark:text-[#E2E8F0] leading-relaxed">
                  {selectedOption.riskTradeOff}
                </p>
              </div>
            </div>
          </div>
        </div>
      </Panel>

      {/* Provenance Boundary Disclaimer */}
      <div className="px-1 text-[11px] text-[#475569] dark:text-[#8C95AA] leading-relaxed">
        {report.provenanceDisclaimer}
      </div>
    </div>
  );
}
