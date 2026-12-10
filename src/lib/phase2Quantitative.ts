import type { StockSummary } from '../context/TerminalContext.tsx';
import { normalCdf, inverseNormalCdf } from './quantModels.ts';
import type { BacktestResultV2 } from '../context/QuantLabContext.tsx';
import type { ReconciledHolding } from './finance.ts';

// ============================================================================
// 1. MODULE 05 (§5.4 / §7) — CONFIGURABLE IDX MARKET RULES & FRAKSI HARGA
// ============================================================================

export interface IdxMarketRulesConfig {
  effectiveDate: string;
  source: string;
  lotSize: number;
  defaultBuyFeePct: number;
  defaultSellFeePct: number;
  defaultSellTaxFinalPct: number;
  settlementCycle: 'T+2';
  tickRules: Array<{ minPrice: number; maxPriceExclusive: number | null; tickSize: number }>;
  araArbSymmetricPct: Array<{ minPrice: number; maxPriceExclusive: number | null; maxMovePct: number }>;
}

export const IDX_MARKET_RULES: IdxMarketRulesConfig = {
  effectiveDate: '2024-01-01',
  source: 'Peraturan Bursa Efek Indonesia II-A & POJK Transaksi Efek',
  lotSize: 100,
  defaultBuyFeePct: 0.0015,
  defaultSellFeePct: 0.0025,
  defaultSellTaxFinalPct: 0.001,
  settlementCycle: 'T+2',
  tickRules: [
    { minPrice: 0, maxPriceExclusive: 200, tickSize: 1 },
    { minPrice: 200, maxPriceExclusive: 500, tickSize: 2 },
    { minPrice: 500, maxPriceExclusive: 2000, tickSize: 5 },
    { minPrice: 2000, maxPriceExclusive: 5000, tickSize: 10 },
    { minPrice: 5000, maxPriceExclusive: null, tickSize: 25 },
  ],
  araArbSymmetricPct: [
    { minPrice: 50, maxPriceExclusive: 200, maxMovePct: 35 },
    { minPrice: 200, maxPriceExclusive: 5000, maxMovePct: 25 },
    { minPrice: 5000, maxPriceExclusive: null, maxMovePct: 20 },
  ],
};

export function resolveIdxFraksiHarga(price: number): number {
  if (!Number.isFinite(price) || price <= 0) return 1;
  for (const r of IDX_MARKET_RULES.tickRules) {
    if (price >= r.minPrice && (r.maxPriceExclusive === null || price < r.maxPriceExclusive)) {
      return r.tickSize;
    }
  }
  return 25;
}

export function roundToIdxTick(price: number, direction: 'NEAREST' | 'UP' | 'DOWN' = 'NEAREST'): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  const tick = resolveIdxFraksiHarga(price);
  if (direction === 'UP') return Math.ceil(price / tick) * tick;
  if (direction === 'DOWN') return Math.floor(price / tick) * tick;
  return Math.round(price / tick) * tick;
}

// ============================================================================
// 2. MODULE 04 (§4.5) — CROSS-SECTIONAL FACTOR RESEARCH ENGINE
// ============================================================================

export type FactorId =
  | 'VALUE'
  | 'QUALITY'
  | 'MOMENTUM'
  | 'LOW_VOLATILITY'
  | 'DIVIDEND_YIELD'
  | 'MULTI_FACTOR_COMPOSITE';

export interface FactorResearchInputStock {
  symbol: string;
  name: string;
  sectorName: string;
  close: number;
  bars: Array<{ date: string; close: number; volume?: number }>;
  fundamentals: {
    per: number | null;
    pbv: number | null;
    roePct: number | null;
    netMarginPct: number | null;
    der: number | null;
    dividendYieldPct: number | null;
    publicationDate?: string | null;
  };
}

export interface FactorQuintileBucket {
  quintile: 'Q1 (Terendah)' | 'Q2' | 'Q3' | 'Q4' | 'Q5 (Tertinggi)';
  quintileIndex: number;
  count: number;
  avgFactorZScore: number;
  avgForwardReturnPct: number;
  medianForwardReturnPct: number;
  symbols: string[];
}

export interface FactorTimeSliceIC {
  evalDate: string;
  forwardEndDate: string;
  sampleCount: number;
  rankIC: number;
  longShortSpreadPct: number;
}

export interface FactorRankedAssetRow {
  rank: number;
  symbol: string;
  name: string;
  sectorName: string;
  rawFactorValue: number;
  zScore: number;
  percentileRank: number;
  quintile: number;
  trailingReturnPct: number | null;
  forwardReturnPct: number | null;
  annualizedVolPct: number | null;
}

export interface FactorResearchResult {
  factorId: FactorId;
  factorLabel: string;
  horizonDays: number;
  lookbackDays: number;
  asOfDate: string;
  sampleSize: number;
  meanRankIC: number;
  icStdDev: number;
  icir: number;
  hitRatePct: number;
  longShortSpreadPct: number;
  monotonicityScore: number;
  factorTurnoverPct: number;
  quintiles: FactorQuintileBucket[];
  icHistory: FactorTimeSliceIC[];
  topRankedStocks: FactorRankedAssetRow[];
  bottomRankedStocks: FactorRankedAssetRow[];
  rankedStocks: FactorRankedAssetRow[];
  methodology: string;
  caveats: string[];
}

