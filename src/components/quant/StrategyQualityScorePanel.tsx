import React from 'react';
import type { DecisionIntelligenceScore } from '../../context/QuantLabContext.tsx';
import { Panel, SectionHeader, StatusTextBadge } from '../ui/TerminalPrimitives.tsx';

function getClassificationTone(cls: string): 'positive' | 'negative' | 'warning' | 'info' {
  if (cls === 'Robust') return 'positive';
  if (cls === 'Promising') return 'info';
  if (cls === 'High Risk' || cls === 'Not Validated') return 'negative';
  return 'warning';
}

function getScoreBarColor(score: number): string {
  if (score >= 74) return '#16A34A';
  if (score >= 58) return '#3B82F6';
  if (score >= 42) return '#F59E0B';
  return '#EF4444';
}

export function StrategyQualityScorePanel({
  scoreData,
  testId = 'strategy-quality-score-panel',
}: {
  scoreData?: DecisionIntelligenceScore | null;
  testId?: string;
}) {
  if (!scoreData) return null;

  const tone = getClassificationTone(scoreData.classification);

  return (
    <Panel className="p-3.5 space-y-3" data-testid={testId}>
      <SectionHeader
        title="Skor Kualitas Strategi & Decision Intelligence (8 Dimensi)"
        meta={['Penilaian terukur berbobot eksplisit 0–100 (bukan jaminan profitabilitas masa depan)']}
        actions={<StatusTextBadge label={scoreData.classification} tone={tone} />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* Overall Score + Primary Recommendation */}
        <div className="lg:col-span-4 p-3 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] flex flex-col justify-between gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase text-[var(--wt-muted)]">Skor Keseluruhan</div>
              <div className="font-mono tabular-nums text-3xl font-bold text-[var(--wt-text)] mt-0.5">
                {scoreData.overallScore.toFixed(1)}
                <span className="text-sm font-normal text-[var(--wt-muted)]"> / 100</span>
              </div>
            </div>
            <div className="text-right font-mono text-[11px]">
              <div className="text-[var(--wt-muted)]">Klasifikasi</div>
              <div className="font-semibold text-[var(--wt-text)]">{scoreData.classification}</div>
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--wt-border)] space-y-1">
            <div className="font-mono text-[10px] uppercase text-[var(--wt-blue)] font-semibold">
              Keputusan Utama: {scoreData.primaryRecommendation.category}
            </div>
            <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">
              {scoreData.primaryRecommendation.reason}
            </p>
            <p className="text-[10.5px] text-[#92400E] dark:text-[#FBBF24] leading-relaxed">
              <strong>Konsekuensi jika diabaikan:</strong> {scoreData.primaryRecommendation.consequences}
            </p>
          </div>
        </div>

        {/* 8-Dimension Breakdown Grid */}
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {scoreData.dimensions.map((dim) => (
            <div
              key={dim.key}
              className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[var(--wt-text)]">
                  {dim.label}{' '}
                  <span className="font-mono text-[10px] text-[var(--wt-muted)]">({dim.weightPct}%)</span>
                </span>
                <span className="font-mono font-bold text-[var(--wt-text)]">
                  {dim.score.toFixed(1)}
                  <span className="text-[10px] font-normal text-[var(--wt-muted)]">
                    {' '}
                    (+{dim.weightedContribution.toFixed(1)})
                  </span>
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[var(--wt-border)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.max(0, dim.score))}%`,
                    backgroundColor: getScoreBarColor(dim.score),
                  }}
                />
              </div>
              <p className="text-[10.5px] text-[var(--wt-muted)] leading-snug">{dim.rationale}</p>
            </div>
          ))}
        </div>
      </div>

      {scoreData.transparencyNote && (
        <div className="text-[10.5px] text-[var(--wt-muted)]">{scoreData.transparencyNote}</div>
      )}
    </Panel>
  );
}
