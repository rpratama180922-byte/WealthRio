import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookmarkPlus,
  ExternalLink,
  Globe,
  Minus,
  RefreshCw,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { fetchJson } from '../../lib/apiClient.ts';
import { formatCompactIDR, formatPct } from '../../lib/finance.ts';
import type {
  InstrumentImpactDirection,
  MarketIntelligenceSummaryPayload,
  MarketSentimentLabel,
  PortfolioHoldingInput,
  StrategyFocusMode,
} from '../../lib/marketIntelligenceSummary.ts';
import { Panel, SectionHeader } from '../ui/TerminalPrimitives.tsx';

interface MarketIntelligenceStatusResponse {
  configured: boolean;
  summary: MarketIntelligenceSummaryPayload | null;
  marketSnapshot: {
    latestDate: string | null;
    ihsg: { close: number; changePct: number } | null;
    lq45: { close: number; changePct: number } | null;
    usdIdr: { rate: number; date: string } | null;
  };
}

interface MarketIntelligenceSummaryProps {
  onSelectSymbol?: (symbol: string) => void;
}

const FOCUS_OPTIONS: Array<{ id: StrategyFocusMode; label: string }> = [
  { id: 'ALL', label: 'Seimbang' },
  { id: 'OPPORTUNITY', label: 'Peluang' },
  { id: 'RISK', label: 'Mitigasi Risiko' },
];

function sentimentToneClass(label: MarketSentimentLabel): string {
  if (label === 'Optimis Konstruktif') return 'text-[#065F46] dark:text-[#1FD195]';
  if (label === 'Waspada Defensif') return 'text-[#B91C1C] dark:text-[#F05A66]';
  return 'text-[#92400E] dark:text-[#E5A93B]';
}

function impactToneClass(direction: InstrumentImpactDirection): string {
  if (direction === 'Positif') return 'text-[#065F46] dark:text-[#1FD195]';
  if (direction === 'Tekanan') return 'text-[#B91C1C] dark:text-[#F05A66]';
  return 'text-[#92400E] dark:text-[#E5A93B]';
}