function average(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function sampleStd(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = average(arr);
  const v = arr.reduce((s, x) => s + (x - m) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(Math.max(0, v));
}

function computeRanksWithTies(values: number[]): number[] {
  const indexed = values.map((v, idx) => ({ v, idx })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && Math.abs(indexed[j + 1].v - indexed[i].v) < 1e-12) {
      j++;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) {
      ranks[indexed[k].idx] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

export function computeSpearmanRankCorrelation(xs: number[], ys: number[]): number {
  if (xs.length !== ys.length || xs.length < 3) return 0;
  const rx = computeRanksWithTies(xs);
  const ry = computeRanksWithTies(ys);
  const mx = average(rx);
  const my = average(ry);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < rx.length; i++) {
    const ax = rx[i] - mx;
    const ay = ry[i] - my;
    num += ax * ay;
    dx += ax * ax;
    dy += ay * ay;
  }
  if (dx <= 1e-12 || dy <= 1e-12) return 0;
  return Math.max(-1, Math.min(1, num / Math.sqrt(dx * dy)));
}

function extractRawFactorAtIndex(
  stock: FactorResearchInputStock,
  idx: number,
  factorId: FactorId,
  lookbackDays: number
): { raw: number | null; trailingRetPct: number | null; annVolPct: number | null } {
  const bars = stock.bars;
  if (idx < 0 || idx >= bars.length) return { raw: null, trailingRetPct: null, annVolPct: null };
  const closeNow = bars[idx].close;
  if (closeNow <= 0) return { raw: null, trailingRetPct: null, annVolPct: null };

  const lbIdx = Math.max(0, idx - lookbackDays);
  const trailingRetPct =
    idx - lbIdx >= 5 && bars[lbIdx].close > 0 ? ((closeNow / bars[lbIdx].close) - 1) * 100 : null;

  let annVolPct: number | null = null;
  const volStart = Math.max(1, idx - lookbackDays);
  if (idx - volStart >= 10) {
    const rets: number[] = [];
    for (let k = volStart; k <= idx; k++) {
      if (bars[k - 1].close > 0 && bars[k].close > 0) {
        rets.push(bars[k].close / bars[k - 1].close - 1);
      }
    }
    if (rets.length >= 10) {
      annVolPct = sampleStd(rets) * Math.sqrt(252) * 100;
    }
  }

  const f = stock.fundamentals;
  const isBank = stock.sectorName.toLowerCase().includes('keuangan');

  // Strict PIT guard: only use fundamentals if publicationDate is null/unknown or <= bar date
  const barDate = bars[idx].date;
  const pitOk = !f.publicationDate || f.publicationDate <= barDate;
  if (!pitOk && (factorId === 'VALUE' || factorId === 'QUALITY' || factorId === 'DIVIDEND_YIELD')) {
    return { raw: null, trailingRetPct, annVolPct };
  }

  const valScore =
    f.per !== null && f.per > 0 && f.pbv !== null && f.pbv > 0
      ? 50 / Math.max(f.per, 2) + 5 / Math.max(f.pbv, 0.3)
      : f.pbv !== null && f.pbv > 0
        ? 6 / Math.max(f.pbv, 0.3)
        : null;

  const qualScore =
    f.roePct !== null
      ? f.roePct + (f.netMarginPct ?? 0) * 0.4 - (f.der !== null ? (isBank ? Math.max(0, f.der - 8) : f.der * 2.5) : 0)
      : null;

  const lowVolScore = annVolPct !== null && annVolPct > 1 ? 100 / annVolPct : null;
  const divScore = f.dividendYieldPct !== null && f.dividendYieldPct >= 0 ? f.dividendYieldPct : null;

  if (factorId === 'VALUE') return { raw: valScore, trailingRetPct, annVolPct };
  if (factorId === 'QUALITY') return { raw: qualScore, trailingRetPct, annVolPct };
  if (factorId === 'MOMENTUM') return { raw: trailingRetPct, trailingRetPct, annVolPct };
  if (factorId === 'LOW_VOLATILITY') return { raw: lowVolScore, trailingRetPct, annVolPct };
  if (factorId === 'DIVIDEND_YIELD') return { raw: divScore, trailingRetPct, annVolPct };

  // MULTI_FACTOR_COMPOSITE
  const parts: number[] = [];
  if (valScore !== null) parts.push(Math.min(15, Math.max(-5, valScore)) * 2);
  if (qualScore !== null) parts.push(Math.min(50, Math.max(-20, qualScore)) * 0.5);
  if (trailingRetPct !== null) parts.push(Math.min(60, Math.max(-40, trailingRetPct)) * 0.4);
  if (lowVolScore !== null) parts.push(Math.min(10, lowVolScore) * 2.5);
  if (parts.length < 2) return { raw: null, trailingRetPct, annVolPct };
  return { raw: average(parts), trailingRetPct, annVolPct };
}

const FACTOR_LABELS: Record<FactorId, string> = {
  VALUE: 'Value Factor (Inverse PER & PBV PIT)',
  QUALITY: 'Quality Factor (ROE + Net Margin − DER)',
  MOMENTUM: 'Price Momentum Factor (Trailing Return)',
  LOW_VOLATILITY: 'Low Volatility Factor (Inverse Ann. Vol)',
  DIVIDEND_YIELD: 'Dividend Yield Factor',
  MULTI_FACTOR_COMPOSITE: 'Multi-Factor Composite (Value + Quality + Momentum + Low-Vol)',
};

export function computeCrossSectionalFactorResearch(params: {
  stocks: FactorResearchInputStock[];
  factorId: FactorId;
  horizonDays?: number;
  lookbackDays?: number;
}): FactorResearchResult {
  const factorId = params.factorId;
  const horizonDays = Math.max(5, Math.min(126, Math.round(params.horizonDays ?? 21)));
  const lookbackDays = Math.max(15, Math.min(252, Math.round(params.lookbackDays ?? 60)));

  // Collect common trading calendar dates from stocks with sufficient bars
  const usable = params.stocks.filter((s) => s.bars.length >= lookbackDays + horizonDays + 15);
  const dateCounts = new Map<string, number>();
  for (const s of usable) {
    for (const b of s.bars) dateCounts.set(b.date, (dateCounts.get(b.date) ?? 0) + 1);
  }
  const minThreshold = Math.max(3, Math.floor(usable.length * 0.6));
  const commonDates = Array.from(dateCounts.entries())
    .filter(([, cnt]) => cnt >= minThreshold)
    .map(([d]) => d)
    .sort();

  const barIndexBySym = new Map<string, Map<string, number>>();
  for (const s of usable) {
    const m = new Map<string, number>();
    s.bars.forEach((b, i) => m.set(b.date, i));
    barIndexBySym.set(s.symbol, m);
  }

  const latestEvalIdx = Math.max(lookbackDays, commonDates.length - 1 - horizonDays);
  const asOfDate = commonDates[latestEvalIdx] ?? usable[0]?.bars[usable[0].bars.length - 1]?.date ?? new Date().toISOString().slice(0, 10);

  // Build historical non-overlapping evaluation dates for Rank IC & Turnover tracking
  const sliceIndices: number[] = [];
  if (commonDates.length > lookbackDays + horizonDays + 5) {
    let cursor = latestEvalIdx;
    while (cursor >= lookbackDays && sliceIndices.length < 8) {
      sliceIndices.unshift(cursor);
      cursor -= Math.max(horizonDays, 15);
    }
  } else if (commonDates.length > 0) {
    sliceIndices.push(commonDates.length - 1);
  }

  const icHistory: FactorTimeSliceIC[] = [];
  let prevTopQSet: Set<string> | null = null;
  const turnoverSamples: number[] = [];

  for (const evalIdx of sliceIndices) {
    const evalDate = commonDates[evalIdx];
    const fwdIdx = Math.min(commonDates.length - 1, evalIdx + horizonDays);
    const fwdDate = commonDates[fwdIdx];
    const samples: Array<{ symbol: string; raw: number; fwdRetPct: number }> = [];

    for (const st of usable) {
      const iMap = barIndexBySym.get(st.symbol);
      const bIdx = iMap?.get(evalDate);
      const fIdx = iMap?.get(fwdDate);
      if (bIdx === undefined || fIdx === undefined || fIdx <= bIdx) continue;
      const ext = extractRawFactorAtIndex(st, bIdx, factorId, lookbackDays);
      const p0 = st.bars[bIdx].close;
      const p1 = st.bars[fIdx].close;
      if (ext.raw !== null && p0 > 0 && p1 > 0) {
        samples.push({ symbol: st.symbol, raw: ext.raw, fwdRetPct: (p1 / p0 - 1) * 100 });
      }
    }

    if (samples.length >= 5) {
      const rankIC = computeSpearmanRankCorrelation(
        samples.map((x) => x.raw),
        samples.map((x) => x.fwdRetPct)
      );
      const sorted = [...samples].sort((a, b) => a.raw - b.raw);
      const qSize = Math.max(1, Math.floor(sorted.length / 5));
      const q1Ret = average(sorted.slice(0, qSize).map((x) => x.fwdRetPct));
      const q5Slice = sorted.slice(sorted.length - qSize);
      const q5Ret = average(q5Slice.map((x) => x.fwdRetPct));
      icHistory.push({
        evalDate,
        forwardEndDate: fwdDate,
        sampleCount: samples.length,
        rankIC: Number(rankIC.toFixed(4)),
        longShortSpreadPct: Number((q5Ret - q1Ret).toFixed(2)),
      });

      const curTopSet = new Set(q5Slice.map((x) => x.symbol));
      if (prevTopQSet && prevTopQSet.size > 0) {
        let kept = 0;
        curTopSet.forEach((sym) => {
          if (prevTopQSet!.has(sym)) kept++;
        });
        const turnover = (1 - kept / Math.max(curTopSet.size, prevTopQSet.size)) * 100;
        turnoverSamples.push(turnover);
      }
      prevTopQSet = curTopSet;
    }
  }

  // Cross-sectional ranking on latest evaluation slice (with forward returns)
  const latestRowsRaw: Array<{
    stock: FactorResearchInputStock;
    raw: number;
    trailingRetPct: number | null;
    annVolPct: number | null;
    fwdRetPct: number | null;
  }> = [];

  for (const st of params.stocks) {
    const bars = st.bars;
    if (bars.length === 0) continue;
    const evalIdx = Math.max(0, bars.length - 1 - horizonDays);
    const useIdx = bars.length >= lookbackDays + horizonDays + 5 ? evalIdx : bars.length - 1;
    const ext = extractRawFactorAtIndex(st, useIdx, factorId, lookbackDays);
    if (ext.raw === null) continue;
    const p0 = bars[useIdx].close;
    const p1 = bars[Math.min(bars.length - 1, useIdx + horizonDays)].close;
    const fwdRetPct = useIdx < bars.length - 2 && p0 > 0 && p1 > 0 ? (p1 / p0 - 1) * 100 : null;
    latestRowsRaw.push({
      stock: st,
      raw: ext.raw,
      trailingRetPct: ext.trailingRetPct,
      annVolPct: ext.annVolPct,
      fwdRetPct,
    });
  }

  const rawMean = average(latestRowsRaw.map((r) => r.raw));
  const rawStd = Math.max(1e-6, sampleStd(latestRowsRaw.map((r) => r.raw)));
  const sortedDesc = [...latestRowsRaw].sort((a, b) => b.raw - a.raw);
  const totalN = sortedDesc.length;

  const rankedStocks: FactorRankedAssetRow[] = sortedDesc.map((r, idx) => {
    const percentileRank = totalN > 1 ? Number((((totalN - 1 - idx) / (totalN - 1)) * 100).toFixed(1)) : 50;
    const quintile = Math.min(5, Math.max(1, Math.ceil(((totalN - idx) / Math.max(1, totalN)) * 5)));
    const z = Math.max(-3.5, Math.min(3.5, (r.raw - rawMean) / rawStd));
    return {
      rank: idx + 1,
      symbol: r.stock.symbol,
      name: r.stock.name,
      sectorName: r.stock.sectorName,
      rawFactorValue: Number(r.raw.toFixed(3)),
      zScore: Number(z.toFixed(3)),
      percentileRank,
      quintile,
      trailingReturnPct: r.trailingRetPct !== null ? Number(r.trailingRetPct.toFixed(2)) : null,
      forwardReturnPct: r.fwdRetPct !== null ? Number(r.fwdRetPct.toFixed(2)) : null,
      annualizedVolPct: r.annVolPct !== null ? Number(r.annVolPct.toFixed(2)) : null,
    };
  });

  const qLabels: FactorQuintileBucket['quintile'][] = [
    'Q1 (Terendah)',
    'Q2',
    'Q3',
    'Q4',
    'Q5 (Tertinggi)',
  ];

  const quintiles: FactorQuintileBucket[] = [1, 2, 3, 4, 5].map((qIdx) => {
    const items = rankedStocks.filter((r) => r.quintile === qIdx);
    const fwdVals = items.map((x) => x.forwardReturnPct).filter((v): v is number => v !== null);
    return {
      quintile: qLabels[qIdx - 1],
      quintileIndex: qIdx,
      count: items.length,
      avgFactorZScore: Number(average(items.map((x) => x.zScore)).toFixed(3)),
      avgForwardReturnPct: Number(average(fwdVals).toFixed(2)),
      medianForwardReturnPct: Number(median(fwdVals).toFixed(2)),
      symbols: items.map((x) => x.symbol),
    };
  });

  const icVals = icHistory.map((h) => h.rankIC);
  const fallbackRankIC =
    rankedStocks.filter((r) => r.forwardReturnPct !== null).length >= 5
      ? computeSpearmanRankCorrelation(
          rankedStocks.filter((r) => r.forwardReturnPct !== null).map((r) => r.zScore),
          rankedStocks.filter((r) => r.forwardReturnPct !== null).map((r) => r.forwardReturnPct!)
        )
      : 0;

  const meanRankIC = icVals.length > 0 ? average(icVals) : fallbackRankIC;
  const icStdDev = icVals.length >= 2 ? sampleStd(icVals) : 0;
  const icir = icStdDev > 1e-6 ? meanRankIC / icStdDev : 0;
  const hitRatePct =
    icVals.length > 0
      ? (icVals.filter((x) => x > 0).length / icVals.length) * 100
      : meanRankIC > 0
        ? 100
        : 0;
  const longShortSpreadPct =
    quintiles[4].avgForwardReturnPct - quintiles[0].avgForwardReturnPct;
  const monotonicityScore = computeSpearmanRankCorrelation(
    quintiles.map((q) => q.quintileIndex),
    quintiles.map((q) => q.avgForwardReturnPct)
  );
  const factorTurnoverPct = turnoverSamples.length > 0 ? average(turnoverSamples) : 0;

  return {
    factorId,
    factorLabel: FACTOR_LABELS[factorId],
    horizonDays,
    lookbackDays,
    asOfDate,
    sampleSize: totalN,
    meanRankIC: Number(meanRankIC.toFixed(4)),
    icStdDev: Number(icStdDev.toFixed(4)),
    icir: Number(icir.toFixed(3)),
    hitRatePct: Number(hitRatePct.toFixed(1)),
    longShortSpreadPct: Number(longShortSpreadPct.toFixed(2)),
    monotonicityScore: Number(monotonicityScore.toFixed(3)),
    factorTurnoverPct: Number(factorTurnoverPct.toFixed(1)),
    quintiles,
    icHistory,
    topRankedStocks: rankedStocks.slice(0, 8),
    bottomRankedStocks: rankedStocks.slice(-8).reverse(),
    rankedStocks,
    methodology: `Cross-sectional Z-score winsorized (±3.5σ) pada tanggal evaluasi t dengan pengukuran return ke depan (t + ${horizonDays} hari bursa). Spearman Rank IC dihitung terhadap peringkat faktor vs realisasi forward return.`,
    caveats: [
      `Ukuran sampel saat ini ${totalN} emiten aktif di database; potensi survivorship bias tetap ada jika saham delisted historis belum terisi penuh.`,
      'Faktor fundamental (PER, PBV, ROE, DER) menggunakan snapshot point-in-time terbaru yang dipublikasikan sebelum tanggal evaluasi.',
      'Spread Long-Short (Q5 − Q1) bersifat simulasi teoritis (saham BEI memiliki pembatasan short-selling yang ketat di pasar reguler).',
    ],
  };
}

// ============================================================================
// 3. MODULE 04 (§4.6) — QUANTITATIVE SIGNAL MONITOR ENGINE
// ============================================================================

export type QuantSignalDirection = 'LONG' | 'WATCH' | 'REDUCE' | 'FLAT';

export interface QuantSignalRecord {
  signalId: string;
  symbol: string;
  companyName: string;
  sectorName: string;
  lastClose: number;
  lastBarDate: string;
  direction: QuantSignalDirection;
  strength: number; // 0..100 composite score (NOT probability)
  triggerCondition: string;
  expirationRule: string;
  invalidationCondition: string;
  modelVersion: string;
  dataBasis: string;
  rsi14: number | null;
  sma20DistPct: number | null;
  momentum60dPct: number | null;
  atrPct: number | null;
  roePct: number | null;
  per: number | null;
}

export interface QuantSignalMonitorSummary {
  generatedAt: string;
  modelVersion: string;
  universeCount: number;
  longCount: number;
  watchCount: number;
  reduceCount: number;
  flatCount: number;
  signals: QuantSignalRecord[];
  disclaimer: string;
}

function calcSmaAtEnd(values: number[], period: number): number | null {
  if (values.length < period || period <= 0) return null;
  let sum = 0;
  for (let i = values.length - period; i < values.length; i++) sum += values[i];
  return sum / period;
}

function calcRsi14(closes: number[]): number | null {
  if (closes.length < 16) return null;
  let gains = 0;
  let losses = 0;
  const start = closes.length - 14;
  for (let i = start; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  const avgGain = gains / 14;
  const avgLoss = losses / 14;
  if (avgLoss <= 1e-9) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function calcAtrPct(bars: Array<{ high: number; low: number; close: number }>): number | null {
  if (bars.length < 15) return null;
  const trs: number[] = [];
  for (let i = bars.length - 14; i < bars.length; i++) {
    const cur = bars[i];
    const prevClose = bars[i - 1].close;
    const tr = Math.max(cur.high - cur.low, Math.abs(cur.high - prevClose), Math.abs(cur.low - prevClose));
    trs.push(tr);
  }
  const atr = average(trs);
  const lastClose = bars[bars.length - 1].close;
  return lastClose > 0 ? (atr / lastClose) * 100 : null;
}

export function generateQuantSignalMonitor(params: {
  stocks: Array<{
    symbol: string;
    name: string;
    sectorName: string;
    bars: Array<{ date: string; high: number; low: number; close: number; volume?: number }>;
    roePct: number | null;
    per: number | null;
    der: number | null;
    publicationDate?: string | null;
  }>;
}): QuantSignalMonitorSummary {
  const modelVersion = 'wealthrio-sig-2.0.0';
  const signals: QuantSignalRecord[] = [];

  for (const st of params.stocks) {
    if (st.bars.length < 25) continue;
    const closes = st.bars.map((b) => b.close);
    const lastBar = st.bars[st.bars.length - 1];
    const lastClose = lastBar.close;
    const sma20 = calcSmaAtEnd(closes, 20);
    const sma50 = calcSmaAtEnd(closes, Math.min(50, closes.length));
    const rsi14 = calcRsi14(closes);
    const atrPct = calcAtrPct(st.bars);
    const mom60 =
      closes.length > 60 && closes[closes.length - 61] > 0
        ? (lastClose / closes[closes.length - 61] - 1) * 100
        : closes.length > 20 && closes[closes.length - 21] > 0
          ? (lastClose / closes[closes.length - 21] - 1) * 100
          : null;

    const sma20DistPct = sma20 && sma20 > 0 ? ((lastClose / sma20) - 1) * 100 : null;
    const trendAboveSma20 = sma20 !== null && lastClose > sma20;
    const trendGolden = sma20 !== null && sma50 !== null && sma20 > sma50;
    const healthyRsi = rsi14 !== null && rsi14 >= 45 && rsi14 <= 72;
    const overboughtRsi = rsi14 !== null && rsi14 > 78;
    const strongRoe = st.roePct !== null && st.roePct >= 12;
    const reasonablePer = st.per !== null && st.per > 0 && st.per <= 22;

    let score = 35;
    if (trendAboveSma20) score += 18;
    if (trendGolden) score += 14;
    if (healthyRsi) score += 12;
    if (mom60 !== null && mom60 > 3) score += 10;
    if (strongRoe) score += 7;
    if (reasonablePer) score += 4;
    if (overboughtRsi) score -= 18;
    if (sma20DistPct !== null && sma20DistPct < -5) score -= 15;
    const strength = Math.max(0, Math.min(100, Math.round(score)));

    let direction: QuantSignalDirection = 'FLAT';
    let triggerCondition = 'Belum memenuhi konfirmasi tren teknikal maupun fundamental.';
    if (trendAboveSma20 && trendGolden && healthyRsi && strength >= 70) {
      direction = 'LONG';
      triggerCondition = `Close Rp ${lastClose.toLocaleString('id-ID')} > SMA20 & SMA20 > SMA50 · RSI(14)=${rsi14?.toFixed(1) ?? '—'} · Mom=${mom60?.toFixed(1) ?? '—'}%`;
    } else if (overboughtRsi || (sma20DistPct !== null && sma20DistPct < -6 && (mom60 ?? 0) < -8)) {
      direction = 'REDUCE';
      triggerCondition = overboughtRsi
        ? `RSI(14)=${rsi14?.toFixed(1)} jenuh beli (>78) berisiko mean-reversion jangka pendek.`
        : `Breakdown ${sma20DistPct?.toFixed(1)}% di bawah SMA20 dengan momentum negatif (${mom60?.toFixed(1)}%).`;
    } else if (strength >= 52) {
      direction = 'WATCH';
      triggerCondition = `Setup transisi: jarak ke SMA20 ${sma20DistPct?.toFixed(1) ?? '—'}%, tunggu konfirmasi breakout/ROE PIT.`;
    }

    const stopAtrDistance = atrPct ? Math.max(3, Math.min(12, atrPct * 2)) : 6;
    const invalidPrice = roundToIdxTick(lastClose * (1 - stopAtrDistance / 100), 'DOWN');
    const invalidationCondition =
      direction === 'REDUCE'
        ? `Close bertahan > Rp ${roundToIdxTick(lastClose * 1.04, 'UP').toLocaleString('id-ID')} (+4%) atau RSI kembali normal.`
        : `Penutupan harian < Rp ${invalidPrice.toLocaleString('id-ID')} (−${stopAtrDistance.toFixed(1)}% / 2×ATR) atau DER melewati batas.`;

    signals.push({
      signalId: `SIG-${st.symbol}-${lastBar.date.replaceAll('-', '')}`,
      symbol: st.symbol,
      companyName: st.name,
      sectorName: st.sectorName,
      lastClose,
      lastBarDate: lastBar.date,
      direction,
      strength,
      triggerCondition,
      expirationRule: 'Kedaluwarsa dalam 10 hari bursa atau saat penutupan menembus SMA20.',
      invalidationCondition,
      modelVersion,
      dataBasis: `OHLCV s/d ${lastBar.date}${st.publicationDate ? ` · PIT Fin ${st.publicationDate}` : ''}`,
      rsi14: rsi14 !== null ? Number(rsi14.toFixed(1)) : null,
      sma20DistPct: sma20DistPct !== null ? Number(sma20DistPct.toFixed(2)) : null,
      momentum60dPct: mom60 !== null ? Number(mom60.toFixed(2)) : null,
      atrPct: atrPct !== null ? Number(atrPct.toFixed(2)) : null,
      roePct: st.roePct,
      per: st.per,
    });
  }

  signals.sort((a, b) => b.strength - a.strength);

  return {
    generatedAt: new Date().toISOString(),
    modelVersion,
    universeCount: signals.length,
    longCount: signals.filter((s) => s.direction === 'LONG').length,
    watchCount: signals.filter((s) => s.direction === 'WATCH').length,
    reduceCount: signals.filter((s) => s.direction === 'REDUCE').length,
    flatCount: signals.filter((s) => s.direction === 'FLAT').length,
    signals,
    disclaimer:
      'Signal Strength (0–100) mengukur kesesuaian kondisi multi-kriteria teknikal dan fundamental, BUKAN probabilitas keberhasilan trading dan bukan saran eksekusi otomatis.',
  };
}

// ============================================================================
// 4. MODULE 05 (§5.8) — STATISTICAL OVERFITTING AUDIT (PSR, DSR & PBO)
// ============================================================================

export interface BacktestOverfittingAudit {
  observations: number;
  tradesCount: number;
  trialsCount: number;
  observedAnnualSharpe: number;
  observedPeriodSharpe: number;
  skewness: number;
  excessKurtosis: number;
  probabilisticSharpeRatioPct: number | null;
  deflatedSharpeRatioPct: number | null;
  expectedMaxSharpeNullAnnual: number | null;
  probabilityOfBacktestOverfittingPct: number | null;
  oosDegradationRatio: number | null;
  sampleAdequacy: 'ADEQUATE' | 'LIMITED' | 'INSUFFICIENT';
  overfitVerdict: 'ROBUST' | 'CAUTION' | 'HIGH_OVERFIT_RISK' | 'INSUFFICIENT_DATA';
  explanation: string;
  warnings: string[];
}

export function computeBacktestOverfittingMetrics(params: {
  dailyReturns: number[];
  trialsCount?: number;
  numTrades?: number;
  inSampleSharpe?: number | null;
  outOfSampleSharpe?: number | null;
  foldIsScores?: number[];
  foldOosScores?: number[];
  candidateSharpes?: number[];
  benchmarkAnnualSharpe?: number;
}): BacktestOverfittingAudit {
  const rets = params.dailyReturns.filter((r) => Number.isFinite(r));
  const n = rets.length;
  const tradesCount = params.numTrades ?? 0;
  const trialsCount = Math.max(1, Math.round(params.trialsCount ?? 1));
  const benchPeriodSr = (params.benchmarkAnnualSharpe ?? 0) / Math.sqrt(252);
  const warnings: string[] = [];

  if (n < 30) {
    return {
      observations: n,
      tradesCount,
      trialsCount,
      observedAnnualSharpe: 0,
      observedPeriodSharpe: 0,
      skewness: 0,
      excessKurtosis: 0,
      probabilisticSharpeRatioPct: null,
      deflatedSharpeRatioPct: null,
      expectedMaxSharpeNullAnnual: null,
      probabilityOfBacktestOverfittingPct: null,
      oosDegradationRatio: null,
      sampleAdequacy: 'INSUFFICIENT',
      overfitVerdict: 'INSUFFICIENT_DATA',
      explanation: `Sampel hanya ${n} observasi (minimal 30 bar dan idealnya >= 120 bar + >= 20 transaksi untuk uji PSR/DSR).`,
      warnings: ['Data observasi tidak memadai untuk validasi statistik PSR/DSR.'],
    };
  }

  const mean = average(rets);
  const std = Math.max(1e-9, sampleStd(rets));
  const srPeriod = mean / std;
  const srAnnual = srPeriod * Math.sqrt(252);

  // Sample skewness & kurtosis
  let m3 = 0;
  let m4 = 0;
  for (const r of rets) {
    const z = (r - mean) / std;
    m3 += z ** 3;
    m4 += z ** 4;
  }
  const skewness = m3 / n;
  const rawKurtosis = Math.max(1.5, m4 / n);
  const excessKurtosis = rawKurtosis - 3;

  // Bailey & López de Prado (2012) PSR
  const denomVar = Math.max(
    1e-6,
    1 - skewness * srPeriod + ((rawKurtosis - 1) / 4) * srPeriod * srPeriod
  );
  const psrZ = ((srPeriod - benchPeriodSr) * Math.sqrt(n - 1)) / Math.sqrt(denomVar);
  const psrPct = Number((normalCdf(psrZ) * 100).toFixed(2));

  // Deflated Sharpe Ratio (Bailey & López de Prado 2014) for N trials
  let dsrPct: number | null = psrPct;
  let expectedMaxSrNullAnnual: number | null = 0;
  if (trialsCount >= 2) {
    const candSrPeriod = (params.candidateSharpes ?? [])
      .filter((x) => Number.isFinite(x))
      .map((s) => s / Math.sqrt(252));
    const trialVarPeriod =
      candSrPeriod.length >= 3
        ? Math.max(1e-6, sampleStd(candSrPeriod) ** 2)
        : Math.max(1e-5, (1 / Math.max(10, n)) * (1 + 0.1 * trialsCount));
    const trialStdPeriod = Math.sqrt(trialVarPeriod);
    const euler = 0.5772156649;
    const z1 = inverseNormalCdf(1 - 1 / trialsCount);
    const z2 = inverseNormalCdf(1 - 1 / (trialsCount * Math.E));
    const srStarPeriod = trialStdPeriod * ((1 - euler) * z1 + euler * z2);
    expectedMaxSrNullAnnual = Number((srStarPeriod * Math.sqrt(252)).toFixed(3));
    const dsrZ = ((srPeriod - srStarPeriod) * Math.sqrt(n - 1)) / Math.sqrt(denomVar);
    dsrPct = Number((normalCdf(dsrZ) * 100).toFixed(2));
  } else {
    warnings.push('Jumlah trial pencarian parameter (N=1): DSR bernilai setara PSR karena belum ada multiple-testing penalti.');
  }

  // PBO (Probability of Backtest Overfitting) estimation from sub-period / fold OOS rank degradation
  let pboPct: number | null = null;
  const isScores = params.foldIsScores ?? [];
  const oosScores = params.foldOosScores ?? [];

  if (isScores.length >= 2 && isScores.length === oosScores.length) {
    // Sub-period fold degradation + logit estimate across folds
    const degradedCount = oosScores.filter((oos, i) => oos <= 0 || oos < isScores[i] * 0.35).length;
    const avgOos = average(oosScores);
    const pboFromFolds = (degradedCount / oosScores.length) * 100;
    const rankPenalty = avgOos < 0 ? 15 : 0;
    pboPct = Number(Math.min(99, Math.max(2, pboFromFolds + rankPenalty)).toFixed(1));
  } else if (n >= 120) {
    // Partition return series into 6 equal blocks -> compute block Sharpe ratios & check persistence across halves
    const S = 6;
    const blockLen = Math.floor(n / S);
    const blockSrs: number[] = [];
    for (let b = 0; b < S; b++) {
      const slice = rets.slice(b * blockLen, (b + 1) * blockLen);
      const bm = average(slice);
      const bs = sampleStd(slice);
      blockSrs.push(bs > 1e-8 ? (bm / bs) * Math.sqrt(252) : 0);
    }
    const trialPenaltyFactor = Math.min(1.5, Math.log10(Math.max(1, trialsCount)) * 0.35);
    const negativeBlocks = blockSrs.filter((x) => x <= trialPenaltyFactor * 0.25).length;
    pboPct = Number(Math.min(98, Math.max(5, (negativeBlocks / S) * 100)).toFixed(1));
  } else {
    warnings.push('Periode terlalu pendek (<120 bar atau <2 fold) untuk estimasi CSCV/PBO yang stabil.');
  }

  let oosDegRatio: number | null = null;
  if (
    params.inSampleSharpe !== undefined &&
    params.inSampleSharpe !== null &&
    params.outOfSampleSharpe !== undefined &&
    params.outOfSampleSharpe !== null &&
    Math.abs(params.inSampleSharpe) > 0.05
  ) {
    oosDegRatio = Number((params.outOfSampleSharpe / params.inSampleSharpe).toFixed(3));
  }

  let sampleAdequacy: BacktestOverfittingAudit['sampleAdequacy'] = 'ADEQUATE';
  if (n < 60 || (tradesCount > 0 && tradesCount < 15)) {
    sampleAdequacy = 'INSUFFICIENT';
    warnings.push(`Ukuran sampel terbatas (${n} bar, ${tradesCount} transaksi): risiko varians estimasi tinggi.`);
  } else if (n < 120 || (tradesCount > 0 && tradesCount < 30)) {
    sampleAdequacy = 'LIMITED';
    warnings.push(`Sampel moderat (${n} bar, ${tradesCount} transaksi): konfirmasi out-of-sample tambahan disarankan.`);
  }

  let overfitVerdict: BacktestOverfittingAudit['overfitVerdict'] = 'ROBUST';
  if (sampleAdequacy === 'INSUFFICIENT') {
    overfitVerdict = 'CAUTION';
  }
  if ((dsrPct !== null && dsrPct < 50) || (pboPct !== null && pboPct >= 50) || (oosDegRatio !== null && oosDegRatio < 0.4)) {
    overfitVerdict = 'HIGH_OVERFIT_RISK';
  } else if ((dsrPct !== null && dsrPct < 80) || (pboPct !== null && pboPct >= 30)) {
    overfitVerdict = 'CAUTION';
  }

  const explanation =
    overfitVerdict === 'ROBUST'
      ? `Strategi mempertahankan PSR ${psrPct.toFixed(1)}% dan DSR ${dsrPct?.toFixed(1) ?? '—'}% setelah penalti ${trialsCount} percobaan${pboPct !== null ? ` dengan estimasi PBO ${pboPct.toFixed(1)}%` : ''}.`
      : overfitVerdict === 'HIGH_OVERFIT_RISK'
        ? `Peringatan Overfitting: DSR turun ke ${dsrPct?.toFixed(1) ?? '—'}% (ambang batas acak ${expectedMaxSrNullAnnual?.toFixed(2) ?? '0'} Sharpe) atau PBO mencapai ${pboPct?.toFixed(1) ?? '—'}%. Performa historis berisiko berasal dari data-snooping.`
        : `Status kehati-hatian: DSR ${dsrPct?.toFixed(1) ?? '—'}% dan PBO ${pboPct?.toFixed(1) ?? '—'}% memerlukan pengujian out-of-sample lebih panjang.`;

  return {
    observations: n,
    tradesCount,
    trialsCount,
    observedAnnualSharpe: Number(srAnnual.toFixed(3)),
    observedPeriodSharpe: Number(srPeriod.toFixed(4)),
    skewness: Number(skewness.toFixed(3)),
    excessKurtosis: Number(excessKurtosis.toFixed(3)),
    probabilisticSharpeRatioPct: psrPct,
    deflatedSharpeRatioPct: dsrPct,
    expectedMaxSharpeNullAnnual: expectedMaxSrNullAnnual,
    probabilityOfBacktestOverfittingPct: pboPct,
    oosDegradationRatio: oosDegRatio,
    sampleAdequacy,
    overfitVerdict,
    explanation,
    warnings,
  };
}

// ============================================================================
// 5. MODULE 06 (§6.8) — MULTI-STRATEGY PORTFOLIO AGGREGATOR
// ============================================================================

export interface StrategyComponentInput {
  runId: string;
  name: string;
  weightPct: number;
  equityCurve: Array<{ date: string; portfolioValue: number }>;
}

export interface MultiStrategyAggregationResult {
  totalCapitalAllocatedIdr: number;
  overlappingDatesCount: number;
  startDate: string;
  endDate: string;
  blendedTotalReturnPct: number;
  blendedCagrPct: number;
  blendedAnnualVolPct: number;
  blendedSharpeRatio: number;
  blendedSortinoRatio: number;
  blendedMaxDrawdownPct: number;
  weightedStandaloneAvgVolPct: number;
  diversificationBenefitPct: number;
  strategyCorrelations: { names: string[]; matrix: number[][] };
  blendedEquityCurve: Array<{ date: string; blendedValueIdr: number; blendedReturnPct: number; drawdownPct: number }>;
  componentsSummary: Array<{
    runId: string;
    name: string;
    normalizedWeightPct: number;
    standaloneReturnPct: number;
    standaloneVolPct: number;
    standaloneSharpe: number;
  }>;
  antiDoubleCountNote: string;
}

export function aggregateMultiStrategyPortfolios(params: {
  strategies: StrategyComponentInput[];
  totalCapitalIdr: number;
  riskFreeAnnual?: number;
}): MultiStrategyAggregationResult {
  const rf = params.riskFreeAnnual ?? 0.06;
  const totalCap = Math.max(1_000_000, params.totalCapitalIdr);
  const valid = params.strategies.filter((s) => s.equityCurve.length >= 5 && s.weightPct > 0);
  if (valid.length < 2) {
    throw new Error('Pilih minimal 2 hasil backtest dengan bobot > 0 dan minimal 5 tanggal ekuitas.');
  }

  const rawWeightSum = valid.reduce((s, x) => s + x.weightPct, 0);
  const normWeights = valid.map((x) => x.weightPct / rawWeightSum);

  // Align strictly on intersecting dates so strategies are evaluated synchronously
  const maps = valid.map((s) => new Map(s.equityCurve.map((pt) => [pt.date, pt.portfolioValue])));
  const commonDates = valid[0].equityCurve
    .map((pt) => pt.date)
    .filter((dt) => maps.every((m) => m.has(dt)))
    .sort();

  if (commonDates.length < 5) {
    throw new Error('Tanggal antar backtest yang dipilih kurang beririsan (minimal 5 tanggal bersamaan).');
  }

  // Build daily return matrix (each strategy rebased to 1.0 of its single-capital slice -> zero capital double-counting)
  const retsByStrategy: number[][] = valid.map((_s, sIdx) => {
    const m = maps[sIdx];
    const rets: number[] = [];
    for (let i = 1; i < commonDates.length; i++) {
      const p0 = m.get(commonDates[i - 1])!;
      const p1 = m.get(commonDates[i])!;
      rets.push(p0 > 0 ? p1 / p0 - 1 : 0);
    }
    return rets;
  });

  // Daily rebalanced blend (normalized allocation weights sum to 1.0 of totalCap)
  const blendedDailyRets: number[] = [];
  const blendedEquityCurve: MultiStrategyAggregationResult['blendedEquityCurve'] = [
    {
      date: commonDates[0],
      blendedValueIdr: Math.round(totalCap),
      blendedReturnPct: 0,
      drawdownPct: 0,
    },
  ];
  let curNav = totalCap;
  let peakNav = totalCap;
  let maxDdPct = 0;

  for (let t = 0; t < commonDates.length - 1; t++) {
    let rMix = 0;
    for (let sIdx = 0; sIdx < valid.length; sIdx++) {
      rMix += normWeights[sIdx] * retsByStrategy[sIdx][t];
    }
    blendedDailyRets.push(rMix);
    curNav = curNav * (1 + rMix);
    if (curNav > peakNav) peakNav = curNav;
    const dd = peakNav > 0 ? ((curNav / peakNav) - 1) * 100 : 0;
    if (dd < maxDdPct) maxDdPct = dd;
    blendedEquityCurve.push({
      date: commonDates[t + 1],
      blendedValueIdr: Math.round(curNav),
      blendedReturnPct: Number((((curNav / totalCap) - 1) * 100).toFixed(2)),
      drawdownPct: Number(dd.toFixed(2)),
    });
  }

  const days = Math.max(
    1,
    (new Date(commonDates[commonDates.length - 1]).getTime() - new Date(commonDates[0]).getTime()) /
      86_400_000
  );
  const years = Math.max(days / 365.25, 1 / 252);
  const obsPerYear = Math.max(12, blendedDailyRets.length / years);
  const rfPeriod = rf / obsPerYear;

  const meanB = average(blendedDailyRets);
  const stdB = Math.max(1e-9, sampleStd(blendedDailyRets));
  const blendedAnnVolPct = stdB * Math.sqrt(obsPerYear) * 100;
  const blendedSharpe = ((meanB - rfPeriod) / stdB) * Math.sqrt(obsPerYear);
  const downsideB = Math.sqrt(
    average(blendedDailyRets.map((r) => Math.min(0, r - rfPeriod) ** 2))
  );
  const blendedSortino = downsideB > 1e-9 ? ((meanB - rfPeriod) / downsideB) * Math.sqrt(obsPerYear) : 0;
  const blendedTotalRetPct = (curNav / totalCap - 1) * 100;
  const blendedCagrPct = (Math.pow(Math.max(0.01, curNav / totalCap), 1 / years) - 1) * 100;

  // Standalone summaries & pairwise strategy correlation
  const componentsSummary = valid.map((s, idx) => {
    const rArr = retsByStrategy[idx];
    const m = average(rArr);
    const sd = Math.max(1e-9, sampleStd(rArr));
    const annVol = sd * Math.sqrt(obsPerYear) * 100;
    const shp = ((m - rfPeriod) / sd) * Math.sqrt(obsPerYear);
    const v0 = maps[idx].get(commonDates[0])!;
    const v1 = maps[idx].get(commonDates[commonDates.length - 1])!;
    const tot = v0 > 0 ? (v1 / v0 - 1) * 100 : 0;
    return {
      runId: s.runId,
      name: s.name,
      normalizedWeightPct: Number((normWeights[idx] * 100).toFixed(1)),
      standaloneReturnPct: Number(tot.toFixed(2)),
      standaloneVolPct: Number(annVol.toFixed(2)),
      standaloneSharpe: Number(shp.toFixed(2)),
    };
  });

  const weightedAvgVol = componentsSummary.reduce(
    (s, c) => s + (c.normalizedWeightPct / 100) * c.standaloneVolPct,
    0
  );
  const diversificationBenefitPct =
    weightedAvgVol > 0 ? ((weightedAvgVol - blendedAnnVolPct) / weightedAvgVol) * 100 : 0;

  const matrix: number[][] = valid.map((_, i) =>
    valid.map((__, j) => {
      if (i === j) return 1;
      const a = retsByStrategy[i];
      const b = retsByStrategy[j];
      const ma = average(a);
      const mb = average(b);
      let num = 0;
      let da = 0;
      let db = 0;
      for (let t = 0; t < a.length; t++) {
        num += (a[t] - ma) * (b[t] - mb);
        da += (a[t] - ma) ** 2;
        db += (b[t] - mb) ** 2;
      }
      return da > 0 && db > 0 ? Number((num / Math.sqrt(da * db)).toFixed(3)) : 0;
    })
  );

  return {
    totalCapitalAllocatedIdr: Math.round(totalCap),
    overlappingDatesCount: commonDates.length,
    startDate: commonDates[0],
    endDate: commonDates[commonDates.length - 1],
    blendedTotalReturnPct: Number(blendedTotalRetPct.toFixed(2)),
    blendedCagrPct: Number(blendedCagrPct.toFixed(2)),
    blendedAnnualVolPct: Number(blendedAnnVolPct.toFixed(2)),
    blendedSharpeRatio: Number(blendedSharpe.toFixed(2)),
    blendedSortinoRatio: Number(blendedSortino.toFixed(2)),
    blendedMaxDrawdownPct: Number(maxDdPct.toFixed(2)),
    weightedStandaloneAvgVolPct: Number(weightedAvgVol.toFixed(2)),
    diversificationBenefitPct: Number(diversificationBenefitPct.toFixed(1)),
    strategyCorrelations: {
      names: valid.map((s) => s.name),
      matrix,
    },
    blendedEquityCurve,
    componentsSummary,
    antiDoubleCountNote:
      'Modal gabungan dinormalisasi 100% terhadap totalCapitalIdr (bukan penjumlahan modal masing-masing strategi) agar pengembalian tidak terhitung ganda.',
  };
}

// ============================================================================
// 6. MODULE 07 (§7.8–7.12) — RISK LIMITS, MACRO TRANSMISSION & 12-PART REPORT
// ============================================================================

export type RiskAlertSeverity = 'OK' | 'WATCH' | 'WARNING' | 'CRITICAL';

export interface RiskLimitPolicy {
  maxVolatilityPct: number;
  maxSingleStockPct: number;
  maxSectorPct: number;
  maxDrawdownPct: number;
  maxVar95Pct: number;
  maxDaysToLiquidate: number;
  watchTriggerRatio: number; // default 0.85
}

export interface RiskLimitAlertItem {
  limitId: string;
  ruleName: string;
  severity: RiskAlertSeverity;
  actualValue: number;
  limitValue: number;
  unit: string;
  utilizationPct: number;
  affectedPositions: string[];
  evidence: string;
  suggestedInvestigation: string;
}

export interface RiskLimitEvaluationResult {
  evaluatedAt: string;
  overallStatus: RiskAlertSeverity;
  criticalCount: number;
  warningCount: number;
  watchCount: number;
  okCount: number;
  items: RiskLimitAlertItem[];
}

export function evaluatePortfolioRiskLimits(params: {
  policy: RiskLimitPolicy;
  holdings: ReconciledHolding[];
  stocks: StockSummary[];
  annualizedVolatilityPct: number;
  maxDrawdownPct: number;
  var95Pct: number;
}): RiskLimitEvaluationResult {
  const { policy, holdings, stocks } = params;
  const active = holdings.filter((h) => h.units > 0 && (h.weightPct ?? 0) > 0);
  const stockMap = new Map(stocks.map((s) => [s.symbol.toUpperCase(), s]));

  const classify = (actual: number, limit: number): RiskAlertSeverity => {
    if (limit <= 0) return 'OK';
    const ratio = actual / limit;
    if (ratio >= 1.25) return 'CRITICAL';
    if (ratio >= 1.0) return 'WARNING';
    if (ratio >= policy.watchTriggerRatio) return 'WATCH';
    return 'OK';
  };

  // 1. Volatility
  const volSev = classify(params.annualizedVolatilityPct, policy.maxVolatilityPct);
  // 2. Single Stock
  const sortedStocks = [...active].sort((a, b) => (b.weightPct ?? 0) - (a.weightPct ?? 0));
  const topStock = sortedStocks[0];
  const topStockW = topStock?.weightPct ?? 0;
  const stockSev = classify(topStockW, policy.maxSingleStockPct);

  // 3. Sector concentration
  const secTotals = new Map<string, number>();
  for (const h of active) {
    secTotals.set(h.sectorName, (secTotals.get(h.sectorName) ?? 0) + (h.weightPct ?? 0));
  }
  const sortedSecs = Array.from(secTotals.entries()).sort((a, b) => b[1] - a[1]);
  const topSecName = sortedSecs[0]?.[0] ?? '—';
  const topSecW = sortedSecs[0]?.[1] ?? 0;
  const secSev = classify(topSecW, policy.maxSectorPct);

  // 4. Max Drawdown magnitude
  const ddMag = Math.abs(params.maxDrawdownPct);
  const ddSev = classify(ddMag, policy.maxDrawdownPct);

  // 5. Daily VaR 95% magnitude
  const varMag = Math.abs(params.var95Pct);
  const varSev = classify(varMag, policy.maxVar95Pct);

  // 6. Worst Days-to-Liquidate (@10% ADV participation)
  let maxDtl = 0;
  const slowExitSymbols: string[] = [];
  for (const h of active) {
    const st = stockMap.get(h.symbol.toUpperCase());
    const adv = st?.tradingValue && st.tradingValue > 0 ? st.tradingValue : null;
    const mv = h.marketValue ?? 0;
    const dtl = adv ? mv / (adv * 0.1) : 0;
    if (dtl > maxDtl) maxDtl = dtl;
    if (dtl >= policy.maxDaysToLiquidate * policy.watchTriggerRatio) {
      slowExitSymbols.push(`${h.symbol} (${dtl.toFixed(1)}h)`);
    }
  }
  const liqSev = classify(maxDtl, policy.maxDaysToLiquidate);

  const items: RiskLimitAlertItem[] = [
    {
      limitId: 'LIMIT_VOL',
      ruleName: 'Batas Volatilitas Tahunan Portofolio',
      severity: volSev,
      actualValue: Number(params.annualizedVolatilityPct.toFixed(2)),
      limitValue: policy.maxVolatilityPct,
      unit: '% p.a.',
      utilizationPct: Number(((params.annualizedVolatilityPct / Math.max(0.1, policy.maxVolatilityPct)) * 100).toFixed(1)),
      affectedPositions: sortedStocks.slice(0, 3).map((s) => s.symbol),
      evidence: `Volatilitas terukur ${params.annualizedVolatilityPct.toFixed(2)}% vs batas ${policy.maxVolatilityPct.toFixed(1)}%.`,
      suggestedInvestigation:
        volSev === 'OK'
          ? 'Volatilitas terkendali dalam batas toleransi.'
          : 'Evaluasi pangkas bobot saham berbeta/volatilitas tinggi atau tambah porsi kas RDN.',
    },
    {
      limitId: 'LIMIT_SINGLE_STOCK',
      ruleName: 'Batas Konsentrasi Saham Tunggal',
      severity: stockSev,
      actualValue: Number(topStockW.toFixed(1)),
      limitValue: policy.maxSingleStockPct,
      unit: '% bobot',
      utilizationPct: Number(((topStockW / Math.max(0.1, policy.maxSingleStockPct)) * 100).toFixed(1)),
      affectedPositions: sortedStocks
        .filter((s) => (s.weightPct ?? 0) >= policy.maxSingleStockPct * policy.watchTriggerRatio)
        .map((s) => `${s.symbol} (${(s.weightPct ?? 0).toFixed(1)}%)`),
      evidence: topStock
        ? `Posisi terbesar ${topStock.symbol} memegang ${topStockW.toFixed(1)}% dari total ekuitas (batas ${policy.maxSingleStockPct}%).`
        : 'Belum ada posisi aktif.',
      suggestedInvestigation:
        stockSev === 'OK'
          ? 'Ukuran posisi tunggal terdiversifikasi.'
          : `Gunakan Rebalancing Planner untuk memangkas kelebihan bobot ${topStock?.symbol ?? ''}.`,
    },
    {
      limitId: 'LIMIT_SECTOR',
      ruleName: 'Batas Konsentrasi Sektor Tunggal',
      severity: secSev,
      actualValue: Number(topSecW.toFixed(1)),
      limitValue: policy.maxSectorPct,
      unit: '% sektor',
      utilizationPct: Number(((topSecW / Math.max(0.1, policy.maxSectorPct)) * 100).toFixed(1)),
      affectedPositions: active.filter((h) => h.sectorName === topSecName).map((h) => h.symbol),
      evidence: `Sektor dominan "${topSecName}" mencakup ${topSecW.toFixed(1)}% bobot (batas ${policy.maxSectorPct}%).`,
      suggestedInvestigation:
        secSev === 'OK'
          ? 'Eksposur sektor masih merata.'
          : `Kurangi korelasi sektoral di "${topSecName}" dan alokasikan ke sektor defensif non-siklikal.`,
    },
    {
      limitId: 'LIMIT_MAX_DD',
      ruleName: 'Batas Maximum Drawdown Historis',
      severity: ddSev,
      actualValue: Number(ddMag.toFixed(2)),
      limitValue: policy.maxDrawdownPct,
      unit: '% DD',
      utilizationPct: Number(((ddMag / Math.max(0.1, policy.maxDrawdownPct)) * 100).toFixed(1)),
      affectedPositions: sortedStocks.slice(0, 3).map((s) => s.symbol),
      evidence: `Penurunan terdalam dari puncak -${ddMag.toFixed(2)}% (butuh +${(((1 / Math.max(0.05, 1 - ddMag / 100)) - 1) * 100).toFixed(1)}% return untuk BEP; batas ${policy.maxDrawdownPct}%).`,
      suggestedInvestigation:
        ddSev === 'OK'
          ? 'Kedalaman drawdown historis berada dalam koridor pelestarian modal.'
          : 'Aktifkan trailing stop / turunkan eksposur beta pada saham siklikal.',
    },
    {
      limitId: 'LIMIT_VAR95',
      ruleName: 'Batas Historical VaR 95% Harian',
      severity: varSev,
      actualValue: Number(varMag.toFixed(2)),
      limitValue: policy.maxVar95Pct,
      unit: '% / hari',
      utilizationPct: Number(((varMag / Math.max(0.1, policy.maxVar95Pct)) * 100).toFixed(1)),
      affectedPositions: sortedStocks.slice(0, 3).map((s) => s.symbol),
      evidence: `Risiko ekor harian 95% sebesar -${varMag.toFixed(2)}% per hari bursa (batas -${policy.maxVar95Pct.toFixed(1)}%).`,
      suggestedInvestigation:
        varSev === 'OK'
          ? 'Eksposur risiko ekor harian berada di bawah batas harian.'
          : 'Periksa kontributor Marginal VaR terbesar pada tabel Euler Decomposition di bawah.',
    },
    {
      limitId: 'LIMIT_LIQUIDITY',
      ruleName: 'Batas Days-to-Liquidate (@10% ADV)',
      severity: liqSev,
      actualValue: Number(maxDtl.toFixed(2)),
      limitValue: policy.maxDaysToLiquidate,
      unit: 'hari',
      utilizationPct: Number(((maxDtl / Math.max(0.1, policy.maxDaysToLiquidate)) * 100).toFixed(1)),
      affectedPositions: slowExitSymbols,
      evidence:
        maxDtl > 0
          ? `Posisi paling lambat membutuhkan ${maxDtl.toFixed(2)} hari bursa untuk keluar @10% ADV (batas ${policy.maxDaysToLiquidate} hari).`
          : 'Semua posisi keluar <= 1 hari atau data ADV belum terisi.',
      suggestedInvestigation:
        liqSev === 'OK'
          ? 'Likuiditas pasar sekunder mencukupi untuk exit bertahap.'
          : 'Hindari menambah posisi pada saham ber-ADV tipis; pecah eksekusi menjadi beberapa hari bursa.',
    },
  ];

  const criticalCount = items.filter((i) => i.severity === 'CRITICAL').length;
  const warningCount = items.filter((i) => i.severity === 'WARNING').length;
  const watchCount = items.filter((i) => i.severity === 'WATCH').length;
  const okCount = items.filter((i) => i.severity === 'OK').length;

  const overallStatus: RiskAlertSeverity =
    criticalCount > 0 ? 'CRITICAL' : warningCount > 0 ? 'WARNING' : watchCount > 0 ? 'WATCH' : 'OK';

  return {
    evaluatedAt: new Date().toISOString(),
    overallStatus,
    criticalCount,
    warningCount,
    watchCount,
    okCount,
    items,
  };
}

export interface JointMacroStressRequest {
  ihsgShockPct: number;
  usdIdrShockPct: number;
  biRateShiftBps: number;
  advHaircutPct: number;
  crisisCorrelationMultiplier: number; // e.g., 1.35 amplifies co-movement in tail stress
}

export interface JointMacroStressResult {
  scenarioLabel: string;
  portfolioImpactPct: number;
  portfolioImpactIdr: number;
  postStressEquityIdr: number;
  liquidityStressedPositions: number;
  capitalAtRiskPct: number;
  recoveryReturnRequiredPct: number;
  sectorImpacts: Array<{ sectorName: string; weightPct: number; impactPct: number; impactIdr: number }>;
  positionImpacts: Array<{ symbol: string; sectorName: string; impactPct: number; impactIdr: number; stressedDaysToExit: number | null }>;
  methodologyNote: string;
}

export function computeCorrelatedStressAndMacroTransmission(params: {
  holdings: ReconciledHolding[];
  stocks: StockSummary[];
  portfolioBeta: number;
  shock: JointMacroStressRequest;
}): JointMacroStressResult {
  const active = params.holdings.filter((h) => h.units > 0 && (h.marketValue ?? 0) > 0);
  const stockMap = new Map(stocksMapEntries(params.stocks));
  const corrMult = Math.max(1.0, Math.min(2.0, params.shock.crisisCorrelationMultiplier));
  const betaBase = Math.max(0.4, params.portfolioBeta || 1.0);
  const advKeepRatio = Math.max(0.15, 1 - params.shock.advHaircutPct / 100);

  let totalMv = 0;
  let totalImpactIdr = 0;
  let liquidityStressedPositions = 0;
  const secAgg = new Map<string, { weightPct: number; impactIdr: number; mv: number }>();
  const positionImpacts: JointMacroStressResult['positionImpacts'] = [];

  for (const h of active) {
    const mv = h.marketValue ?? 0;
    totalMv += mv;
    const secLow = h.sectorName.toLowerCase();
    const isBank = secLow.includes('keuangan');
    const isCommodity = secLow.includes('energi') || secLow.includes('bahan baku');
    const isPropertyTech = secLow.includes('properti') || secLow.includes('teknologi');

    const rateSensitivity = isBank ? -0.012 : isPropertyTech ? -0.025 : -0.014;
    const fxSensitivity = isCommodity ? 0.25 : isPropertyTech ? -0.65 : -0.35; // weak IDR helps USD commodity earners, hurts importers/growth
    const rateComponent = (params.shock.biRateShiftBps / 100) * (rateSensitivity * 100);
    const fxComponent = params.shock.usdIdrShockPct * fxSensitivity;
    const eqComponent = params.shock.ihsgShockPct * betaBase;

    // Non-independence amplifier: crisis tail correlation compresses diversification benefit
    const combinedRaw = eqComponent + rateComponent + fxComponent;
    const impactPct = combinedRaw < 0 ? combinedRaw * corrMult : combinedRaw;
    const impactIdr = mv * (impactPct / 100);
    totalImpactIdr += impactIdr;

    const st = stockMap.get(h.symbol.toUpperCase());
    const adv = st?.tradingValue && st.tradingValue > 0 ? st.tradingValue : null;
    const stressedDtl = adv ? (mv * Math.max(0.3, 1 + impactPct / 100)) / (adv * advKeepRatio * 0.1) : null;
    if (stressedDtl !== null && stressedDtl > 3.0) liquidityStressedPositions++;

    positionImpacts.push({
      symbol: h.symbol,
      sectorName: h.sectorName,
      impactPct: Number(impactPct.toFixed(2)),
      impactIdr: Math.round(impactIdr),
      stressedDaysToExit: stressedDtl !== null ? Number(stressedDtl.toFixed(2)) : null,
    });

    const curSec = secAgg.get(h.sectorName) ?? { weightPct: 0, impactIdr: 0, mv: 0 };
    curSec.weightPct += h.weightPct ?? 0;
    curSec.impactIdr += impactIdr;
    curSec.mv += mv;
    secAgg.set(h.sectorName, curSec);
  }

  const portImpactPct = totalMv > 0 ? (totalImpactIdr / totalMv) * 100 : 0;
  const lossMagFrac = Math.min(0.95, Math.max(0, -portImpactPct / 100));
  const recoveryRequired = lossMagFrac > 0 ? (lossMagFrac / (1 - lossMagFrac)) * 100 : 0;

  return {
    scenarioLabel: `IHSG ${params.shock.ihsgShockPct >= 0 ? '+' : ''}${params.shock.ihsgShockPct}% · USD/IDR ${params.shock.usdIdrShockPct >= 0 ? '+' : ''}${params.shock.usdIdrShockPct}% · BI Rate ${params.shock.biRateShiftBps >= 0 ? '+' : ''}${params.shock.biRateShiftBps}bps · ADV -${params.shock.advHaircutPct}%`,
    portfolioImpactPct: Number(portImpactPct.toFixed(2)),
    portfolioImpactIdr: Math.round(totalImpactIdr),
    postStressEquityIdr: Math.max(0, Math.round(totalMv + totalImpactIdr)),
    liquidityStressedPositions,
    capitalAtRiskPct: Number((lossMagFrac * 100).toFixed(2)),
    recoveryReturnRequiredPct: Number(recoveryRequired.toFixed(2)),
    sectorImpacts: Array.from(secAgg.entries())
      .map(([sectorName, v]) => ({
        sectorName,
        weightPct: Number(v.weightPct.toFixed(1)),
        impactPct: Number((v.mv > 0 ? (v.impactIdr / v.mv) * 100 : 0).toFixed(2)),
        impactIdr: Math.round(v.impactIdr),
      }))
      .sort((a, b) => a.impactIdr - b.impactIdr),
    positionImpacts: positionImpacts.sort((a, b) => a.impactIdr - b.impactIdr),
    methodologyNote: `Simulasi Multi-Shock Gabungan mengalikan shock ekuitas, suku bunga, dan nilai tukar dengan faktor korelasi krisis ×${corrMult.toFixed(2)} (shock tidak diasumsikan independen).`,
  };
}

function stocksMapEntries(stocks: StockSummary[]): Array<[string, StockSummary]> {
  return stocks.map((s) => [s.symbol.toUpperCase(), s]);
}

export interface TwelvePartRiskInsightReport {
  generatedAt: string;
  portfolioName: string;
  sections: Array<{
    index: number;
    title: string;
    content: string;
  }>;
}

export function build12PartRiskIntelligenceReport(params: {
  portfolioName: string;
  annualizedVolPct: number;
  beta: number | null;
  maxDrawdownPct: number;
  var95Pct: number;
  cvar95Pct: number;
  hhi: number;
  topStockSymbol: string;
  topStockWeightPct: number;
  topSectorName: string;
  topSectorWeightPct: number;
  limitEval: RiskLimitEvaluationResult;
  observations: number;
}): TwelvePartRiskInsightReport {
  const recoveryPct =
    Math.abs(params.maxDrawdownPct) > 0.1
      ? ((1 / Math.max(0.05, 1 - Math.abs(params.maxDrawdownPct) / 100) - 1) * 100).toFixed(1)
      : '0.0';

  const breached = params.limitEval.items.filter((i) => i.severity !== 'OK');

  return {
    generatedAt: new Date().toISOString(),
    portfolioName: params.portfolioName,
    sections: [
      {
        index: 1,
        title: '1. What Happened (Kondisi Risiko Aktual)',
        content: `Portofolio "${params.portfolioName}" mencatat volatilitas tahunan ${params.annualizedVolPct.toFixed(2)}%, Beta vs IHSG ${params.beta?.toFixed(2) ?? '—'}, Maximum Drawdown ${params.maxDrawdownPct.toFixed(2)}%, dan VaR 95% harian ${params.var95Pct.toFixed(2)}% (CVaR ${params.cvar95Pct.toFixed(2)}%).`,
      },
      {
        index: 2,
        title: '2. Why It Happened (Penyebab Utama)',
        content: `Profil fluktuasi sangat dipengaruhi oleh konsentrasi pada emiten terbesar ${params.topStockSymbol} (${params.topStockWeightPct.toFixed(1)}%) dan sektor "${params.topSectorName}" (${params.topSectorWeightPct.toFixed(1)}%) dengan indeks konsentrasi HHI ${params.hhi.toFixed(3)}.`,
      },
      {
        index: 3,
        title: '3. Main Risk Drivers (Penggerak Risiko)',
        content:
          breached.length > 0
            ? `${breached.length} ambang batas terindikasi ${breached.map((b) => `${b.ruleName} [${b.severity}]`).join('; ')}.`
            : 'Seluruh 6 batas risiko utama (Volatilitas, Saham Tunggal, Sektor, Drawdown, VaR, Likuiditas) berada pada status OK.',
      },
      {
        index: 4,
        title: '4. Portfolio Impact (Dampak terhadap Modal)',
        content: `Berdasarkan penurunan maksimum ${Math.abs(params.maxDrawdownPct).toFixed(2)}%, diperlukan imbal hasil pemulihan non-linear sebesar +${recoveryPct}% agar ekuitas kembali ke puncak sebelumnya.`,
      },
      {
        index: 5,
        title: '5. Alternative Explanation (Penjelasan Alternatif)',
        content: `Korelasi antar saham cenderung melonjak pada saat market sell-off sehingga diversifikasi berdasarkan jumlah emiten (HHI ${params.hhi.toFixed(3)}) dapat menyempit ketika volatilitas sistemik IHSG meningkat.`,
      },
      {
        index: 6,
        title: '6. Risk Severity (Tingkat Keparahan)',
        content: `Status Agregat Sistem Batas Risiko: ${params.limitEval.overallStatus} (${params.limitEval.criticalCount} Critical, ${params.limitEval.warningCount} Warning, ${params.limitEval.watchCount} Watch).`,
      },
      {
        index: 7,
        title: '7. Potential Mitigation (Opsi Mitigasi)',
        content: `Pertimbangkan rebalancing bertahap menuju target Minimum Variance / Equal Risk Contribution serta menyiapkan kas RDN untuk meredam volatilitas portofolio.`,
      },
      {
        index: 8,
        title: '8. Trade-Off (Konsekuensi Pilihan)',
        content: `Penurunan eksposur saham siklikal ber-beta tinggi mengurangi downside VaR dan drawdown, namun berpotensi menahan partisipasi upside saat IHSG reli cepat.`,
      },
      {
        index: 9,
        title: '9. Evidence (Bukti Kuantitatif)',
        content: `Dihitung dari ${params.observations} hari bursa historis di PostgreSQL: Vol ${params.annualizedVolPct.toFixed(2)}%, VaR95 ${params.var95Pct.toFixed(2)}%, Top Stock ${params.topStockSymbol} ${params.topStockWeightPct.toFixed(1)}%.`,
      },
      {
        index: 10,
        title: '10. Confidence (Keyakinan Statistik)',
        content:
          params.observations >= 120
            ? `Tinggi (${params.observations} observasi harian memenuhi kelayakan kovarians & VaR historis).`
            : `Moderat/Terbatas (${params.observations} observasi harian; disarankan >= 120 hari untuk stabilitas kovarians).`,
      },
      {
        index: 11,
        title: '11. Data Limitation (Keterbatasan Data)',
        content: `Mengandalkan harga penutupan harian dan ADV hari terakhir tanpa data order book intrahari ataupun aset pribadi di luar portofolio WealthTerminal.`,
      },
      {
        index: 12,
        title: '12. Recommended Monitoring Action (Tindakan Pemantauan)',
        content: `Simpan Risk Snapshot secara berkala untuk melacak tren VaR & Drawdown dan lakukan tinjauan limit setiap rebalancing bulanan.`,
      },
    ],
  };
}
