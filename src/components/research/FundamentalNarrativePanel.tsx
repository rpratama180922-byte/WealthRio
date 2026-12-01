import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Building2,
  Check,
  Copy,
  Landmark,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { formatCompactIDR, formatIDR } from '../../lib/finance.ts';
import {
  exportFundamentalNarrativeAsMarkdown,
  type FundamentalDecisionOption,
  type FundamentalDecisionOptionId,
  type FundamentalNarrativeReport,
  type FundamentalNarrativeStage,
} from '../../lib/fundamentalNarrative.ts';
import { EChartBox, Panel, SectionHeader } from '../ui/TerminalPrimitives.tsx';

interface FundamentalNarrativePanelProps {
  report: FundamentalNarrativeReport;
}

function formatDelta(
  before: number,
  after: number,
  suffix = '%',
  decimals = 2
): { text: string; tone: 'positive' | 'negative' | 'neutral' } {
  const diff = Number((after - before).toFixed(decimals));
  if (Math.abs(diff) < 0.01) {
    return { text: `0${suffix}`, tone: 'neutral' };
  }
  return {
    text: `${diff > 0 ? '+' : ''}${diff}${suffix}`,
    tone: diff > 0 ? 'positive' : 'negative',
  };
}

export function FundamentalNarrativePanel({ report }: FundamentalNarrativePanelProps) {
  const { createNote, notify } = useTerminal();
  const [selectedOptionId, setSelectedOptionId] = useState<FundamentalDecisionOptionId>(
    report.recommendedOptionId
  );
  const [stageFilter, setStageFilter] = useState<'ALL' | FundamentalNarrativeStage['id']>('ALL');
  const [copied, setCopied] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    setSelectedOptionId(report.recommendedOptionId);
  }, [report.symbol, report.recommendedOptionId]);

  const selectedOption: FundamentalDecisionOption = useMemo(() => {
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
      `Sektor`,
      'Kas RDN',
      'Div. Yield',
      'ROE Tertimbang',
      'Potensi Upside',
    ];
    const beforeData = [
      imp.assetWeightBeforePct,
      imp.sectorWeightBeforePct,
      imp.cashWeightBeforePct,
      imp.portfolioDivYieldBeforePct,
      imp.portfolioWeightedRoeBeforePct,
      imp.portfolioUpsideBeforePct,
    ];
    const afterData = [
      imp.assetWeightAfterPct,
      imp.sectorWeightAfterPct,
      imp.cashWeightAfterPct,
      imp.portfolioDivYieldAfterPct,
      imp.portfolioWeightedRoeAfterPct,
      imp.portfolioUpsideAfterPct,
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
          itemStyle: { color: '#6C7CFF', borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  }, [selectedOption, report.symbol]);

  const handleCopyMarkdown = async () => {
    const md = exportFundamentalNarrativeAsMarkdown(report, selectedOption);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      notify('success', `Narasi fundamental & valuasi ${report.symbol} disalin ke clipboard.`);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      notify('error', 'Clipboard tidak tersedia pada browser ini.');
    }
  };

  const handleSaveToJournal = async () => {
    if (savingNote) return;
    setSavingNote(true);
    try {
      const md = exportFundamentalNarrativeAsMarkdown(report, selectedOption);
      await createNote({
        symbol: report.symbol,
        title: `Fundamental & Valuasi ${report.symbol}: ${report.verdictShort} (${selectedOption.shortActionLabel})`,
        category: 'FUNDAMENTAL_VALUATION',
        content: md,
        tags: ['Fundamental', 'DCF', 'DDM', report.symbol, report.verdict],
      });
      notify('success', `Analisis naratif ${report.symbol} tersimpan ke Jurnal Riset.`);
    } catch {
      notify('error', 'Gagal menyimpan analisis ke Jurnal Riset.');
    } finally {
      setSavingNote(false);
    }
  };

  const verdictTone =
    report.verdict === 'STRONG_BUY' || report.verdict === 'BUY'
      ? 'text-[#0D946C] dark:text-[#1FD195]'
      : report.verdict === 'SELL' || report.verdict === 'TRIM_SELL'
        ? 'text-[#D63C49] dark:text-[#F05A66]'
        : 'text-[#D97706] dark:text-[#E5A93B]';

  const imp = selectedOption.impact;
  const weightDelta = formatDelta(imp.assetWeightBeforePct, imp.assetWeightAfterPct, '%', 1);
  const sectorDelta = formatDelta(imp.sectorWeightBeforePct, imp.sectorWeightAfterPct, '%', 1);
  const cashDelta = formatDelta(imp.cashWeightBeforePct, imp.cashWeightAfterPct, '%', 1);
  const betaDelta = formatDelta(imp.portfolioBetaBefore, imp.portfolioBetaAfter, '', 2);
  const divDelta = formatDelta(imp.portfolioDivYieldBeforePct, imp.portfolioDivYieldAfterPct, '%', 2);
  const roeDelta = formatDelta(imp.portfolioWeightedRoeBeforePct, imp.portfolioWeightedRoeAfterPct, '%', 1);
  const upsideDelta = formatDelta(imp.portfolioUpsideBeforePct, imp.portfolioUpsideAfterPct, '%', 1);

  return (
    <div className="space-y-4" data-testid="fundamental-narrative-panel">
      {/* 1. Executive Verdict & Valuation Synthesis Banner */}
      <Panel className="overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-[#E2E7F0] dark:border-[#232A3B] flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em]">
              <span className={verdictTone}>{report.verdictLabel}</span>
              <span className="text-[#94A3B8]" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                Skor Keyakinan {report.convictionScore}/100
              </span>
              <span className="text-[#94A3B8]" aria-hidden="true">·</span>
              <span className="text-[#475569] dark:text-[#8C95AA]">{report.portfolioName}</span>
              <span className="text-[#94A3B8]" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#475569] dark:text-[#8C95AA]">
                NAV {formatCompactIDR(report.portfolioTotalValueIdr)} (Bobot {report.symbol}: {report.currentHoldingWeightPct}%)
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

        {/* 4-Pillar Diagnostic Grid (Laba Rugi, Neraca, Arus Kas, Valuasi DCF & DDM) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px bg-[#E2E7F0] dark:bg-[#232A3B] border-b border-[#E2E7F0] dark:border-[#232A3B]">
          {report.pillars.map((p) => {
            const pTone =
              p.tone === 'positive'
                ? 'text-[#0D946C] dark:text-[#1FD195]'
                : p.tone === 'negative'
                  ? 'text-[#D63C49] dark:text-[#F05A66]'
                  : p.tone === 'warning'
                    ? 'text-[#D97706] dark:text-[#E5A93B]'
                    : 'text-[#0F172A] dark:text-[#F1F5F9]';
            return (
              <div key={p.id} className="p-3.5 bg-white dark:bg-[#141824] space-y-1">
                <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.06em]">
                  <span className="text-[#475569] dark:text-[#8C95AA]">{p.title}</span>
                  <span className={pTone}>{p.statusLabel}</span>
                </div>
                <div className="font-mono tabular-nums text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {p.headlineMetric}
                </div>
                <div className="font-mono tabular-nums text-[10.5px] text-[#475569] dark:text-[#8C95AA]">
                  {p.subMetrics}
                </div>
                <p className="text-[11px] text-[#334155] dark:text-[#CBD5E1] leading-relaxed pt-0.5">
                  {p.interpretation}
                </p>
              </div>
            );
          })}
        </div>

        {/* Dual Corporate Finance vs Business Operations Impact Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-px bg-[#E2E7F0] dark:bg-[#232A3B] border-b border-[#E2E7F0] dark:border-[#232A3B]">
          {[
            { data: report.companyFinancialImpact, icon: Landmark },
            { data: report.companyBusinessImpact, icon: Building2 },
          ].map(({ data, icon: Icon }) => {
            const cTone =
              data.tone === 'positive'
                ? 'text-[#0D946C] dark:text-[#1FD195]'
                : data.tone === 'negative'
                  ? 'text-[#D63C49] dark:text-[#F05A66]'
                  : 'text-[#D97706] dark:text-[#E5A93B]';
            return (
              <div key={data.title} className="p-4 bg-white dark:bg-[#141824] space-y-2">
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 shrink-0 ${cTone}`} />
                  <h3 className="font-heading text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {data.title}
                  </h3>
                </div>
                <p className="text-xs text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                  {data.summary}
                </p>
                <ul className="space-y-1 text-[11.5px] text-[#475569] dark:text-[#94A3B8]">
                  {data.bullets.map((b, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <span className="text-[#4F5FEF] dark:text-[#6C7CFF] font-bold mt-0.5">•</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        {/* Stage Filter Bar */}
        <div className="px-4 py-2 sm:px-5 bg-[#F8FAFC] dark:bg-[#0F131E] flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#475569] dark:text-[#8C95AA]">
            Alur Narrative Analysis Laporan Keuangan & Valuasi (Descriptive → Diagnostic → Predictive → Prescriptive)
          </span>
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Filter Tahap Analisis Fundamental">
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

      {/* 2. 4-Stage Analytical Progression Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {visibleStages.map((stage) => (
          <Panel key={stage.id} className="flex flex-col justify-between overflow-hidden">
            <div>
              <div className="px-4 py-3 border-b border-[#E2E7F0] dark:border-[#232A3B]">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.07em] text-[#475569] dark:text-[#8C95AA]">
                  <span className="font-mono tabular-nums text-[#4F5FEF] dark:text-[#6C7CFF]">
                    {stage.stepNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{stage.subtitle}</span>
                </div>
                <h3 className="font-heading text-[13.5px] sm:text-[14.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-0.5 leading-snug">
                  {stage.title}
                </h3>
              </div>

              <div className="p-4 space-y-2.5">
                <div className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                  {stage.headline}
                </div>
                {stage.paragraphs.map((para, idx) => (
                  <p key={idx} className="text-xs text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                    {para.replace(/\*\*/g, '')}
                  </p>
                ))}
              </div>
            </div>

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
                <span className="font-semibold text-[#4F5FEF] dark:text-[#6C7CFF]">Intisari: </span>
                {stage.persuasiveTakeaway}
              </div>
            </div>
          </Panel>
        ))}
      </div>

      {/* 3. Interactive Strategic Choices & Portfolio Impact Simulator */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title={`Pilihan Keputusan Investasi (Beli / Hold / Jual) & Dampak ke ${report.portfolioName}`}
          meta={[
            'Pilih salah satu opsi aksi untuk membandingkan efek before vs after pada portofolio Anda',
            `Basis NAV: ${formatIDR(report.portfolioTotalValueIdr)}`,
          ]}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E7F0] dark:divide-[#232A3B]">
          {/* Decision Option Selector */}
          <div className="lg:col-span-5 divide-y divide-[#E2E7F0] dark:divide-[#232A3B]">
            {report.options.map((opt) => {
              const isSelected = opt.id === selectedOption.id;
              const suitTone =
                opt.suitability === 'RECOMMENDED'
                  ? 'text-[#0D946C] dark:text-[#1FD195]'
                  : opt.suitability === 'CAUTIONARY'
                    ? 'text-[#D97706] dark:text-[#E5A93B]'
                    : 'text-[#475569] dark:text-[#8C95AA]';
              const dUp = formatDelta(opt.impact.portfolioUpsideBeforePct, opt.impact.portfolioUpsideAfterPct, '%', 1);
              const dDiv = formatDelta(opt.impact.portfolioDivYieldBeforePct, opt.impact.portfolioDivYieldAfterPct, '%', 2);

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedOptionId(opt.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left p-3.5 sm:p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#F0F4FF] dark:bg-[#192038]'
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
                      <span className="text-[10px] font-mono font-semibold text-[#4F5FEF] dark:text-[#6C7CFF] shrink-0">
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
                      ΔUpside:{' '}
                      <strong
                        className={
                          dUp.tone === 'positive'
                            ? 'text-[#0D946C] dark:text-[#1FD195]'
                            : dUp.tone === 'negative'
                              ? 'text-[#D63C49] dark:text-[#F05A66]'
                              : 'text-[#0F172A] dark:text-[#F1F5F9]'
                        }
                      >
                        {dUp.text}
                      </strong>
                    </span>
                    <span className="text-[#475569] dark:text-[#8C95AA]">
                      ΔYield:{' '}
                      <strong
                        className={
                          dDiv.tone === 'positive'
                            ? 'text-[#0D946C] dark:text-[#1FD195]'
                            : dDiv.tone === 'negative'
                              ? 'text-[#D97706] dark:text-[#E5A93B]'
                              : 'text-[#0F172A] dark:text-[#F1F5F9]'
                        }
                      >
                        {dDiv.text}
                      </strong>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Panel: Before vs After Impact Table + ECharts Visual + Playbook */}
          <div className="lg:col-span-7 p-4 space-y-4 bg-white dark:bg-[#141824]">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#E2E7F0] dark:border-[#232A3B]">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#4F5FEF] dark:text-[#6C7CFF]">
                  Simulasi Dampak Portofolio · Profil Konsentrasi: {imp.concentrationRiskLabel}
                </div>
                <h3 className="font-heading text-[14.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                  {selectedOption.title}
                </h3>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-[10px] uppercase tracking-[0.05em] text-[#475569] dark:text-[#8C95AA]">
                  Estimasi Transaksi ({imp.tradeDirection})
                </div>
                <div className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatIDR(imp.estimatedTradeValueIdr)}
                </div>
              </div>
            </div>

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
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">{imp.assetWeightBeforePct}%</td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{imp.assetWeightAfterPct}%</td>
                    <td className="py-2 text-right font-semibold text-[#4F5FEF] dark:text-[#6C7CFF]">{weightDelta.text}</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Eksposur Sektor ({report.sectorName})
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">{imp.sectorWeightBeforePct}%</td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{imp.sectorWeightAfterPct}%</td>
                    <td className="py-2 text-right font-semibold text-[#475569] dark:text-[#CBD5E1]">{sectorDelta.text}</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Penyangga Kas RDN / Likuiditas
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">{imp.cashWeightBeforePct}%</td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{imp.cashWeightAfterPct}%</td>
                    <td className="py-2 text-right font-semibold text-[#475569] dark:text-[#CBD5E1]">{cashDelta.text}</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Beta Portofolio vs IHSG
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">{imp.portfolioBetaBefore}</td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{imp.portfolioBetaAfter}</td>
                    <td className="py-2 text-right font-semibold text-[#475569] dark:text-[#CBD5E1]">{betaDelta.text}</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Estimasi Dividend Yield Portofolio
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">{imp.portfolioDivYieldBeforePct}%</td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{imp.portfolioDivYieldAfterPct}%</td>
                    <td className={`py-2 text-right font-semibold ${divDelta.tone === 'positive' ? 'text-[#0D946C] dark:text-[#1FD195]' : divDelta.tone === 'negative' ? 'text-[#D63C49] dark:text-[#F05A66]' : 'text-[#475569] dark:text-[#8C95AA]'}`}>
                      {divDelta.text}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      ROE Tertimbang Kualitas Portofolio
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">{imp.portfolioWeightedRoeBeforePct}%</td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{imp.portfolioWeightedRoeAfterPct}%</td>
                    <td className={`py-2 text-right font-semibold ${roeDelta.tone === 'positive' ? 'text-[#0D946C] dark:text-[#1FD195]' : roeDelta.tone === 'negative' ? 'text-[#D63C49] dark:text-[#F05A66]' : 'text-[#475569] dark:text-[#8C95AA]'}`}>
                      {roeDelta.text}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-2 font-sans font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Potensi Upside Valuasi Portofolio (Blended)
                    </td>
                    <td className="py-2 pr-2 text-right text-[#475569] dark:text-[#8C95AA]">{imp.portfolioUpsideBeforePct}%</td>
                    <td className="py-2 pr-2 text-right font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{imp.portfolioUpsideAfterPct}%</td>
                    <td className={`py-2 text-right font-semibold ${upsideDelta.tone === 'positive' ? 'text-[#0D946C] dark:text-[#1FD195]' : upsideDelta.tone === 'negative' ? 'text-[#D63C49] dark:text-[#F05A66]' : 'text-[#475569] dark:text-[#8C95AA]'}`}>
                      {upsideDelta.text}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="pt-1">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#475569] dark:text-[#8C95AA] mb-1.5">
                Perbandingan Visual Dampak ke Portofolio (Sebelum vs Sesudah Eksekusi)
              </div>
              <EChartBox
                option={impactChartOption}
                height={220}
                fullscreenTitle={`Dampak Portofolio — ${selectedOption.shortActionLabel}`}
              />
            </div>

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

      <div className="px-1 text-[11px] text-[#475569] dark:text-[#8C95AA] leading-relaxed">
        {report.provenanceDisclaimer}
      </div>
    </div>
  );
}