export function MarketIntelligenceSummary({ onSelectSymbol }: MarketIntelligenceSummaryProps) {
  const { activePortfolio, stocks, createNote, notify } = useTerminal();

  const [statusData, setStatusData] = useState<MarketIntelligenceStatusResponse | null>(null);
  const [summaryData, setSummaryData] = useState<MarketIntelligenceSummaryPayload | null>(null);
  const [focusMode, setFocusMode] = useState<StrategyFocusMode>('ALL');
  const [checking, setChecking] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const lastAutoKeyRef = useRef<string>('');

  const portfolioHoldingsPayload: PortfolioHoldingInput[] = useMemo(() => {
    const stockMap = new Map(stocks.map((s) => [s.symbol, s]));
    const hs = activePortfolio?.summary.holdings ?? [];
    return hs
      .filter((h) => h.units > 0)
      .slice(0, 10)
      .map((h) => {
        const st = stockMap.get(h.symbol);
        return {
          symbol: h.symbol,
          name: h.assetName || st?.name || h.symbol,
          sectorName: h.sectorName || st?.sectorName || 'BEI',
          weightPct: Number((h.weightPct ?? 0).toFixed(2)),
          dailyChangePct: Number((st?.changePct ?? 0).toFixed(2)),
          unrealizedPnlPct: Number((h.unrealizedPnlPct ?? 0).toFixed(2)),
          marketValue: Math.round(h.marketValue ?? 0),
        };
      });
  }, [activePortfolio, stocks]);

  const totalValueIdr = activePortfolio?.summary.totalValue ?? 0;
  const cashPct =
    totalValueIdr > 0 && activePortfolio
      ? Number(((activePortfolio.summary.cashBalance / totalValueIdr) * 100).toFixed(1))
      : 100;

  const portfolioId = activePortfolio?.id ?? 'default';
  const portfolioName = activePortfolio?.name ?? 'Portofolio Utama';

  const requestSummary = useCallback(
    async (forceRefresh: boolean, targetFocus: StrategyFocusMode) => {
      setGenerating(true);
      setErrorMsg(null);
      try {
        const result = await fetchJson<MarketIntelligenceSummaryPayload>(
          '/api/ai/market-intelligence-summary',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              forceRefresh,
              focusMode: targetFocus,
              portfolioId,
              portfolioName,
              totalValueIdr: Math.round(totalValueIdr),
              cashPct,
              holdings: portfolioHoldingsPayload,
            }),
          }
        );
        setSummaryData(result);
        setStatusData((prev) => (prev ? { ...prev, configured: true } : prev));
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal menyusun Market Intelligence Summary dari Search Grounding.'
        );
      } finally {
        setGenerating(false);
      }
    },
    [portfolioId, portfolioName, totalValueIdr, cashPct, portfolioHoldingsPayload]
  );

  // Check configuration & cache when portfolio or focus changes
  useEffect(() => {
    let active = true;
    const holdingsKey = portfolioHoldingsPayload.map((h) => h.symbol).join(',');
    const scopeKey = `${portfolioId}:${focusMode}:${holdingsKey}`;

    setChecking(true);
    setErrorMsg(null);

    fetchJson<MarketIntelligenceStatusResponse>(
      `/api/ai/market-intelligence-summary?portfolioId=${encodeURIComponent(portfolioId)}&focusMode=${focusMode}`
    )
      .then(async (data) => {
        if (!active) return;
        setStatusData(data);
        if (data.summary) {
          setSummaryData(data.summary);
          lastAutoKeyRef.current = scopeKey;
        } else if (data.configured && lastAutoKeyRef.current !== scopeKey) {
          lastAutoKeyRef.current = scopeKey;
          await requestSummary(false, focusMode);
        }
      })
      .catch(() => {
        if (!active) return;
        setErrorMsg('Gagal memeriksa status Market Intelligence Summary.');
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [portfolioId, focusMode, portfolioHoldingsPayload, requestSummary]);

  const handleFocusChange = (nextFocus: StrategyFocusMode) => {
    setFocusMode(nextFocus);
    if (statusData?.configured) {
      void requestSummary(false, nextFocus);
    }
  };

  const handleSaveJournal = async () => {
    if (!summaryData || savingNote) return;
    setSavingNote(true);
    try {
      const contentLines = [
        `# Market Intelligence Summary — ${summaryData.portfolioName}`,
        `Sentimen IDX: ${summaryData.sentimentLabel} (${summaryData.sentimentReason})`,
        ``,
        `## ${summaryData.headline}`,
        summaryData.dailySummary,
        ``,
        `## Dampak ke Saham Portofolio`,
        ...summaryData.portfolioImpacts.map(
          (imp) => `- **${imp.symbol}** (${imp.impactDirection} · ${imp.strategyAction}): ${imp.catalystSummary}`
        ),
        ``,
        `## Rekomendasi Strategi`,
        ...summaryData.strategyRecommendations.map(
          (rec) => `- **[${rec.horizon}] ${rec.title}**: ${rec.detail}`
        ),
      ].join('\n');

      await createNote({
        symbol: summaryData.portfolioImpacts[0]?.symbol ?? null,
        title: `Market Intelligence Summary: ${summaryData.headline.slice(0, 72)}`,
        category: 'MARKET_INTELLIGENCE',
        content: contentLines,
        tags: ['IDX', 'SearchGrounding', summaryData.sentimentLabel],
      });
      notify('success', 'Market Intelligence Summary tersimpan ke Jurnal Riset.');
    } catch {
      notify('error', 'Gagal menyimpan Market Intelligence Summary ke Jurnal.');
    } finally {
      setSavingNote(false);
    }
  };

  const marketSnap = statusData?.marketSnapshot;
  const generatedTimeLabel = summaryData?.generatedAt
    ? new Date(summaryData.generatedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      })
    : null;

  const metaItems: string[] = [
    `Portofolio: ${portfolioName}`,
    `${portfolioHoldingsPayload.length} Saham Aktif`,
  ];
  if (summaryData?.marketDate || marketSnap?.latestDate) {
    metaItems.push(`Sesi IDX ${summaryData?.marketDate ?? marketSnap?.latestDate}`);
  }
  if (generatedTimeLabel) {
    metaItems.push(`Update ${generatedTimeLabel} WIB`);
  }
  if (summaryData?.groundingActive) {
    metaItems.push('Search Grounding Aktif');
  }

  return (
    <Panel className="overflow-hidden" testId="market-intelligence-summary">
      <SectionHeader
        title="Market Intelligence Summary"
        meta={metaItems}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="wt-segmented"
              role="group"
              aria-label="Fokus Strategi Market Intelligence"
            >
              {FOCUS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={focusMode === opt.id}
                  onClick={() => handleFocusChange(opt.id)}
                  disabled={generating}
                  className={`h-7 px-2.5 rounded text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C7CFF]/40 cursor-pointer ${
                    focusMode === opt.id
                      ? 'bg-[var(--wt-blue-fill)] text-white'
                      : 'text-[#475569] dark:text-[#8C95AA] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {summaryData && (
              <button
                type="button"
                onClick={handleSaveJournal}
                disabled={savingNote}
                className="wt-btn-secondary whitespace-nowrap shrink-0"
                title="Simpan analisis & rekomendasi ke Jurnal Riset"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{savingNote ? 'Menyimpan...' : 'Simpan Jurnal'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void requestSummary(true, focusMode)}
              disabled={generating || checking}
              className="wt-btn-secondary whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
              <span>{generating ? 'Mencari Berita IDX...' : summaryData ? 'Perbarui Analisis' : 'Muat Summary IDX'}</span>
            </button>
          </div>
        }
      />

      {(errorMsg || summaryData?.notice) && (
        <div
          role="alert"
          className="mx-4 mt-4 px-3.5 py-2.5 rounded-lg border border-[#E5A93B]/50 bg-[#E5A93B]/10 flex items-center justify-between gap-3 text-xs text-[#0F172A] dark:text-[#F1F5F9]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#92400E] dark:text-[#E5A93B] shrink-0" />
            <span>{errorMsg || summaryData?.notice}</span>
          </div>
          <button
            type="button"
            onClick={() => void requestSummary(true, focusMode)}
            disabled={generating}
            className="text-xs font-semibold text-[#3744D6] dark:text-[#8D9BFF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {(checking || generating) && !summaryData ? (
        <div role="status" className="p-4 space-y-3" aria-busy="true" aria-label="Menyusun Market Intelligence Summary">
          <div className="h-4 w-56 rounded bg-[#E2E7F0] dark:bg-[#1B2030] animate-pulse" />
          <div className="h-5 w-4/5 rounded bg-[#E2E7F0] dark:bg-[#1B2030] animate-pulse" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-full rounded bg-[#E2E7F0] dark:bg-[#1B2030] animate-pulse" />
            <div className="h-3.5 w-11/12 rounded bg-[#E2E7F0] dark:bg-[#1B2030] animate-pulse" />
          </div>
          <p className="text-xs text-[#475569] dark:text-[#8C95AA]">
            {generating
              ? 'Mengambil berita terkini Bursa Efek Indonesia (IDX) dari berbagai sumber lewat Google Search Grounding dan menghitung dampaknya ke saham portofolio Anda...'
              : 'Memeriksa ketersediaan Market Intelligence Summary portofolio Anda...'}
          </p>
        </div>
      ) : summaryData ? (
        <div className={generating ? 'opacity-65 transition-opacity' : ''}>
          {/* 1. Persuasive Daily Summary & IDX Sentiment Lead */}
          <div className="px-4 py-4 space-y-2 border-b border-[#E2E7F0] dark:border-[#232A3B]">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#475569] dark:text-[#8C95AA]">
              <span>
                Sentimen IDX:{' '}
                <strong className={`font-semibold ${sentimentToneClass(summaryData.sentimentLabel)}`}>
                  {summaryData.sentimentLabel}
                </strong>
              </span>
              {summaryData.ihsgClose !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    IHSG {summaryData.ihsgClose.toLocaleString('id-ID', { maximumFractionDigits: 2 })} (
                    {formatPct(summaryData.ihsgChangePct)})
                  </span>
                </>
              )}
              {summaryData.usdIdrRate !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    USD/IDR Rp {summaryData.usdIdrRate.toLocaleString('id-ID', { maximumFractionDigits: 0 })}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                NAV {formatCompactIDR(totalValueIdr)} · Kas {cashPct.toFixed(1)}%
              </span>
            </div>

            <h3 className="font-heading text-[15px] sm:text-[17px] font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] leading-snug max-w-4xl text-balance">
              {summaryData.headline}
            </h3>

            <p className="text-[13px] leading-relaxed text-[#334155] dark:text-[#CBD5E1] max-w-5xl">
              {summaryData.dailySummary}
            </p>

            {summaryData.sentimentReason && (
              <p className="text-xs text-[#475569] dark:text-[#8C95AA] leading-relaxed">
                Pendorong sentimen: {summaryData.sentimentReason}
              </p>
            )}
          </div>

          {/* 2. Two-Column Multi-Source IDX News Content & Strategy Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 border-b border-[#E2E7F0] dark:border-[#232A3B] divide-y lg:divide-y-0 lg:divide-x divide-[#E2E7F0] dark:divide-[#232A3B]">
            {/* Multi-Source Latest IDX News Content */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-heading text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Isi Berita IDX Lintas Sumber ({summaryData.groundingActive ? 'Google Search Grounding' : 'Feed Terverifikasi'})
                </h4>
                <span className="font-mono tabular-nums text-[10.5px] text-[#475569] dark:text-[#8C95AA]">
                  {(summaryData.sourceDigest?.length || summaryData.idxNewsHighlights.length)} sumber
                </span>
              </div>

              {(summaryData.sourceDigest && summaryData.sourceDigest.length > 0) ? (
                <ul className="space-y-3">
                  {summaryData.sourceDigest.map((item, idx) => {
                    const nTone =
                      item.sentiment === 'Positif'
                        ? 'text-[#065F46] dark:text-[#1FD195]'
                        : item.sentiment === 'Negatif'
                          ? 'text-[#B91C1C] dark:text-[#F05A66]'
                          : 'text-[#92400E] dark:text-[#E5A93B]';
                    return (
                      <li
                        key={`${item.sourceName}-${idx}`}
                        className="text-xs leading-relaxed space-y-1 pb-2.5 border-b border-[#E2E7F0]/60 dark:border-[#232A3B]/60 last:border-b-0 last:pb-0"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold">
                            <span className="text-[#0F172A] dark:text-[#F1F5F9]">{item.sourceName}</span>
                            <span className="text-[#94A3B8]" aria-hidden="true">·</span>
                            <span className="text-[#3744D6] dark:text-[#8D9BFF]">{item.topicTag}</span>
                            <span className="text-[#94A3B8]" aria-hidden="true">·</span>
                            <span className={nTone}>{item.sentiment}</span>
                          </div>
                          {item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#3744D6] dark:text-[#8D9BFF] hover:underline shrink-0"
                              title={`Buka artikel asli di ${item.domain}`}
                            >
                              <span>{item.domain}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                        <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                          {item.title}
                        </div>
                        <p className="text-[#475569] dark:text-[#94A3B8]">{item.contentSummary}</p>
                      </li>
                    );
                  })}
                </ul>
              ) : summaryData.idxNewsHighlights.length > 0 ? (
                <ul className="space-y-2.5">
                  {summaryData.idxNewsHighlights.map((news, idx) => {
                    const nTone =
                      news.sentiment === 'Positif'
                        ? 'text-[#065F46] dark:text-[#1FD195]'
                        : news.sentiment === 'Negatif'
                          ? 'text-[#B91C1C] dark:text-[#F05A66]'
                          : 'text-[#92400E] dark:text-[#E5A93B]';
                    return (
                      <li key={idx} className="text-xs leading-relaxed space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold">
                          {news.sourceName && (
                            <>
                              <span className="text-[#0F172A] dark:text-[#F1F5F9]">{news.sourceName}</span>
                              <span className="text-[#94A3B8]" aria-hidden="true">·</span>
                            </>
                          )}
                          <span className="text-[#3744D6] dark:text-[#8D9BFF]">{news.sectorTag}</span>
                          <span className="text-[#94A3B8]" aria-hidden="true">·</span>
                          <span className={nTone}>{news.sentiment}</span>
                        </div>
                        <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                          {news.title}
                        </div>
                        <p className="text-[#475569] dark:text-[#94A3B8]">{news.takeaway}</p>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs text-[#475569] dark:text-[#8C95AA]">
                  Belum ada sorotan berita individual yang dipetakan untuk sesi ini.
                </p>
              )}
            </div>

            {/* Strategy Recommendations */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-heading text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Rekomendasi Strategi Portofolio
                </h4>
                <span className="text-[10.5px] text-[#475569] dark:text-[#8C95AA]">
                  Terkalibrasi Bobot &amp; Kas RDN
                </span>
              </div>

              {summaryData.strategyRecommendations.length > 0 ? (
                <ul className="space-y-2.5">
                  {summaryData.strategyRecommendations.map((rec, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-xs leading-relaxed">
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-[#065F46] dark:text-[#1FD195] shrink-0 mt-0.5">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {rec.title}
                          </span>
                          <span className="text-[#94A3B8]" aria-hidden="true">·</span>
                          <span className="text-[10.5px] font-medium text-[#475569] dark:text-[#8C95AA]">
                            {rec.horizon}
                          </span>
                        </div>
                        <p className="text-[#475569] dark:text-[#CBD5E1]">{rec.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#475569] dark:text-[#8C95AA]">
                  Gunakan tombol Perbarui Analisis untuk menyusun rekomendasi strategi portofolio.
                </p>
              )}
            </div>
          </div>

          {/* 3. Impact on User's Portfolio Stock Instruments */}
          <div className="p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-heading text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Dampak Sentimen &amp; Berita IDX Terhadap Instrumen Portofolio Anda
                </h4>
                <p className="text-[11px] text-[#475569] dark:text-[#8C95AA]">
                  Pemetaan langsung per emiten yang ada di portofolio {summaryData.portfolioName}
                </p>
              </div>
              <Link
                to="/holdings"
                className="text-[11px] font-medium text-[#3744D6] dark:text-[#8D9BFF] hover:underline whitespace-nowrap"
              >
                Kelola Posisi Portofolio →
              </Link>
            </div>

            {summaryData.portfolioImpacts.length > 0 ? (
              <div className="overflow-x-auto border border-[#E2E7F0] dark:border-[#232A3B] rounded-lg">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="wt-table-head">
                      <th className="text-left px-3 py-2 font-medium whitespace-nowrap">Emiten</th>
                      <th className="text-right px-3 py-2 font-medium whitespace-nowrap">Bobot</th>
                      <th className="text-left px-3 py-2 font-medium whitespace-nowrap">Dampak Sentimen</th>
                      <th className="text-left px-3 py-2 font-medium whitespace-nowrap">Sikap Strategi</th>
                      <th className="text-left px-3 py-2 font-medium">Katalis Berita &amp; Implikasi Portofolio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E7F0]/70 dark:divide-[#232A3B]/70">
                    {summaryData.portfolioImpacts.map((imp) => (
                      <tr key={imp.symbol} className="hover:bg-[#F8FAFC] dark:hover:bg-[#191F2E]/60">
                        <td className="px-3 py-2.5 whitespace-nowrap align-top">
                          {onSelectSymbol ? (
                            <button
                              type="button"
                              onClick={() => onSelectSymbol(imp.symbol)}
                              className="font-mono font-bold text-[#3744D6] dark:text-[#8D9BFF] hover:underline cursor-pointer text-left"
                              title={`Tampilkan grafik ${imp.symbol} di dasbor`}
                            >
                              {imp.symbol}
                            </button>
                          ) : (
                            <Link
                              to={`/stocks/${imp.symbol}`}
                              className="font-mono font-bold text-[#3744D6] dark:text-[#8D9BFF] hover:underline"
                            >
                              {imp.symbol}
                            </Link>
                          )}
                          <div className="text-[10.5px] text-[#475569] dark:text-[#8C95AA] truncate max-w-[140px]">
                            {imp.sectorName}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap align-top">
                          {imp.weightPct > 0 ? `${imp.weightPct.toFixed(1)}%` : 'Kandidat'}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap align-top">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${impactToneClass(
                              imp.impactDirection
                            )}`}
                          >
                            {imp.impactDirection === 'Positif' ? (
                              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                            ) : imp.impactDirection === 'Tekanan' ? (
                              <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Minus className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{imp.impactDirection}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap align-top">
                          {imp.strategyAction}
                        </td>
                        <td className="px-3 py-2.5 text-[#334155] dark:text-[#CBD5E1] leading-relaxed align-top min-w-[260px]">
                          {imp.catalystSummary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-[#475569] dark:text-[#8C95AA]">
                Belum ada pemetaan instrumen individual pada ringkasan ini. Klik Perbarui Analisis untuk memetakan dampak terbaru.
              </p>
            )}
          </div>

          {/* 4. Search Grounding Verified Sources Footer */}
          {(summaryData.sources.length > 0 || summaryData.searchQueries.length > 0) && (
            <div className="px-4 py-2.5 border-t border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9] dark:bg-[#10131C] space-y-1 text-[11px]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="flex items-center gap-1.5 text-[#475569] dark:text-[#8C95AA] font-medium shrink-0">
                  <Globe className="w-3.5 h-3.5" />
                  <span>Sumber Search Grounding Terverifikasi:</span>
                </span>
                {summaryData.sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#3744D6] dark:text-[#8D9BFF] hover:underline truncate max-w-[260px]"
                    title={src.title}
                  >
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
              {summaryData.searchQueries.length > 0 && (
                <div className="text-[10.5px] text-[#475569] dark:text-[#8C95AA] truncate">
                  Query pencarian: {summaryData.searchQueries.join(' · ')}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="space-y-1.5 max-w-3xl">
            <div className="font-heading text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Market Intelligence Summary Siap Disusun untuk {portfolioName}
            </div>
            <p className="text-[#475569] dark:text-[#8C95AA] leading-relaxed">
              Komponen ini menarik berita terbaru Bursa Efek Indonesia (IDX) lewat Google Search Grounding, menggabungkan sentimen pasar dengan bahasa persuasif yang mudah dipahami, memetakan dampak langsung ke setiap saham di portofolio Anda, dan menyusun rekomendasi strategi.
              {statusData && !statusData.configured
                ? ' Aktifkan GEMINI_API_KEY di panel Secrets AI Studio untuk memuat analisis Search Grounding live.'
                : ' Klik tombol Muat Summary IDX di kanan atas untuk menghasilkan analisis terkini.'}
            </p>
            {marketSnap?.ihsg && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-[#475569] dark:text-[#8C95AA] pt-0.5">
                <span>
                  IHSG {marketSnap.ihsg.close.toLocaleString('id-ID', { maximumFractionDigits: 2 })} (
                  {formatPct(marketSnap.ihsg.changePct)})
                </span>
                {marketSnap.usdIdr && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>USD/IDR Rp {marketSnap.usdIdr.rate.toLocaleString('id-ID', { maximumFractionDigits: 0 })}</span>
                  </>
                )}
                {marketSnap.latestDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Sesi {marketSnap.latestDate}</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}
