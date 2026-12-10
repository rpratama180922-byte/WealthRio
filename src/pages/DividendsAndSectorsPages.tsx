import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTerminal } from '../context/TerminalContext.tsx';
import { fetchJson } from '../lib/apiClient.ts';
import {
  Panel,
  SectionHeader,
  PageHeader,
  MetricStrip,
  SegmentedControl,
  TableSkeleton,
} from '../components/ui/TerminalPrimitives.tsx';
import { formatIDR, formatCompactIDR, formatPct } from '../lib/finance.ts';
import type { UnifiedEventItem } from '../lib/phase1Intelligence.ts';
import {
  AnalyticalViewsBar,
  FinancialBarChart,
  FinancialScatterChart,
  FinancialTreemap,
} from '../components/charts/index.ts';

interface DividendEventRow {
  id: string;
  symbol: string;
  companyName: string;
  fiscalYear: number;
  dividendType: string;
  dps: number;
  cumDate: string | null;
  exDate: string;
  recordingDate: string | null;
  paymentDate: string | null;
  currentPrice: number | null;
  yieldPct: number | null;
}

interface CorporateActionRow {
  id: string;
  symbol: string;
  companyName: string;
  actionType: string;
  effectiveDate: string;
  description: string;
}

// 1. /dividends — Dividend Calendar, Net Yield (10% PPh Final), YoC & Corporate Actions
export function DividendsPage() {
  const { activePortfolio, settings } = useTerminal();
  const [divList, setDivList] = useState<DividendEventRow[]>([]);
  const [actionsList, setActionsList] = useState<CorporateActionRow[]>([]);
  const [unifiedEvents, setUnifiedEvents] = useState<UnifiedEventItem[]>([]);
  const [eventCategoryFilter, setEventCategoryFilter] = useState<'ALL' | 'CORPORATE' | 'MACRO_REGULATORY' | 'MARKET_ANOMALY'>('ALL');
  const [eventSeverityFilter, setEventSeverityFilter] = useState<'ALL' | 'HIGH' | 'MODERATE' | 'LOW'>('ALL');
  const [loading, setLoading] = useState(true);
  const [onlyMyHoldings, setOnlyMyHoldings] = useState(false);

  useEffect(() => {
    Promise.all([
      fetchJson<{ dividends?: DividendEventRow[]; corporateActions?: CorporateActionRow[] }>('/api/market/dividends'),
      fetchJson<{ events?: UnifiedEventItem[] }>('/api/v1/intelligence/events-center').catch(() => ({ events: [] })),
    ])
      .then(([d, evRes]) => {
        if (d.dividends) setDivList(d.dividends);
        if (d.corporateActions) setActionsList(d.corporateActions);
        if (Array.isArray(evRes.events)) setUnifiedEvents(evRes.events);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const heldMap = useMemo(() => {
    const m = new Map<string, { units: number; avgCost: number }>();
    for (const h of activePortfolio?.summary.holdings ?? []) {
      if (h.units > 0) m.set(h.symbol, { units: h.units, avgCost: h.avgCost });
    }
    return m;
  }, [activePortfolio]);

  const filteredDivs = useMemo(
    () => (onlyMyHoldings ? divList.filter((d) => heldMap.has(d.symbol)) : divList),
    [divList, onlyMyHoldings, heldMap]
  );

  const filteredUnifiedEvents = useMemo(
    () =>
      unifiedEvents.filter((ev) => {
        if (eventCategoryFilter !== 'ALL' && ev.category !== eventCategoryFilter) return false;
        if (eventSeverityFilter !== 'ALL' && ev.severity !== eventSeverityFilter) return false;
        if (onlyMyHoldings && ev.symbol && !heldMap.has(ev.symbol)) return false;
        return true;
      }),
    [unifiedEvents, eventCategoryFilter, eventSeverityFilter, onlyMyHoldings, heldMap]
  );

  const summary = activePortfolio?.summary;
  const estAnnualGrossDiv = useMemo(() => {
    let total = 0;
    const latestBySym = new Map<string, number>();
    for (const d of divList) {
      if (!latestBySym.has(d.symbol)) latestBySym.set(d.symbol, d.dps);
    }
    for (const [sym, pos] of heldMap.entries()) {
      const dps = latestBySym.get(sym) ?? 0;
      total += dps * pos.units;
    }
    return total;
  }, [divList, heldMap]);

  const estTax = estAnnualGrossDiv * settings.dividendTaxPct;
  const estNet = estAnnualGrossDiv - estTax;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Jadwal Dividen & Corporate Action Saham BEI"
        subtitle="Jangan lewatkan tanggal Cum-Date hingga Payment Date—hitung estimasi passive income bersih setelah pajak dengan mudah."
        actions={
          <label className="flex items-center gap-2 text-xs cursor-pointer text-[#0F172A] dark:text-[#F1F5F9]">
            <input type="checkbox" checked={onlyMyHoldings} onChange={(e) => setOnlyMyHoldings(e.target.checked)} />
            <span>Hanya Emiten di Portofolio Saya</span>
          </label>
        }
      />

      <MetricStrip
        columns={4}
        items={[
          { label: 'Dividen Terealisasi (Buku Besar)', value: formatIDR(summary?.dividendIncome), tone: 'positive' },
          { label: 'Proyeksi Dividen Tahunan (Bruto)', value: formatIDR(estAnnualGrossDiv) },
          { label: `Pajak Dividen (${(settings.dividendTaxPct * 100).toFixed(0)}%)`, value: formatIDR(estTax) },
          {
            label: 'Proyeksi Dividen Tahunan (Neto)',
            value: formatIDR(estNet),
            tone: 'positive',
            subValue:
              summary && summary.equityValue > 0 ? `Portofolio Yield: ${((estNet / summary.equityValue) * 100).toFixed(2)}%` : undefined,
          },
        ]}
      />

      <Panel>
        <SectionHeader title="Jadwal & Riwayat Dividen Tunai BEI" meta={[`${filteredDivs.length} Peristiwa Dividen`]} />
        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="wt-table-head">
                  <th className="text-left px-4 py-2.5 font-medium">Emiten</th>
                  <th className="text-left px-3 py-2.5 font-medium">Periode</th>
                  <th className="text-left px-3 py-2.5 font-medium">Cum-Date</th>
                  <th className="text-left px-3 py-2.5 font-medium">Ex-Date</th>
                  <th className="text-left px-3 py-2.5 font-medium">Payment Date</th>
                  <th className="text-right px-3 py-2.5 font-medium">DPS (Bruto)</th>
                  <th className="text-right px-3 py-2.5 font-medium">Yield / YoC</th>
                  <th className="text-right px-4 py-2.5 font-medium">Est. Neto Portofolio</th>
                </tr>
              </thead>
              <tbody>
                {filteredDivs.map((d) => {
                  const held = heldMap.get(d.symbol);
                  const yoc = held && held.avgCost > 0 ? (d.dps / held.avgCost) * 100 : null;
                  const netRecv = held ? held.units * d.dps * (1 - settings.dividendTaxPct) : null;
                  return (
                    <tr key={d.id} className="wt-table-row">
                      <td className="px-4 py-2.5">
                        <Link
                          to={`/stocks/${d.symbol}`}
                          className="font-mono font-semibold text-[var(--wt-blue)] hover:underline"
                        >
                          {d.symbol}
                        </Link>
                        <div className="text-[11px] text-[#475569] dark:text-[#8C95AA] truncate max-w-[160px]">
                          {d.companyName}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        FY{d.fiscalYear} · {d.dividendType}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">{d.cumDate ?? '—'}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">{d.exDate}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">{d.paymentDate ?? '—'}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium">{formatIDR(d.dps)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        <div className="text-[#065F46] dark:text-[#1FD195]">{d.yieldPct ? `${d.yieldPct.toFixed(2)}%` : '—'}</div>
                        {yoc !== null && <div className="text-[10px] text-[#475569] dark:text-[#8C95AA]">YoC: {yoc.toFixed(2)}%</div>}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {netRecv !== null ? formatIDR(netRecv) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel>
        <SectionHeader title="Aksi Korporasi Non-Dividen (Stock Split, Rights Issue, Bonus)" />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-4 py-2.5 font-medium">Tanggal Efektif</th>
                <th className="text-left px-3 py-2.5 font-medium">Emiten</th>
                <th className="text-left px-3 py-2.5 font-medium">Jenis Aksi</th>
                <th className="text-left px-4 py-2.5 font-medium">Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {actionsList.map((ca) => (
                <tr key={ca.id} className="wt-table-row">
                  <td className="px-4 py-2.5 font-mono tabular-nums">{ca.effectiveDate}</td>
                  <td className="px-3 py-2.5 font-mono font-semibold text-[var(--wt-blue)]">
                    <Link to={`/stocks/${ca.symbol}`} className="hover:underline">{ca.symbol}</Link>
                  </td>
                  <td className="px-3 py-2.5 font-mono">{ca.actionType}</td>
                  <td className="px-4 py-2.5">{ca.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Unified Event Intelligence Center (Module 09) */}
      <Panel testId="unified-event-center-panel">
        <SectionHeader
          title="Pusat Intelijen Peristiwa Terpadu (Korporasi · Makro/Regulasi · Anomali Pasar)"
          meta={[`${filteredUnifiedEvents.length} Peristiwa Terdeteksi`]}
          actions={
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <SegmentedControl
                value={eventCategoryFilter}
                onChange={setEventCategoryFilter}
                ariaLabel="Filter kategori peristiwa"
                options={[
                  { value: 'ALL', label: 'Semua' },
                  { value: 'CORPORATE', label: 'Korporasi' },
                  { value: 'MACRO_REGULATORY', label: 'Makro & BI' },
                  { value: 'MARKET_ANOMALY', label: 'Anomali Pasar' },
                ]}
              />
              <label htmlFor="ev-sev-filter" className="sr-only">Filter Severitas Peristiwa</label>
              <select
                id="ev-sev-filter"
                value={eventSeverityFilter}
                onChange={(e) => setEventSeverityFilter(e.target.value as typeof eventSeverityFilter)}
                className="wt-select"
              >
                <option value="ALL">Semua Severitas</option>
                <option value="HIGH">HIGH Impact</option>
                <option value="MODERATE">MODERATE</option>
                <option value="LOW">LOW</option>
              </select>
            </div>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-4 py-2.5 font-medium">Tanggal</th>
                <th className="text-left px-3 py-2.5 font-medium">Kategori / Emiten</th>
                <th className="text-left px-3 py-2.5 font-medium">Peristiwa &amp; Dampak</th>
                <th className="text-left px-3 py-2.5 font-medium">Severitas</th>
                <th className="text-right px-4 py-2.5 font-medium">Analisis Kuantitatif</th>
              </tr>
            </thead>
            <tbody>
              {filteredUnifiedEvents.slice(0, 35).map((ev) => (
                <tr key={ev.id} className="wt-table-row">
                  <td className="px-4 py-2.5 font-mono tabular-nums whitespace-nowrap">{ev.eventDate}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <div className="font-mono text-[11px] font-semibold">
                      {ev.symbol ? (
                        <Link to={`/stocks/${ev.symbol}`} className="text-[var(--wt-blue)] hover:underline">
                          {ev.symbol}
                        </Link>
                      ) : (
                        'MAKRO ID'
                      )}
                      {ev.inActivePortfolio && (
                        <span className="ml-1.5 text-[#065F46] dark:text-[#1FD195]">· Portofolio</span>
                      )}
                    </div>
                    <div className="text-[10.5px] text-[#475569] dark:text-[#8C95AA]">{ev.category}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{ev.title}</div>
                    <div className="text-[11px] text-[#475569] dark:text-[#8C95AA]">{ev.description}</div>
                  </td>
                  <td
                    className={`px-3 py-2.5 font-mono text-[11px] font-semibold whitespace-nowrap ${
                      ev.severity === 'HIGH'
                        ? 'text-[#B91C1C] dark:text-[#F05A66]'
                        : ev.severity === 'MODERATE'
                          ? 'text-[#92400E] dark:text-[#E5A93B]'
                          : 'text-[#475569] dark:text-[#8C95AA]'
                    }`}
                  >
                    {ev.severity}
                    {ev.metricBadge ? ` · ${ev.metricBadge}` : ''}
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    {ev.canRunEventStudy && ev.symbol ? (
                      <Link
                        to={`/research?tab=forensics&symbol=${encodeURIComponent(ev.symbol)}&eventDate=${encodeURIComponent(ev.eventDate)}`}
                        className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline"
                      >
                        Uji Event Study CAR →
                      </Link>
                    ) : (
                      <Link to="/markets" className="text-[11px] text-[#475569] dark:text-[#8C95AA] hover:underline">
                        Lihat Regime Makro →
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
              {filteredUnifiedEvents.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-4 text-center text-[#475569] dark:text-[#8C95AA]">
                    Tidak ada peristiwa yang cocok dengan filter kategori/severitas saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// 2. /sectors — 11 IDX-IC Sector Intelligence, Rotation Heatmap & Portfolio Exposure
interface SectorItem {
  code: string;
  name: string;
  nameId: string;
  stockCount: number;
  totalMarketCap: number;
  avgDailyPct: number;
  avg1MPct: number;
  avg3MPct: number;
  avg1YPct: number;
  avgPer: number | null;
  avgPbv: number | null;
  avgRoePct: number | null;
  avgDividendYieldPct: number | null;
  topPerformer: { symbol: string; ret1M: number } | null;
  weakPerformer: { symbol: string; ret1M: number } | null;
}

export function SectorsPage() {
  const { activePortfolio } = useTerminal();
  const [sectorsData, setSectorsData] = useState<SectorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSector, setSelectedSector] = useState<string | null>(null);

  useEffect(() => {
    fetchJson<{ sectors?: SectorItem[] }>('/api/market/sectors')
      .then((d) => {
        if (d.sectors) setSectorsData(d.sectors);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const portfolioSectorWeight = useMemo(() => {
    const m = new Map<string, number>();
    for (const h of activePortfolio?.summary.holdings ?? []) {
      if (h.weightPct && h.weightPct > 0) {
        m.set(h.sectorName, (m.get(h.sectorName) ?? 0) + h.weightPct);
      }
    }
    return m;
  }, [activePortfolio]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sector Rotation — Peta Kinerja 11 Sektor BEI"
        subtitle="Klik sektor pada treemap, scatter rotasi, atau grafik batang untuk cross-filter matriks valuasi & eksposur portofolio."
      />

      <AnalyticalViewsBar
        scope="sectors"
        currentFilters={{ selectedSector: selectedSector ?? undefined }}
        activeFilterLabels={selectedSector ? [`Sektor: ${selectedSector}`] : []}
        onApplyView={(f) => setSelectedSector(f.selectedSector ?? null)}
        onResetFilters={() => setSelectedSector(null)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel>
          <SectionHeader title="Treemap Kapitalisasi & Kinerja 11 Sektor IDX-IC" meta={['Klik untuk Cross-Filter']} />
          <div className="p-3">
            <FinancialTreemap
              loading={loading}
              height={320}
              selectedNodeId={selectedSector}
              nodes={sectorsData.map((s) => ({
                id: s.nameId,
                name: s.nameId,
                value: s.totalMarketCap,
                changePct: s.avg1MPct,
                meta: `${s.stockCount} emiten · 1T: ${formatPct(s.avg1YPct)}`,
              }))}
              onSelectNode={(n) => setSelectedSector((prev) => (prev === n.id ? null : n.id))}
              exportFilename="WealthTerminal_Sectors_Treemap"
              testId="sectors-treemap-chart"
            />
          </div>
        </Panel>

        <Panel>
          <SectionHeader title="Kuadran Rotasi Sektor (1 Bulan % vs 3 Bulan %)" meta={['Ukuran = Market Cap']} />
          <div className="p-3">
            <FinancialScatterChart
              loading={loading}
              height={320}
              xLabel="Return 1 Bulan"
              yLabel="Return 3 Bulan"
              xSuffix="%"
              ySuffix="%"
              highlightId={selectedSector}
              points={sectorsData.map((s) => ({
                id: s.nameId,
                label: s.code,
                group: s.nameId,
                x: s.avg1MPct,
                y: s.avg3MPct,
                size: s.totalMarketCap,
                meta: `1T: ${formatPct(s.avg1YPct)} · Avg PER: ${s.avgPer ? `${s.avgPer.toFixed(1)}x` : '—'}`,
              }))}
              onPointClick={(pt) => setSelectedSector((prev) => (prev === pt.id ? null : pt.id))}
              exportFilename="WealthTerminal_Sectors_Rotation"
              testId="sectors-rotation-scatter"
            />
          </div>
        </Panel>
      </div>

      <Panel>
        <SectionHeader title="Performa & Rotasi Lintas 11 Sektor IDX-IC" meta={['Return Rata-rata 1B, 3B, 1T']} />
        <div className="p-3">
          <FinancialBarChart
            loading={loading}
            horizontal
            height={360}
            highlightCategory={selectedSector}
            categories={sectorsData.map((s) => s.nameId)}
            series={[
              { name: '1 Bulan (%)', values: sectorsData.map((s) => Number(s.avg1MPct.toFixed(2))), color: '#3B82F6' },
              { name: '3 Bulan (%)', values: sectorsData.map((s) => Number(s.avg3MPct.toFixed(2))), color: '#22D3EE' },
              { name: '1 Tahun (%)', values: sectorsData.map((s) => Number(s.avg1YPct.toFixed(2))), color: '#16A34A' },
            ]}
            valueSuffix="%"
            onBarClick={(p) => setSelectedSector((prev) => (prev === p.category ? null : p.category))}
            exportFilename="WealthTerminal_Sectors_Comparison"
            testId="sectors-comparison-chart"
          />
        </div>
      </Panel>

      <Panel>
        <SectionHeader
          title="Matriks Valuasi, Pertumbuhan & Eksposur Portofolio per Sektor"
          meta={selectedSector ? [`Sorot: ${selectedSector}`] : ['Semua 11 Sektor']}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="wt-table-head">
                <th className="text-left px-4 py-2.5 font-medium">Sektor IDX-IC</th>
                <th className="text-right px-3 py-2.5 font-medium">M.Cap Sektor</th>
                <th className="text-right px-3 py-2.5 font-medium">1B %</th>
                <th className="text-right px-3 py-2.5 font-medium">1T %</th>
                <th className="text-right px-3 py-2.5 font-medium">Avg PER</th>
                <th className="text-right px-3 py-2.5 font-medium">Avg ROE</th>
                <th className="text-right px-3 py-2.5 font-medium">Avg Yield</th>
                <th className="text-left px-3 py-2.5 font-medium">Top Mover (1B)</th>
                <th className="text-right px-4 py-2.5 font-medium">Bobot Portofolio</th>
              </tr>
            </thead>
            <tbody>
              {sectorsData.map((s) => {
                const portW = portfolioSectorWeight.get(s.nameId) ?? 0;
                const isSelected = selectedSector === s.nameId;
                const dimmed = selectedSector !== null && !isSelected;
                return (
                  <tr
                    key={s.code}
                    onClick={() => setSelectedSector((prev) => (prev === s.nameId ? null : s.nameId))}
                    className={`wt-table-row cursor-pointer transition-opacity ${
                      isSelected ? 'bg-[var(--wt-blue)]/10' : dimmed ? 'opacity-45' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{s.nameId}</div>
                      <div className="text-[10px] font-mono text-[#475569] dark:text-[#8C95AA]">
                        {s.code} · {s.stockCount} emiten
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatCompactIDR(s.totalMarketCap)}</td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                        s.avg1MPct >= 0
                          ? 'text-[#065F46] dark:text-[#1FD195]'
                          : 'text-[#B91C1C] dark:text-[#F05A66]'
                      }`}
                    >
                      {formatPct(s.avg1MPct)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                        s.avg1YPct >= 0
                          ? 'text-[#065F46] dark:text-[#1FD195]'
                          : 'text-[#B91C1C] dark:text-[#F05A66]'
                      }`}
                    >
                      {formatPct(s.avg1YPct)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{s.avgPer ? `${s.avgPer.toFixed(1)}x` : '—'}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{s.avgRoePct ? `${s.avgRoePct.toFixed(1)}%` : '—'}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#065F46] dark:text-[#1FD195]">
                      {s.avgDividendYieldPct ? `${s.avgDividendYieldPct.toFixed(2)}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 font-mono" onClick={(e) => e.stopPropagation()}>
                      {s.topPerformer ? (
                        <Link
                          to={`/stocks/${s.topPerformer.symbol}`}
                          className="text-[var(--wt-blue)] hover:underline"
                        >
                          {s.topPerformer.symbol} ({formatPct(s.topPerformer.ret1M)})
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                      {portW > 0 ? `${portW.toFixed(1)}%` : '0.0%'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
