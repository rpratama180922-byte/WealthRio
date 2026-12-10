import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { Upload, Trash2, AlertCircle, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import {
  MetricStrip,
  Panel,
  SectionHeader,
  StatusTextBadge,
} from '../ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR } from '../../lib/finance.ts';
import type { SmartMoneyStockAnalysis } from './smartMoneyTypes.ts';

interface SmartMoneyBrokerL2TabProps {
  symbol: string;
  availableSymbols: Array<{ symbol: string; name: string }>;
  onSelectSymbol: (sym: string) => void;
  stockAnalysis: SmartMoneyStockAnalysis | null;
  onImportBrokerCsv: (symbol: string, csv: string) => Promise<void>;
  onClearBrokerFlow: (symbol: string) => Promise<void>;
  onImportOrderFlowCsv: (symbol: string, csv: string) => Promise<void>;
  onClearOrderFlow: (symbol: string) => Promise<void>;
}

const SAMPLE_BROKER_CSV_FORMAT = [
  'date,broker_code,buy_value,sell_value,buy_volume,sell_volume',
  '2026-12-01,AK,14500000000,1800000000,1450000,180000',
  '2026-12-01,ZP,9200000000,2400000000,920000,240000',
  '2026-12-01,YP,1200000000,8600000000,120000,860000',
  '2026-12-02,AK,11800000000,900000000,1180000,90000',
  '2026-12-02,BK,7400000000,1100000000,740000,110000',
].join('\n');

const SAMPLE_L2_CSV_FORMAT = [
  'bidVolume,askVolume,buyInitiatedVolume,sellInitiatedVolume,bidPrice,askPrice',
  '45000,18000,32000,11000,9850,9875',
  '52000,21000,38000,14500,9875,9900',
].join('\n');

export function SmartMoneyBrokerL2Tab({
  symbol,
  availableSymbols,
  onSelectSymbol,
  stockAnalysis,
  onImportBrokerCsv,
  onClearBrokerFlow,
  onImportOrderFlowCsv,
  onClearOrderFlow,
}: SmartMoneyBrokerL2TabProps) {
  const [brokerCsv, setBrokerCsv] = useState('');
  const [l2Csv, setL2Csv] = useState('');
  const [importingBroker, setImportingBroker] = useState(false);
  const [importingL2, setImportingL2] = useState(false);

  const brk = stockAnalysis?.brokerFlow;
  const l2 = stockAnalysis?.orderFlowL2;

  const chartData = [
    ...(brk?.topBuyers ?? []).slice(0, 5).map((b) => ({
      broker: b.brokerCode,
      netValue: Math.round(b.netValueIdr / 1e9 * 100) / 100,
    })),
    ...(brk?.topSellers ?? []).slice(0, 5).map((b) => ({
      broker: b.brokerCode,
      netValue: Math.round(b.netValueIdr / 1e9 * 100) / 100,
    })),
  ];

  const handleBrokerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brokerCsv.trim()) return;
    setImportingBroker(true);
    try {
      await onImportBrokerCsv(symbol, brokerCsv);
    } finally {
      setImportingBroker(false);
    }
  };

  const handleL2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!l2Csv.trim()) return;
    setImportingL2(true);
    try {
      await onImportOrderFlowCsv(symbol, l2Csv);
    } finally {
      setImportingL2(false);
    }
  };

  return (
    <div className="space-y-3 min-w-0">
      <Panel className="wt-panel-pad">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="sm-broker-sym" className="text-[11px] font-semibold uppercase tracking-wider text-[var(--wt-muted)]">
              Emiten Target Impor
            </label>
            <select
              id="sm-broker-sym"
              value={symbol}
              onChange={(e) => onSelectSymbol(e.target.value)}
              className="wt-select !h-8 font-mono font-semibold"
            >
              {availableSymbols.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>
            <StatusTextBadge
              label={brk?.isAvailable ? 'BROKER SUMMARY: AVAILABLE' : 'BROKER SUMMARY: DATA NOT AVAILABLE'}
              tone={brk?.isAvailable ? 'positive' : 'warning'}
            />
            <StatusTextBadge
              label={l2?.isAvailable ? 'ORDER BOOK L2: AVAILABLE' : 'ORDER BOOK L2: DATA NOT AVAILABLE'}
              tone={l2?.isAvailable ? 'positive' : 'warning'}
            />
          </div>
          <p className="text-[11px] text-[var(--wt-muted)]">
            WealthRio tidak pernah mengarang kode broker KSEI atau kedalaman Bid/Ask L2.
          </p>
        </div>
      </Panel>

      {/* Honest Broker Flow Metrics Display */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title={`Broker Summary Riil (KSEI / BEI) — ${symbol}`}
          meta={[brk?.status ?? 'DATA NOT AVAILABLE']}
          actions={
            brk?.isAvailable ? (
              <button
                type="button"
                onClick={() => onClearBrokerFlow(symbol)}
                className="wt-btn-secondary !h-7 !px-2.5 text-[11px] text-[#B91C1C] dark:text-[#F87171] whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3 h-3" />
                <span>Hapus Data Broker</span>
              </button>
            ) : undefined
          }
        />
        {!brk?.isAvailable ? (
          <div className="p-4 flex items-start gap-2.5 text-xs text-[var(--wt-muted)]">
            <AlertCircle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-mono font-semibold text-[#92400E] dark:text-[#F59E0B]">
                DATA NOT AVAILABLE — Broker Flow Riil Belum Tersedia
              </div>
              <p>{brk?.explanation ?? 'Impor CSV/JSON Broker Summary di bawah jika Anda memiliki catatan transaksi broker resmi (AK, ZP, YP, BK, dll.). Seluruh metrik Top-3/5/10 Net Flow tetap null hingga data riil diimpor.'}</p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <MetricStrip
              columns={6}
              items={[
                { label: 'Klasifikasi', value: brk.classification, subValue: `Skor ${brk.score?.toFixed(1) ?? '—'}`, tone: (brk.score ?? 0) >= 15 ? 'positive' : (brk.score ?? 0) <= -15 ? 'negative' : 'neutral' },
                { label: 'Top-3 Net Flow', value: formatCompactIDR(brk.top3NetFlowIdr), subValue: `Top-1: ${formatCompactIDR(brk.topNetBuy)}`, tone: (brk.top3NetFlowIdr ?? 0) >= 0 ? 'positive' : 'negative' },
                { label: 'Top-5 / Top-10 Net', value: formatCompactIDR(brk.top5NetFlowIdr), subValue: `Top-10: ${formatCompactIDR(brk.top10NetFlowIdr)}`, tone: (brk.top5NetFlowIdr ?? 0) >= 0 ? 'positive' : 'negative' },
                { label: 'Persistensi Top-1', value: `${brk.brokerPersistenceDays ?? 0} hari`, subValue: `Dari ${brk.daysCount ?? 0} sesi`, tone: 'neutral' },
                { label: 'Konsentrasi Top-3', value: brk.brokerConcentrationPct !== null ? `${brk.brokerConcentrationPct.toFixed(1)}%` : '—', subValue: `B/S Ratio ${brk.buySellRatio?.toFixed(2) ?? '—'}`, tone: 'neutral' },
                { label: 'Avg Buy Cost Proxy', value: brk.avgBuyCostProxy !== null ? formatIDR(brk.avgBuyCostProxy) : '—', subValue: brk.brokerRotation ?? '', tone: 'neutral' },
              ]}
            />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 px-3 pb-3">
              <div className="lg:col-span-6 h-[220px] min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                    <XAxis dataKey="broker" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} unit="M" />
                    <Tooltip
                      formatter={(v) => [`Rp ${Number(v ?? 0).toFixed(2)} M`, 'Net Flow']}
                      contentStyle={{ backgroundColor: '#0F172A', border: '1px solid #334155', borderRadius: 6, fontSize: 11, color: '#F1F5F9' }}
                    />
                    <Bar dataKey="netValue" radius={[2, 2, 0, 0]}>
                      {chartData.map((d, i) => (
                        <Cell key={i} fill={d.netValue >= 0 ? '#16A34A' : '#EF4444'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="border border-[var(--wt-border)] rounded p-2.5">
                  <div className="text-[10.5px] font-semibold uppercase text-[#166534] dark:text-[#22C55E] mb-1.5">
                    Top Net Buyers
                  </div>
                  <div className="space-y-1 font-mono tabular-nums text-[11px]">
                    {brk.topBuyers.slice(0, 5).map((b) => (
                      <div key={b.brokerCode} className="flex justify-between">
                        <span className="font-semibold">{b.brokerCode}</span>
                        <span className="text-[#166534] dark:text-[#22C55E]">{formatCompactIDR(b.netValueIdr)}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="border border-[var(--wt-border)] rounded p-2.5">
                  <div className="text-[10.5px] font-semibold uppercase text-[#B91C1C] dark:text-[#F87171] mb-1.5">
                    Top Net Sellers
                  </div>
                  <div className="space-y-1 font-mono tabular-nums text-[11px]">
                    {brk.topSellers.slice(0, 5).map((b) => (
                      <div key={b.brokerCode} className="flex justify-between">
                        <span className="font-semibold">{b.brokerCode}</span>
                        <span className="text-[#B91C1C] dark:text-[#F87171]">{formatCompactIDR(b.netValueIdr)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Panel>

      {/* Honest L2 Order Flow Status */}
      <Panel className="overflow-hidden">
        <SectionHeader
          title={`Order Book Level-2 & Trade Tick (OBI / OFI) — ${symbol}`}
          meta={[l2?.status ?? 'DATA NOT AVAILABLE']}
          actions={
            l2?.isAvailable ? (
              <button
                type="button"
                onClick={() => onClearOrderFlow(symbol)}
                className="wt-btn-secondary !h-7 !px-2.5 text-[11px] text-[#B91C1C] dark:text-[#F87171] whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3 h-3" />
                <span>Hapus Data L2</span>
              </button>
            ) : undefined
          }
        />
        {!l2?.isAvailable ? (
          <div className="p-4 flex items-start gap-2.5 text-xs text-[var(--wt-muted)]">
            <AlertCircle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
            <div>
              <div className="font-mono font-semibold text-[#92400E] dark:text-[#F59E0B]">
                DATA NOT AVAILABLE — Order Book Level-2 Belum Tersedia
              </div>
              <p className="mt-0.5">{l2?.explanation ?? 'Metrik OBI, OFI, Aggressive Buy Ratio, dan Bid-Ask Spread bernilai null karena kedalaman L2 tidak direkonstruksi secara palsu dari OHLCV.'}</p>
            </div>
          </div>
        ) : (
          <MetricStrip
            columns={4}
            items={[
              { label: 'Klasifikasi L2', value: l2.classification, subValue: 'Snapshot Terimpor', tone: (l2.obi ?? 0) >= 0.15 ? 'positive' : (l2.obi ?? 0) <= -0.15 ? 'negative' : 'neutral' },
              { label: 'Order Book Imbalance (OBI)', value: l2.obi !== null ? l2.obi.toFixed(3) : '—', subValue: 'Rentang -1.0 s.d. +1.0', tone: (l2.obi ?? 0) >= 0 ? 'positive' : 'negative' },
              { label: 'Order Flow Imbalance (OFI)', value: l2.ofi !== null ? l2.ofi.toLocaleString('id-ID') : '—', subValue: `Agg. Buy Ratio ${l2.aggressiveBuyRatio !== null ? (l2.aggressiveBuyRatio * 100).toFixed(1) + '%' : '—'}`, tone: 'neutral' },
              { label: 'Bid-Ask Spread', value: l2.spreadBps !== null ? `${l2.spreadBps.toFixed(1)} bps` : '—', subValue: 'Rata-rata snapshot', tone: 'neutral' },
            ]}
          />
        )}
      </Panel>

      {/* Manual CSV Importers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 min-w-0">
        <Panel className="overflow-hidden">
          <SectionHeader
            title="Impor CSV Broker Summary Riil"
            meta={['Kolom: date, broker_code, buy_value, sell_value, buy_volume, sell_volume']}
            actions={
              <button
                type="button"
                onClick={() => setBrokerCsv(SAMPLE_BROKER_CSV_FORMAT)}
                className="wt-btn-secondary !h-7 !px-2 text-[10.5px] whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3 h-3" />
                <span>Isi Contoh Format Uji</span>
              </button>
            }
          />
          <form onSubmit={handleBrokerSubmit} className="wt-panel-pad space-y-2.5 text-xs">
            <textarea
              rows={6}
              value={brokerCsv}
              onChange={(e) => setBrokerCsv(e.target.value)}
              placeholder={SAMPLE_BROKER_CSV_FORMAT}
              aria-label="CSV Broker Summary"
              className="wt-input w-full !h-auto py-2 font-mono text-[11px]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10.5px] text-[var(--wt-muted)]">
                Data disimpan per workspace user &amp; emiten {symbol}.
              </span>
              <button
                type="submit"
                disabled={importingBroker || !brokerCsv.trim()}
                className="wt-btn-primary !h-8 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{importingBroker ? 'Mengimpor...' : `Impor Broker ${symbol}`}</span>
              </button>
            </div>
          </form>
        </Panel>

        <Panel className="overflow-hidden">
          <SectionHeader
            title="Impor CSV Order Book Level-2"
            meta={['Kolom: bidVolume, askVolume, buyInitiatedVolume, sellInitiatedVolume, bidPrice, askPrice']}
            actions={
              <button
                type="button"
                onClick={() => setL2Csv(SAMPLE_L2_CSV_FORMAT)}
                className="wt-btn-secondary !h-7 !px-2 text-[10.5px] whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3 h-3" />
                <span>Isi Contoh Format Uji</span>
              </button>
            }
          />
          <form onSubmit={handleL2Submit} className="wt-panel-pad space-y-2.5 text-xs">
            <textarea
              rows={6}
              value={l2Csv}
              onChange={(e) => setL2Csv(e.target.value)}
              placeholder={SAMPLE_L2_CSV_FORMAT}
              aria-label="CSV Order Book L2"
              className="wt-input w-full !h-auto py-2 font-mono text-[11px]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10.5px] text-[var(--wt-muted)]">
                {l2?.isAvailable ? (
                  <span className="inline-flex items-center gap-1 text-[#166534] dark:text-[#22C55E]">
                    <CheckCircle2 className="w-3 h-3" /> Feed L2 aktif untuk {symbol}
                  </span>
                ) : (
                  'Kosongkan jika tidak memakai snapshot L2 eksternal.'
                )}
              </span>
              <button
                type="submit"
                disabled={importingL2 || !l2Csv.trim()}
                className="wt-btn-primary !h-8 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{importingL2 ? 'Mengimpor...' : `Impor L2 ${symbol}`}</span>
              </button>
            </div>
          </form>
        </Panel>
      </div>
    </div>
  );
}
