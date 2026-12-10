import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Info, AlertTriangle, CheckCircle2, Compass } from 'lucide-react';
import type { QuantInsightBundle } from '../../context/QuantLabContext.tsx';
import { Panel, SectionHeader } from '../ui/TerminalPrimitives.tsx';

export function ChartPatternCaption({
  text,
  label = 'Interpretasi Pola Chart',
}: {
  text?: string;
  label?: string;
}) {
  if (!text) return null;
  return (
    <div className="mt-2 px-2.5 py-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] text-[11px] leading-relaxed text-[var(--wt-muted)]">
      <span className="font-mono text-[10px] uppercase font-semibold text-[var(--wt-blue)] mr-1.5">
        {label}:
      </span>
      <span className="text-[var(--wt-text)]">{text}</span>
    </div>
  );
}

export function QuantInsightPanel({
  insight,
  title = 'Quantitative Intelligence & Decision Synthesis',
  defaultExpanded = false,
  testId,
}: {
  insight?: QuantInsightBundle | null;
  title?: string;
  defaultExpanded?: boolean;
  testId?: string;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (!insight || !insight.layer1) return null;
  const { layer1, layer2 } = insight;

  const scenarios = layer2?.predictive
    ? [
        { key: 'bullish', tone: '#16A34A', data: layer2.predictive.bullish },
        { key: 'base', tone: '#3B82F6', data: layer2.predictive.base },
        { key: 'bearish', tone: '#EF4444', data: layer2.predictive.bearish },
      ]
    : [];

  return (
    <Panel className="p-3.5 space-y-3" data-testid={testId || 'quant-insight-panel'}>
      <SectionHeader
        title={title}
        meta={['Layer 1 Ringkas → Layer 2 Riset Mendalam (5-Level Intelligence)']}
        actions={
          layer2 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
            >
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>{expanded ? 'Tutup Riset Mendalam' : 'Buka Riset Mendalam'}</span>
            </button>
          )
        }
      />

      {/* Layer 1: Quick Insight (4 Scannable Blocks) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
        <div className="p-2.5 rounded-lg border border-[var(--wt-border)] border-t-2 border-t-[#3B82F6] bg-[var(--wt-bg)] space-y-1">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase font-semibold text-[var(--wt-blue)]">
            <Info className="w-3 h-3" />
            <span>Kondisi</span>
          </div>
          <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">{layer1.condition}</p>
        </div>

        <div className="p-2.5 rounded-lg border border-[var(--wt-border)] border-t-2 border-t-[#16A34A] bg-[var(--wt-bg)] space-y-1">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase font-semibold text-[#166534] dark:text-[#22C55E]">
            <CheckCircle2 className="w-3 h-3" />
            <span>Temuan Utama</span>
          </div>
          <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">{layer1.keyFinding}</p>
        </div>

        <div className="p-2.5 rounded-lg border border-[var(--wt-border)] border-t-2 border-t-[#EF4444] bg-[var(--wt-bg)] space-y-1">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase font-semibold text-[#B91C1C] dark:text-[#F87171]">
            <AlertTriangle className="w-3 h-3" />
            <span>Risiko Utama</span>
          </div>
          <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">{layer1.mainRisk}</p>
        </div>

        <div className="p-2.5 rounded-lg border border-[var(--wt-border)] border-t-2 border-t-[#F59E0B] bg-[var(--wt-bg)] space-y-1">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase font-semibold text-[#92400E] dark:text-[#F59E0B]">
            <Compass className="w-3 h-3" />
            <span>Rekomendasi</span>
          </div>
          <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">{layer1.recommendation}</p>
        </div>
      </div>

      {/* Layer 2: Expandable Deep Quantitative Research */}
      {expanded && layer2 && (
        <div className="pt-2 border-t border-[var(--wt-border)] space-y-3 text-xs">
          {/* Level 1: Executive & Descriptive */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
              <div className="font-mono text-[10px] uppercase font-semibold text-[var(--wt-blue)]">
                Ringkasan Eksekutif
              </div>
              <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">{layer2.executiveSummary}</p>
            </div>
            <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
              <div className="font-mono text-[10px] uppercase font-semibold text-[var(--wt-muted)]">
                1. Analisis Deskriptif (Apa yang Terjadi)
              </div>
              <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">{layer2.descriptive}</p>
            </div>
          </div>

          {/* Level 2: Diagnostic (Facts vs Hypotheses) */}
          {layer2.diagnostic && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
              <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1.5">
                <div className="font-mono text-[10px] uppercase font-semibold text-[#166534] dark:text-[#22C55E]">
                  2A. Fakta Terukur (Verified Facts)
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11.5px] text-[var(--wt-text)] leading-relaxed">
                  {layer2.diagnostic.verifiedFacts.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1.5">
                <div className="font-mono text-[10px] uppercase font-semibold text-[#92400E] dark:text-[#F59E0B]">
                  2B. Hipotesis Diagnostik (Plausible Hypotheses)
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11.5px] text-[var(--wt-text)] leading-relaxed">
                  {layer2.diagnostic.plausibleHypotheses.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Level 3: Predictive 3 Scenarios */}
          {scenarios.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase font-semibold text-[var(--wt-muted)]">
                  3. Proyeksi Skenario Bersyarat (Probabilitas · Pemicu · Invalidasi)
                </span>
                <span className="text-[10.5px] text-[var(--wt-muted)] italic">
                  {layer2.predictive.caveat}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {scenarios.map((sc) => (
                  <div
                    key={sc.key}
                    className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1.5"
                    style={{ borderLeftWidth: 3, borderLeftColor: sc.tone }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--wt-text)]">{sc.data.label}</span>
                      <span className="font-mono font-bold text-[11px]" style={{ color: sc.tone }}>
                        {sc.data.probabilityPct}%
                      </span>
                    </div>
                    <div className="font-mono text-[11px] font-semibold text-[var(--wt-text)]">
                      Proyeksi: {sc.data.projectedReturnRange}
                    </div>
                    <div className="text-[11px] text-[var(--wt-muted)]">
                      <strong className="text-[var(--wt-text)]">Trigger:</strong> {sc.data.trigger}
                    </div>
                    <div className="text-[11px] text-[var(--wt-muted)]">
                      <strong className="text-[var(--wt-text)]">Invalidasi:</strong> {sc.data.invalidation}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Level 4: Prescriptive Actions */}
          {layer2.prescriptive && layer2.prescriptive.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase font-semibold text-[var(--wt-muted)]">
                4. Rencana Aksi Preskriptif
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {layer2.prescriptive.map((p, idx) => (
                  <div key={idx} className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                    <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                      <span className="font-semibold text-[var(--wt-blue)]">Prioritas {p.priority}</span>
                    </div>
                    <div className="font-semibold text-[var(--wt-text)]">{p.action}</div>
                    <p className="text-[11px] text-[var(--wt-muted)]">{p.rationale}</p>
                    <p className="text-[10.5px] text-[#92400E] dark:text-[#FBBF24]">
                      Konsekuensi: {p.consequence}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Level 5: Strategic Alternatives Table */}
          {layer2.strategicAlternatives && layer2.strategicAlternatives.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase font-semibold text-[var(--wt-muted)]">
                5. Alternatif Strategis (Perbandingan Pilihan Perbaikan)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="wt-table-head">
                      <th className="px-2.5 py-1.5 text-left">Strategi Alternatif</th>
                      <th className="px-2.5 py-1.5 text-left">Alasan</th>
                      <th className="px-2.5 py-1.5 text-left">Estimasi Perbaikan</th>
                      <th className="px-2.5 py-1.5 text-left">Trade-Off Risiko</th>
                      <th className="px-2.5 py-1.5 text-left">Rezim Cocok</th>
                      <th className="px-2.5 py-1.5 text-left">Prioritas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {layer2.strategicAlternatives.map((alt, i) => (
                      <tr key={i} className="wt-table-row">
                        <td className="px-2.5 py-1.5 font-semibold text-[var(--wt-text)]">{alt.strategy}</td>
                        <td className="px-2.5 py-1.5 text-[var(--wt-muted)]">{alt.rationale}</td>
                        <td className="px-2.5 py-1.5 text-[#166534] dark:text-[#22C55E]">{alt.expectedImprovement}</td>
                        <td className="px-2.5 py-1.5 text-[#92400E] dark:text-[#FBBF24]">{alt.riskTradeOff}</td>
                        <td className="px-2.5 py-1.5 font-mono text-[10.5px]">{alt.suitableRegime}</td>
                        <td className="px-2.5 py-1.5 font-mono font-semibold">{alt.priority}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Next Best Experiment + Methodology & Limitations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {layer2.nextBestExperiment && (
              <div className="p-2.5 rounded border border-[var(--wt-blue)]/35 bg-[var(--wt-blue)]/5 space-y-1">
                <div className="font-mono text-[10px] uppercase font-semibold text-[var(--wt-blue)]">
                  Eksperimen Terbaik Berikutnya
                </div>
                <div className="font-medium text-[var(--wt-text)]">{layer2.nextBestExperiment.hypothesis}</div>
                <div className="text-[11px] text-[var(--wt-muted)]">
                  <strong>Metode:</strong> {layer2.nextBestExperiment.method} ·{' '}
                  <strong>Target:</strong> {layer2.nextBestExperiment.targetParameterOrRule} ·{' '}
                  <strong>Target Hasil:</strong> {layer2.nextBestExperiment.expectedOutcome}
                </div>
              </div>
            )}
            <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
              <div className="font-mono text-[10px] uppercase font-semibold text-[var(--wt-muted)]">
                Metodologi & Keterbatasan Model
              </div>
              <p className="text-[11px] text-[var(--wt-text)]">{layer2.methodology}</p>
              {layer2.modelLimitations && layer2.modelLimitations.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[10.5px] text-[var(--wt-muted)]">
                  {layer2.modelLimitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
