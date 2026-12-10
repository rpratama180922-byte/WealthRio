import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { Newspaper, ShieldCheck, AlertTriangle } from 'lucide-react';
import {
  FinancialTable,
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
  type FinancialColumn,
} from '../ui/TerminalPrimitives.tsx';
import type { EventStudyResult, SmartMoneyNewsItem } from './smartMoneyTypes.ts';

interface SmartMoneyNewsEventTabProps {
  symbol: string;
  availableSymbols: Array<{ symbol: string; name: string }>;
  onSelectSymbol: (sym: string) => void;
  newsItems: SmartMoneyNewsItem[];
  eventStudy: EventStudyResult | null;
  onAnalyzeCustomNews: (payload: {
    title: string;
    snippet: string;
    sourceName: string;
    eventStudySymbol: string;
  }) => Promise<{ analysis: SmartMoneyNewsItem; eventStudy: EventStudyResult | null }>;
}

export function SmartMoneyNewsEventTab({
  symbol,
  availableSymbols,
  onSelectSymbol,
  newsItems,
  eventStudy,
  onAnalyzeCustomNews,
}: SmartMoneyNewsEventTabProps) {
  const [title, setTitle] = useState('');
  const [snippet, setSnippet] = useState('');
  const [sourceName, setSourceName] = useState('IDX Keterbukaan Informasi');
  const [submitting, setSubmitting] = useState(false);
  const [lastAnalyzed, setLastAnalyzed] = useState<SmartMoneyNewsItem | null>(null);
  const [customEventStudy, setCustomEventStudy] = useState<EventStudyResult | null>(null);

  const activeStudy = customEventStudy ?? eventStudy;

  const studyBars = activeStudy?.status === 'AVAILABLE'
    ? [
        { horizon: 'AR(T0)', val: activeStudy.avgAR_T0 ?? 0 },
        { horizon: 'CAR(T+1)', val: activeStudy.avgCAR_T1 ?? 0 },
        { horizon: 'CAR(T+3)', val: activeStudy.avgCAR_T3 ?? 0 },
        { horizon: 'CAR(T+5)', val: activeStudy.avgCAR_T5 ?? 0 },
      ]
    : [];

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 4) return;
    setSubmitting(true);
    try {
      const res = await onAnalyzeCustomNews({
        title: title.trim(),
        snippet: snippet.trim(),
        sourceName: sourceName.trim() || 'Manual Catalyst Input',
        eventStudySymbol: symbol,
      });
      setLastAnalyzed(res.analysis);
      if (res.eventStudy) setCustomEventStudy(res.eventStudy);
      setTitle('');
      setSnippet('');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: FinancialColumn<SmartMoneyNewsItem>[] = [
    {
      key: 'title',
      label: 'Judul Katalis & Sumber',
      sortValue: (r) => r.title,
      render: (r) => (
        <div className="max-w-md whitespace-normal">
          <div className="font-medium text-[var(--wt-text)] leading-snug">{r.title}</div>
          <div className="text-[10px] font-mono text-[var(--wt-muted)] mt-0.5">
            {r.sourceName} · {r.transmissionChannel}
            {r.promptInjectionSanitized ? ' · [DISANITASI]' : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      label: 'Kategori',
      sortValue: (r) => r.category,
      render: (r) => (
        <div className="font-mono text-[10.5px]">
          <div>{r.category}</div>
          <div className="text-[10px] text-[var(--wt-muted)]">{r.subCategory}</div>
        </div>
      ),
    },
    {
      key: 'symbols',
      label: 'Emiten / Sektor',
      sortValue: (r) => r.matchedSymbols.join(','),
      render: (r) => (
        <div className="font-mono text-[10.5px] max-w-[140px] truncate">
          {r.matchedSymbols.length > 0 ? r.matchedSymbols.join(', ') : (r.affectedSectors.join(', ') || 'Pasar Umum')}
        </div>
      ),
    },
    {
      key: 'polarity',
      label: 'Arah & Rumor',
      sortValue: (r) => r.polarity,
      render: (r) => (
        <div className="flex items-center gap-1">
          <StatusTextBadge
            label={r.polarity}
            tone={r.polarity === 'POSITIVE' ? 'positive' : r.polarity === 'NEGATIVE' ? 'negative' : 'neutral'}
          />
          {r.isRumor && <StatusTextBadge label="RUMOR" tone="warning" />}
        </div>
      ),
    },
    {
      key: 'impactScore',
      label: 'Impact Score',
      align: 'right',
      sortValue: (r) => r.impactScore,
      render: (r) => (
        <span
          className={`font-mono tabular-nums font-semibold ${
            r.impactScore >= 10
              ? 'text-[#166534] dark:text-[#22C55E]'
              : r.impactScore <= -10
                ? 'text-[#B91C1C] dark:text-[#F87171]'
                : 'text-[var(--wt-text)]'
          }`}
        >
          {r.impactScore > 0 ? '+' : ''}{r.impactScore.toFixed(1)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-3 min-w-0">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 min-w-0">
        {/* Custom Catalyst Analyzer */}
        <Panel className="lg:col-span-6 overflow-hidden">
          <SectionHeader
            title="Analisis Katalis Berita & Proteksi Prompt Injection"
            meta={['6-Factor Catalyst Scoring', 'Sanitasi Teks Eksternal']}
          />
          <form onSubmit={handleAnalyzeSubmit} className="wt-panel-pad space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="sm-news-sym" className="block text-[10px] font-semibold uppercase text-[var(--wt-muted)] mb-1">
                  Emiten Event Study
                </label>
                <select
                  id="sm-news-sym"
                  value={symbol}
                  onChange={(e) => {
                    setCustomEventStudy(null);
                    onSelectSymbol(e.target.value);
                  }}
                  className="wt-select w-full !h-8 font-mono"
                >
                  {availableSymbols.map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sm-news-source" className="block text-[10px] font-semibold uppercase text-[var(--wt-muted)] mb-1">
                  Sumber Publikasi
                </label>
                <input
                  id="sm-news-source"
                  type="text"
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  className="wt-input w-full !h-8"
                />
              </div>
            </div>
            <div>
              <label htmlFor="sm-news-title" className="block text-[10px] font-semibold uppercase text-[var(--wt-muted)] mb-1">
                Judul Berita / Keterbukaan Informasi
              </label>
              <input
                id="sm-news-title"
                type="text"
                required
                minLength={4}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`Contoh: ${symbol} catat kenaikan laba bersih 24% YoY dan bagikan dividen final`}
                className="wt-input w-full !h-8"
              />
            </div>
            <div>
              <label htmlFor="sm-news-snippet" className="block text-[10px] font-semibold uppercase text-[var(--wt-muted)] mb-1">
                Ringkasan / Isi Singkat (Opsional)
              </label>
              <textarea
                id="sm-news-snippet"
                rows={3}
                value={snippet}
                onChange={(e) => setSnippet(e.target.value)}
                placeholder="Tempelkan kutipan berita atau siaran pers untuk klasifikasi transmisi sektor & skor dampak..."
                className="wt-input w-full !h-auto py-1.5"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10.5px] text-[var(--wt-muted)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>Instruksi injeksi otomatis disanitasi sebelum diproses.</span>
              </span>
              <button
                type="submit"
                disabled={submitting || title.trim().length < 4}
                className="wt-btn-primary !h-8 whitespace-nowrap shrink-0"
              >
                <Newspaper className="w-3.5 h-3.5" />
                <span>{submitting ? 'Menganalisis...' : 'Analisis & Hitung Event Study'}</span>
              </button>
            </div>

            {lastAnalyzed && (
              <div className="border-t border-[var(--wt-border)] pt-2.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--wt-text)]">Hasil Klasifikasi Katalis Baru</span>
                  <div className="flex items-center gap-1.5">
                    <StatusTextBadge
                      label={`${lastAnalyzed.polarity} (${lastAnalyzed.impactScore > 0 ? '+' : ''}${lastAnalyzed.impactScore.toFixed(1)})`}
                      tone={lastAnalyzed.polarity === 'POSITIVE' ? 'positive' : lastAnalyzed.polarity === 'NEGATIVE' ? 'negative' : 'neutral'}
                    />
                    {lastAnalyzed.promptInjectionSanitized && (
                      <StatusTextBadge label="INJECTION SANITIZED" tone="warning" />
                    )}
                  </div>
                </div>
                <div className="font-mono text-[10.5px] text-[var(--wt-muted)]">
                  Kategori: {lastAnalyzed.category} ({lastAnalyzed.subCategory}) · Jalur Transmisi: {lastAnalyzed.transmissionChannel}
                </div>
              </div>
            )}
          </form>
        </Panel>

        {/* Event Study Panel */}
        <Panel className="lg:col-span-6 overflow-hidden">
          <SectionHeader
            title={`Historical Event Study (AR / CAR T0..T+5) — ${symbol}`}
            meta={[
              activeStudy ? `Sampel: ${activeStudy.sampleSize} peristiwa (${activeStudy.mode})` : 'Menunggu data',
            ]}
          />
          <div className="wt-panel-pad space-y-2.5">
            {activeStudy?.status === 'AVAILABLE' ? (
              <>
                <MetricStrip
                  columns={4}
                  items={[
                    { label: 'Avg AR(T0)', value: `${activeStudy.avgAR_T0?.toFixed(2) ?? '—'}%`, tone: (activeStudy.avgAR_T0 ?? 0) >= 0 ? 'positive' : 'negative' },
                    { label: 'Avg CAR(T+1)', value: `${activeStudy.avgCAR_T1?.toFixed(2) ?? '—'}%`, tone: (activeStudy.avgCAR_T1 ?? 0) >= 0 ? 'positive' : 'negative' },
                    { label: 'Avg CAR(T+3)', value: `${activeStudy.avgCAR_T3?.toFixed(2) ?? '—'}%`, tone: (activeStudy.avgCAR_T3 ?? 0) >= 0 ? 'positive' : 'negative' },
                    { label: 'Avg CAR(T+5)', value: `${activeStudy.avgCAR_T5?.toFixed(2) ?? '—'}%`, subValue: `Win T+5: ${activeStudy.positiveRateT5Pct?.toFixed(0) ?? '—'}%`, tone: (activeStudy.avgCAR_T5 ?? 0) >= 0 ? 'positive' : 'negative' },
                  ]}
                />
                <div className="w-full h-[170px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={studyBars} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                      <XAxis dataKey="horizon" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} unit="%" />
                      <Tooltip
                        formatter={(v) => [`${Number(v ?? 0).toFixed(2)}%`, 'Abnormal Return']}
                        contentStyle={{ backgroundColor: '#0F172A', border: '1px solid #334155', borderRadius: 6, fontSize: 11, color: '#F1F5F9' }}
                      />
                      <ReferenceLine y={0} stroke="#64748B" />
                      <Bar dataKey="val" radius={[2, 2, 0, 0]} barSize={36}>
                        {studyBars.map((b, i) => (
                          <Cell key={i} fill={b.val >= 0 ? '#16A34A' : '#EF4444'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                {activeStudy.lowSampleWarning && (
                  <div className="flex items-start gap-2 p-2 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[11px] text-[#92400E] dark:text-[#F59E0B]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{activeStudy.statisticalCaveat}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="p-4 text-xs text-[var(--wt-muted)]">
                {activeStudy?.statisticalCaveat ?? 'Belum cukup jendela historis untuk menghitung Event Study AR/CAR.'}
              </div>
            )}
          </div>
        </Panel>
      </div>

      {/* Live + Saved News Table */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title="Katalog Umpan Berita & Katalis BEI Tersanitasi"
          meta={[`${newsItems.length} berita teranalisis`]}
        />
        <FinancialTable
          rows={newsItems}
          columns={columns}
          rowKey={(r) => `${r.url || r.title.slice(0, 32)}-${r.publishedAt ?? r.sourceName}`}
          searchPlaceholder="Filter berita, emiten, atau sektor..."
          initialSortKey="impactScore"
          initialSortDir="desc"
          maxHeightClass="max-h-[380px]"
        />
      </Panel>
    </div>
  );
}
