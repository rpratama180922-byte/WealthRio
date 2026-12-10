import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, PieChart, Compass, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { Panel, SectionHeader, EChartBox, StatusTextBadge } from '../ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import type { StockSummary } from '../../context/TerminalContext.tsx';

export interface AttributionInputRow {
  symbol: string;
  assetName: string;
  sectorName: string;
  marketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  dailyChangePct: number;
  weightPct: number;
}

export interface SectorAllocItem {
  name: string;
  value: number;
}

const FIORI_PALETTE_DARK = [
  '#4DB1FF',
  '#36C987',
  '#F5B04D',
  '#4DC6D6',
  '#0070F2',
  '#7A8C9E',
  '#FF6B72',
];

const FIORI_PALETTE_LIGHT = [
  '#0070F2',
  '#256F3A',
  '#C35500',
  '#046C7A',
  '#1B90FF',
  '#556B82',
  '#AA0808',
];

export function FioriExecutiveAnalyticsDeck({
  attributionRows,
  stocks,
  sectorAlloc,
  totalValue,
  cashBalance,
  isDark,
  onSelectSymbol,
}: {
  attributionRows: AttributionInputRow[];
  stocks: StockSummary[];
  sectorAlloc: SectorAllocItem[];
  totalValue: number;
  cashBalance: number;
  isDark: boolean;
  onSelectSymbol: (symbol: string) => void;
}) {
  const palette = isDark ? FIORI_PALETTE_DARK : FIORI_PALETTE_LIGHT;
  const textColor = isDark ? '#EAECEE' : '#1D2D3E';
  const mutedColor = isDark ? '#A9B4BE' : '#556B82';
  const splitLineColor = isDark ? '#2E3742' : '#E5E9EE';
  const tooltipBg = isDark ? '#1D232A' : '#FFFFFF';
  const tooltipBorder = isDark ? '#414E5D' : '#BCC6D0';
  const posColor = isDark ? '#36C987' : '#256F3A';
  const negColor = isDark ? '#FF6B72' : '#AA0808';
  const accentBlue = isDark ? '#4DB1FF' : '#0070F2';
  const warnColor = isDark ? '#F5B04D' : '#C35500';

  // 1. Attribution Ranked Bar Chart (Holdings P/L % or Top IDX Movers fallback)
  const useHoldingsAttribution = attributionRows.length >= 2;
  const attributionItems = useMemo(() => {
    if (useHoldingsAttribution) {
      return [...attributionRows]
        .sort((a, b) => b.unrealizedPnlPct - a.unrealizedPnlPct)
        .slice(0, 8)
        .map((r) => ({
          symbol: r.symbol,
          name: r.assetName,
          pct: Number(r.unrealizedPnlPct.toFixed(2)),
          valueIdr: r.unrealizedPnl,
          weightPct: r.weightPct,
        }));
    }
    return [...stocks]
      .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))
      .slice(0, 8)
      .sort((a, b) => b.changePct - a.changePct)
      .map((s) => ({
        symbol: s.symbol,
        name: s.name,
        pct: Number(s.changePct.toFixed(2)),
        valueIdr: s.close,
        weightPct: null as number | null,
      }));
  }, [attributionRows, stocks, useHoldingsAttribution]);

  const attributionOption = useMemo(() => {
    const ordered = [...attributionItems].reverse();
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        borderWidth: 1,
        textStyle: { color: textColor, fontSize: 11, fontFamily: 'Inter, sans-serif' },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { dataIndex?: number } | undefined;
          const item = first?.dataIndex !== undefined ? ordered[first.dataIndex] : null;
          if (!item) return '';
          const subLine = useHoldingsAttribution
            ? `Unrealized P/L ${formatIDR(item.valueIdr, true)} dengan bobot ${(item.weightPct ?? 0).toFixed(1).replace('.', ',')}%`
            : `Harga ${formatIDR(item.valueIdr)}`;
          return `<div style="font-weight:600;margin-bottom:2px">${item.symbol} ${item.name}</div>
            <div>Return <b>${formatPct(item.pct)}</b></div>
            <div style="opacity:0.8;margin-top:2px">${subLine}</div>`;
        },
      },
      grid: { left: 52, right: 54, top: 20, bottom: 22 },
      xAxis: {
        type: 'value',
        axisLabel: { color: mutedColor, fontSize: 10, formatter: '{value}%' },
        splitLine: { lineStyle: { color: splitLineColor, type: 'dashed' } },
      },
      yAxis: {
        type: 'category',
        data: ordered.map((d) => d.symbol),
        axisLine: { lineStyle: { color: splitLineColor } },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 11, fontWeight: 600, fontFamily: 'JetBrains Mono, monospace' },
      },
      series: [
        {
          name: useHoldingsAttribution ? 'Unrealized P/L (%)' : 'Perubahan 1H (%)',
          type: 'bar',
          barMaxWidth: 16,
          data: ordered.map((d) => ({
            value: d.pct,
            itemStyle: {
              color: d.pct >= 0 ? posColor : negColor,
              borderRadius: d.pct >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4],
            },
          })),
          label: {
            show: true,
            position: 'right',
            color: mutedColor,
            fontSize: 10,
            fontFamily: 'JetBrains Mono, monospace',
            formatter: (p: { value?: number }) => {
              const v = Number(p.value ?? 0);
              return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
            },
          },
        },
      ],
    };
  }, [attributionItems, mutedColor, negColor, posColor, splitLineColor, textColor, tooltipBg, tooltipBorder, useHoldingsAttribution]);

  // 2. Risk-Return & Valuation Bubble Scatter (52W Position % vs Return %, with Weight % fallback when market quotes are hydrating)
  const scatterMeta = useMemo(() => {
    const holdingMap = new Map(attributionRows.map((h) => [h.symbol, h]));
    const matchedHoldingStocks = attributionRows
      .map((h) => stocks.find((s) => s.symbol === h.symbol))
      .filter((s): s is StockSummary => Boolean(s));

    if (matchedHoldingStocks.length >= 2 || (attributionRows.length < 2 && stocks.length >= 2)) {
      const sourceStocks =
        matchedHoldingStocks.length >= 2
          ? matchedHoldingStocks
          : [...stocks].sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0)).slice(0, 14);

      return {
        mode: '52w' as const,
        points: sourceStocks.map((st) => {
          const h = holdingMap.get(st.symbol);
          const low = st.low52w ?? st.close * 0.8;
          const high = st.high52w ?? st.close * 1.2;
          const rangePos =
            high > low ? Math.max(0, Math.min(100, ((st.close - low) / (high - low)) * 100)) : 50;
          const yVal = h ? h.unrealizedPnlPct : st.changePct;
          const sizeMetric = h ? Math.max(14, Math.min(34, 11 + h.weightPct * 0.9)) : 18;
          return {
            symbol: st.symbol,
            name: st.name,
            sector: st.sectorName,
            x: Number(rangePos.toFixed(1)),
            y: Number(yVal.toFixed(2)),
            size: sizeMetric,
            valueDisplay: formatIDR(st.close),
            per: st.ratios?.per ?? null,
            weight: h?.weightPct ?? null,
          };
        }),
      };
    }

    // Fallback: plot active portfolio holdings directly (Weight % vs Unrealized Return %)
    return {
      mode: 'weight' as const,
      points: attributionRows.slice(0, 12).map((h) => ({
        symbol: h.symbol,
        name: h.assetName,
        sector: h.sectorName,
        x: Number(h.weightPct.toFixed(1)),
        y: Number(h.unrealizedPnlPct.toFixed(2)),
        size: Math.max(15, Math.min(34, 12 + h.weightPct * 0.85)),
        valueDisplay: formatCompactIDR(h.marketValue),
        per: null as number | null,
        weight: h.weightPct,
      })),
    };
  }, [attributionRows, stocks]);

  const scatterDataset = scatterMeta.points;
  const is52wScatter = scatterMeta.mode === '52w';

  const scatterOption = useMemo(() => {
    const maxWeightX = Math.max(30, Math.ceil((Math.max(...scatterDataset.map((d) => d.x), 25) + 5) / 5) * 5);
    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        borderWidth: 1,
        textStyle: { color: textColor, fontSize: 11, fontFamily: 'Inter, sans-serif' },
        formatter: (p: { data?: { meta?: (typeof scatterDataset)[number] } }) => {
          const m = p.data?.meta;
          if (!m) return '';
          const xLabel = is52wScatter
            ? `Posisi 52W <b>${m.x.toFixed(1).replace('.', ',')}%</b>`
            : `Bobot Portofolio <b>${m.x.toFixed(1).replace('.', ',')}%</b>`;
          const valLabel = is52wScatter
            ? `Harga ${m.valueDisplay}${m.per ? ` dengan PER ${m.per.toFixed(1).replace('.', ',')}x` : ''}`
            : `Nilai Posisi ${m.valueDisplay} sektor ${m.sector}`;
          return `<div style="font-weight:600;margin-bottom:2px">${m.symbol} ${m.name}</div>
            <div>${xLabel} dan Return <b>${formatPct(m.y)}</b></div>
            <div style="opacity:0.85;margin-top:2px">${valLabel}</div>`;
        },
      },
      grid: { left: 46, right: 24, top: 22, bottom: 32 },
      xAxis: {
        type: 'value',
        name: is52wScatter ? 'Posisi 52W (%)' : 'Bobot Portofolio (%)',
        nameLocation: 'middle',
        nameGap: 18,
        nameTextStyle: { color: mutedColor, fontSize: 10 },
        min: 0,
        max: is52wScatter ? 100 : maxWeightX,
        axisLabel: { color: mutedColor, fontSize: 10, formatter: '{value}%' },
        splitLine: { lineStyle: { color: splitLineColor, type: 'dashed' } },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: mutedColor, fontSize: 10, formatter: '{value}%' },
        splitLine: { lineStyle: { color: splitLineColor, type: 'dashed' } },
      },
      series: [
        {
          type: 'scatter',
          data: scatterDataset.map((d) => ({
            value: [d.x, d.y],
            symbolSize: d.size,
            meta: d,
            itemStyle: {
              color: d.y >= 2 ? posColor : d.y <= -2 ? negColor : d.y >= 0 ? accentBlue : warnColor,
              opacity: 0.88,
              borderColor: isDark ? '#12171C' : '#FFFFFF',
              borderWidth: 1.5,
            },
          })),
          label: {
            show: true,
            position: 'top',
            formatter: (p: { data?: { meta?: { symbol: string } } }) => p.data?.meta?.symbol ?? '',
            color: textColor,
            fontSize: 9.5,
            fontWeight: 600,
            fontFamily: 'Inter, sans-serif',
          },
        },
      ],
    };
  }, [accentBlue, is52wScatter, isDark, mutedColor, negColor, posColor, scatterDataset, splitLineColor, textColor, tooltipBg, tooltipBorder, warnColor]);

  // 3. Sector Exposure Analytical Card
  const totalAllocSum = useMemo(
    () => sectorAlloc.reduce((acc, item) => acc + Math.max(0, item.value), 0),
    [sectorAlloc]
  );

  const sectorDonutOption = useMemo(
    () => ({
      color: palette,
      tooltip: {
        trigger: 'item',
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        borderWidth: 1,
        textStyle: { color: textColor, fontSize: 11, fontFamily: 'Inter, sans-serif' },
        formatter: (p: { name?: string; value?: number; percent?: number }) =>
          `<div style="font-weight:600">${p.name ?? ''}</div><div>${formatIDR(p.value)} (<b>${(p.percent ?? 0).toFixed(1).replace('.', ',')}%</b>)</div>`,
      },
      series: [
        {
          name: 'Alokasi Aset',
          type: 'pie',
          radius: ['58%', '82%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 5,
            borderColor: isDark ? '#1D232A' : '#FFFFFF',
            borderWidth: 2,
          },
          label: { show: false },
          emphasis: { scale: true, scaleSize: 4 },
          data: sectorAlloc,
        },
      ],
    }),
    [isDark, palette, sectorAlloc, textColor, tooltipBg, tooltipBorder]
  );

  const topWinner = attributionItems[0] ?? null;
  const cashPct = totalValue > 0 ? (cashBalance / totalValue) * 100 : 0;

  return (
    <div
      data-testid="fiori-executive-analytics-deck"
      className="grid grid-cols-1 lg:grid-cols-3 gap-3.5"
    >
      {/* Card 1: Holdings Attribution Ranked Bar */}
      <Panel className="overflow-hidden flex flex-col">
        <SectionHeader
          title={useHoldingsAttribution ? 'Atribusi Return Portofolio' : 'Penggerak Pasar Terkuat BEI'}
          meta={[useHoldingsAttribution ? `${attributionItems.length} posisi utama` : 'Snapshot harian BEI']}
          actions={
            topWinner ? (
              <StatusTextBadge
                label={`${topWinner.symbol} ${formatPct(topWinner.pct, 1)}`}
                tone={topWinner.pct >= 0 ? 'positive' : 'negative'}
              />
            ) : null
          }
        />
        <div className="p-3 flex-1 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-[11px] text-[var(--wt-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
              <span>Klik emiten di bawah untuk inspeksi grafik</span>
            </span>
            <Link to="/holdings" className="font-medium text-[var(--wt-blue)] hover:underline">
              Detail →
            </Link>
          </div>
          <EChartBox
            option={attributionOption}
            height={215}
            mobileHeight={190}
            allowFullscreen={false}
            testId="fiori-attribution-bar-chart"
          />
          <div className="flex flex-wrap gap-1 pt-1 border-t border-[var(--wt-border)]">
            {attributionItems.slice(0, 5).map((item) => (
              <button
                key={item.symbol}
                type="button"
                onClick={() => onSelectSymbol(item.symbol)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--wt-border)] bg-[var(--wt-elevated)] hover:border-[var(--wt-blue)] text-[10.5px] font-mono tabular-nums transition-colors"
              >
                <span className="font-semibold text-[var(--wt-text)]">{item.symbol}</span>
                <span className={item.pct >= 0 ? 'text-[var(--wt-positive)]' : 'text-[var(--wt-negative)]'}>
                  {item.pct >= 0 ? <ArrowUpRight className="w-2.5 h-2.5 inline" /> : <ArrowDownRight className="w-2.5 h-2.5 inline" />}
                  {Math.abs(item.pct).toFixed(1)}%
                </span>
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {/* Card 2: Risk-Return & 52W Position / Weight Matrix */}
      <Panel className="overflow-hidden flex flex-col">
        <SectionHeader
          title={is52wScatter ? 'Matriks Posisi 52W vs Return' : 'Matriks Bobot vs Return Portofolio'}
          meta={[`${scatterDataset.length} emiten`, is52wScatter ? 'Ukuran = Bobot / Kap' : 'Ukuran = Bobot Aset']}
          actions={<StatusTextBadge label="Analytical" tone="info" />}
        />
        <div className="p-3 flex-1 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-[11px] text-[var(--wt-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
              <span>
                {is52wScatter
                  ? 'Identifikasi emiten undervalued vs momentum'
                  : 'Pemetaan konsentrasi bobot vs kontribusi return'}
              </span>
            </span>
            <Link to="/screener" className="font-medium text-[var(--wt-blue)] hover:underline">
              Screener →
            </Link>
          </div>
          <EChartBox
            option={scatterOption}
            height={215}
            mobileHeight={190}
            allowFullscreen={false}
            testId="fiori-risk-return-scatter"
          />
          <div className="flex items-center justify-between text-[10.5px] text-[var(--wt-muted)] pt-1 border-t border-[var(--wt-border)] font-mono">
            <span>{is52wScatter ? 'Kiri: Dekat 52W Low' : 'Kiri: Posisi Satelit'}</span>
            <span>{is52wScatter ? 'Kanan: Dekat 52W High' : 'Kanan: Posisi Inti (Core)'}</span>
          </div>
        </div>
      </Panel>

      {/* Card 3: Sector Exposure & RDN Liquidity Card */}
      <Panel className="overflow-hidden flex flex-col">
        <SectionHeader
          title="Eksposur Sektor &amp; Likuiditas"
          meta={[`${sectorAlloc.length} segmen`, `Kas RDN ${cashPct.toFixed(1)}%`]}
          actions={
            <Link to="/sectors" className="text-[11px] font-medium text-[var(--wt-blue)] hover:underline">
              Sektor →
            </Link>
          }
        />
        <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
          <div className="grid grid-cols-12 gap-2 items-center flex-1">
            <div className="col-span-5 relative">
              {sectorAlloc.length > 0 ? (
                <>
                  <EChartBox
                    option={sectorDonutOption}
                    height={165}
                    mobileHeight={150}
                    allowFullscreen={false}
                    testId="fiori-sector-donut-chart"
                  />
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                    <span className="text-[9.5px] uppercase tracking-wider text-[var(--wt-muted)]">Total</span>
                    <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--wt-text)]">
                      {formatCompactIDR(totalValue)}
                    </span>
                  </div>
                </>
              ) : (
                <div className="h-[150px] flex flex-col items-center justify-center text-center text-[11px] text-[var(--wt-muted)] gap-1">
                  <PieChart className="w-5 h-5 opacity-60" />
                  <span>Belum ada alokasi</span>
                </div>
              )}
            </div>

            <div className="col-span-7 space-y-2 min-w-0">
              {sectorAlloc.slice(0, 5).map((seg, idx) => {
                const pct = totalAllocSum > 0 ? (seg.value / totalAllocSum) * 100 : 0;
                const swatch = palette[idx % palette.length];
                return (
                  <div key={seg.name} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-sm shrink-0"
                          style={{ backgroundColor: swatch }}
                          aria-hidden="true"
                        />
                        <span className="text-[var(--wt-text)] truncate">{seg.name}</span>
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[var(--wt-text)] shrink-0">
                        {pct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--wt-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, pct)}%`, backgroundColor: swatch }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums pt-1.5 border-t border-[var(--wt-border)] text-[var(--wt-muted)]">
            <span>Kas RDN: {formatCompactIDR(cashBalance)}</span>
            <Link to="/portfolio" className="font-sans font-medium text-[var(--wt-blue)] hover:underline">
              Rebalance →
            </Link>
          </div>
        </div>
      </Panel>
    </div>
  );
}
