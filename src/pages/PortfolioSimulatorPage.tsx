import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Play,
  SlidersHorizontal,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  RotateCcw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import {
  AdaptiveColumnToggle,
  EmptyState,
  FinancialTable,
  MetricStrip,
  PageHeader,
  Panel,
  SectionHeader,
  SegmentedControl,
  StatusTextBadge,
  TableSkeleton,
  type FinancialColumn,
} from '../components/ui/TerminalPrimitives.tsx';
import { NominalInput } from '../components/ui/NominalInput.tsx';
import {
  FinancialAreaChart,
  FinancialBarChart,
  FinancialCorrelationMatrix,
  FinancialEquityCurve,
  FinancialTreemap,
  type TreemapNodeInput,
} from '../components/charts/index.ts';
import {
  formatCompactIDR,
  formatIDR,
  formatPct,
  type CostBasisMethod,
  type LedgerTransaction,
} from '../lib/finance.ts';
import {
  INDUSTRY_SIMULATION_PRESETS,
  INDUSTRY_TAXONOMY,
  MACRO_SCENARIO_PRESETS,
  normalizeIndustryWeights,
  type IndustryTaxonomyItem,
  type MacroScenarioId,
  type MultiIndustrySimulationResult,
  type RebalanceCadence,
  type SimulatedHoldingRow,
  type SimulatedIndustrySummary,
  type SimulationPreset,
} from '../lib/industryPortfolioSimulator.ts';

type SimulatorViewTab = 'overview' | 'industries' | 'holdings' | 'ledger';
type TxFilterKind = 'ALL' | 'DEPOSIT' | 'BUY' | 'SELL' | 'DIVIDEND';

interface PresetsApiResponse {
  presets: SimulationPreset[];
  taxonomy: IndustryTaxonomyItem[];
  scenarios: typeof MACRO_SCENARIO_PRESETS;
  universeSummary: Array<{
    symbol: string;
    name: string;
    sectorCode: string;
    sectorName: string;
    industryCode: string;
    industryName: string;
    isSyariah: boolean;
    latestPrice: number;
  }>;
}

export function PortfolioSimulatorPage() {
  const navigate = useNavigate();
  const {
    apiFetch,
    notify,
    workspaceUser,
    refreshPortfolios,
    refreshWatchlists,
    refreshJournal,
    refreshPortfolioAlerts,
    setActivePortfolioId,
  } = useTerminal();

  const [presets, setPresets] = useState<SimulationPreset[]>(INDUSTRY_SIMULATION_PRESETS);
  const [taxonomy, setTaxonomy] = useState<IndustryTaxonomyItem[]>(INDUSTRY_TAXONOMY);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(INDUSTRY_SIMULATION_PRESETS[0].id);
  const [portfolioName, setPortfolioName] = useState<string>(INDUSTRY_SIMULATION_PRESETS[0].name);
  const [industryWeights, setIndustryWeights] = useState<Record<string, number>>(
    INDUSTRY_SIMULATION_PRESETS[0].industryWeights
  );
  const [initialCapital, setInitialCapital] = useState<number>(INDUSTRY_SIMULATION_PRESETS[0].defaultCapital);
  const [monthlyContribution, setMonthlyContribution] = useState<number>(
    INDUSTRY_SIMULATION_PRESETS[0].defaultMonthlyTopUp
  );
  const [horizonMonths, setHorizonMonths] = useState<3 | 6 | 12 | 18 | 24>(12);
  const [costBasisMethod, setCostBasisMethod] = useState<CostBasisMethod>('AVG_COST');
  const [rebalanceCadence, setRebalanceCadence] = useState<RebalanceCadence>('QUARTERLY');
  const [scenarioId, setScenarioId] = useState<MacroScenarioId>('HISTORICAL_REAL');
  const [includeDividends, setIncludeDividends] = useState<boolean>(true);
  const [onlySyariah, setOnlySyariah] = useState<boolean>(false);

  const [seedWatchlist, setSeedWatchlist] = useState(true);
  const [seedTheses, setSeedTheses] = useState(true);
  const [seedAlerts, setSeedAlerts] = useState(true);

  const [showBuilderDrawer, setShowBuilderDrawer] = useState(false);
  const [activeTab, setActiveTab] = useState<SimulatorViewTab>('overview');
  const [txFilter, setTxFilter] = useState<TxFilterKind>('ALL');
  const [showAllCols, setShowAllCols] = useState(false);

  const [simResult, setSimResult] = useState<MultiIndustrySimulationResult | null>(null);
  const [running, setRunning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [appliedPortfolioInfo, setAppliedPortfolioInfo] = useState<{
    portfolioId: string;
    portfolioName: string;
    transactionCount: number;
    holdingsCount: number;
    industriesCount: number;
    sectorsCount: number;
  } | null>(null);

  const runSimulation = useCallback(
    async (overrides?: {
      presetId?: string;
      portfolioName?: string;
      industryWeights?: Record<string, number>;
      initialCapital?: number;
      monthlyContribution?: number;
      horizonMonths?: 3 | 6 | 12 | 18 | 24;
      costBasisMethod?: CostBasisMethod;
      rebalanceCadence?: RebalanceCadence;
      scenarioId?: MacroScenarioId;
      includeDividends?: boolean;
      onlySyariah?: boolean;
    }) => {
      setRunning(true);
      setErrorMsg(null);
      try {
        const body = {
          presetId: overrides?.presetId ?? selectedPresetId,
          portfolioName: overrides?.portfolioName ?? portfolioName,
          industryWeights: overrides?.industryWeights ?? industryWeights,
          initialCapital: overrides?.initialCapital ?? initialCapital,
          monthlyContribution: overrides?.monthlyContribution ?? monthlyContribution,
          horizonMonths: overrides?.horizonMonths ?? horizonMonths,
          costBasisMethod: overrides?.costBasisMethod ?? costBasisMethod,
          rebalanceCadence: overrides?.rebalanceCadence ?? rebalanceCadence,
          scenarioId: overrides?.scenarioId ?? scenarioId,
          includeDividends: overrides?.includeDividends ?? includeDividends,
          onlySyariah: overrides?.onlySyariah ?? onlySyariah,
        };
        const res = await apiFetch<{ simulation: MultiIndustrySimulationResult }>(
          '/api/portfolio-simulation/run',
          {
            method: 'POST',
            body: JSON.stringify(body),
          }
        );
        setSimResult(res.simulation);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal menjalankan simulasi multi-industri.';
        setErrorMsg(msg);
      } finally {
        setRunning(false);
      }
    },
    [
      apiFetch,
      selectedPresetId,
      portfolioName,
      industryWeights,
      initialCapital,
      monthlyContribution,
      horizonMonths,
      costBasisMethod,
      rebalanceCadence,
      scenarioId,
      includeDividends,
      onlySyariah,
    ]
  );

  useEffect(() => {
    let active = true;
    apiFetch<PresetsApiResponse>('/api/portfolio-simulation/presets')
      .then((d) => {
        if (!active) return;
        if (d.presets?.length) setPresets(d.presets);
        if (d.taxonomy?.length) setTaxonomy(d.taxonomy);
      })
      .catch(() => {})
      .finally(() => {
        if (active) {
          void runSimulation();
        }
      });
    return () => {
      active = false;
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectPreset = (preset: SimulationPreset) => {
    setSelectedPresetId(preset.id);
    setPortfolioName(preset.name);
    setIndustryWeights({ ...preset.industryWeights });
    setInitialCapital(preset.defaultCapital);
    setMonthlyContribution(preset.defaultMonthlyTopUp);
    setOnlySyariah(preset.onlySyariah);
    setAppliedPortfolioInfo(null);
    void runSimulation({
      presetId: preset.id,
      portfolioName: preset.name,
      industryWeights: preset.industryWeights,
      initialCapital: preset.defaultCapital,
      monthlyContribution: preset.defaultMonthlyTopUp,
      onlySyariah: preset.onlySyariah,
    });
  };

  const handleNormalizeWeights = () => {
    const norm = normalizeIndustryWeights(industryWeights, onlySyariah);
    const rounded: Record<string, number> = {};
    for (const [k, v] of Object.entries(norm)) {
      rounded[k] = Number(v.toFixed(1));
    }
    setIndustryWeights(rounded);
  };

  const handleApplyToWorkspace = async () => {
    setApplying(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{
        portfolioId: string;
        portfolioName: string;
        transactionCount: number;
        holdingsCount: number;
        industriesCount: number;
        sectorsCount: number;
      }>('/api/portfolio-simulation/apply', {
        method: 'POST',
        body: JSON.stringify({
          presetId: selectedPresetId,
          portfolioName,
          industryWeights,
          initialCapital,
          monthlyContribution,
          horizonMonths,
          costBasisMethod,
          rebalanceCadence,
          scenarioId,
          includeDividends,
          onlySyariah,
          seedWatchlist,
          seedTheses,
          seedAlerts,
        }),
      });
      setAppliedPortfolioInfo(res);
      await Promise.all([
        refreshPortfolios(),
        refreshWatchlists(),
        refreshJournal(),
        refreshPortfolioAlerts(),
      ]);
      setActivePortfolioId(res.portfolioId);
      notify(
        'success',
        `Portofolio "${res.portfolioName}" berhasil dibuat (${res.holdingsCount} emiten lintas ${res.industriesCount} industri, ${res.transactionCount} transaksi).`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat portofolio simulasi ke workspace.';
      setErrorMsg(msg);
      notify('error', msg);
    } finally {
      setApplying(false);
    }
  };

  const rawWeightTotal = useMemo(
    () => Object.values(industryWeights).reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0),
    [industryWeights]
  );

  const groupedTaxonomy = useMemo(() => {
    const map = new Map<string, { sectorNameId: string; items: IndustryTaxonomyItem[] }>();
    for (const item of taxonomy) {
      if (!map.has(item.sectorCode)) {
        map.set(item.sectorCode, { sectorNameId: item.sectorNameId, items: [] });
      }
      map.get(item.sectorCode)!.items.push(item);
    }
    return Array.from(map.entries());
  }, [taxonomy]);

  const equityPoints = useMemo(
    () =>
      (simResult?.equityCurve ?? []).map((pt) => ({
        date: pt.date,
        portfolioValue: pt.totalValue,
        benchmarkValue: 100 + pt.benchmarkReturnPct,
      })),
    [simResult]
  );

  const treemapNodes = useMemo<TreemapNodeInput[]>(() => {
    if (!simResult) return [];
    return simResult.sectors.map((sec) => {
      const children: TreemapNodeInput[] = simResult.industries
        .filter((ind) => ind.sectorCode === sec.sectorCode)
        .map((ind) => ({
          id: ind.industryCode,
          name: ind.industryName,
          value: Math.max(1_000_000, Math.round(ind.marketValue || ind.targetWeightPct * 1_000_000)),
          changePct: ind.unrealizedPnlPct,
          meta: `${ind.actualWeightPct.toFixed(1)}% · ${ind.tickers.join(', ')}`,
        }));
      return {
        id: sec.sectorCode,
        name: sec.sectorName,
        value: Math.max(1_000_000, Math.round(sec.marketValue || sec.targetWeightPct * 1_000_000)),
        changePct: sec.unrealizedPnlPct,
        meta: `${sec.actualWeightPct.toFixed(1)}% bobot`,
        children,
      };
    });
  }, [simResult]);

  const correlationGrid = useMemo(() => {
    if (!simResult) return { symbols: [] as string[], matrix: [] as number[][] };
    const labels = simResult.correlationMatrix.labels;
    const n = labels.length;
    const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
    for (const [col, row, val] of simResult.correlationMatrix.values) {
      if (matrix[row] && col < n) matrix[row][col] = val;
    }
    return { symbols: labels, matrix };
  }, [simResult]);

  const filteredTransactions = useMemo(() => {
    const all = simResult?.transactions ?? [];
    const sorted = [...all].sort((a, b) => b.txDate.localeCompare(a.txDate));
    if (txFilter === 'ALL') return sorted;
    return sorted.filter((t) => t.txType === txFilter);
  }, [simResult, txFilter]);

  const industryColumns = useMemo<FinancialColumn<SimulatedIndustrySummary>[]>(
    () => [
      {
        key: 'industryName',
        label: 'Sub-Industri',
        sticky: true,
        sortValue: (r) => r.industryName,
        exportValue: (r) => r.industryName,
        render: (r) => (
          <div className="min-w-[140px]">
            <div className="font-medium text-[var(--wt-text)]">{r.industryName}</div>
            <div className="text-[10px] text-[var(--wt-muted)]">{r.sectorName}</div>
          </div>
        ),
      },
      {
        key: 'tickers',
        label: 'Emiten',
        sortValue: (r) => r.tickers.join(', '),
        exportValue: (r) => r.tickers.join(', '),
        render: (r) => (
          <span className="font-mono text-[11px] font-semibold text-[#3744D6] dark:text-[#6C7CFF]">
            {r.tickers.join(' · ')}
          </span>
        ),
      },
      {
        key: 'factorStyle',
        label: 'Karakter',
        defaultVisible: showAllCols,
        sortValue: (r) => r.factorStyle,
        exportValue: (r) => r.factorStyle,
        render: (r) => <span className="font-mono text-[10.5px] text-[var(--wt-muted)]">{r.factorStyle}</span>,
      },
      {
        key: 'targetWeightPct',
        label: 'Target %',
        align: 'right',
        sortValue: (r) => r.targetWeightPct,
        exportValue: (r) => r.targetWeightPct,
        render: (r) => <span className="font-mono tabular-nums">{r.targetWeightPct.toFixed(1)}%</span>,
      },
      {
        key: 'actualWeightPct',
        label: 'Aktual %',
        align: 'right',
        sortValue: (r) => r.actualWeightPct,
        exportValue: (r) => r.actualWeightPct,
        render: (r) => (
          <span className="font-mono tabular-nums font-semibold">{r.actualWeightPct.toFixed(1)}%</span>
        ),
      },
      {
        key: 'weightDriftPct',
        label: 'Drift',
        align: 'right',
        defaultVisible: showAllCols,
        sortValue: (r) => r.weightDriftPct,
        exportValue: (r) => r.weightDriftPct,
        render: (r) => (
          <span
            className={`font-mono tabular-nums ${
              Math.abs(r.weightDriftPct) >= 2.5
                ? 'text-[#92400E] dark:text-[#F59E0B]'
                : 'text-[var(--wt-muted)]'
            }`}
          >
            {formatPct(r.weightDriftPct, 1)}
          </span>
        ),
      },
      {
        key: 'marketValue',
        label: 'Nilai Pasar',
        align: 'right',
        sortValue: (r) => r.marketValue,
        exportValue: (r) => Math.round(r.marketValue),
        render: (r) => <span className="font-mono tabular-nums font-medium">{formatCompactIDR(r.marketValue)}</span>,
      },
      {
        key: 'unrealizedPnlPct',
        label: 'P/L %',
        align: 'right',
        sortValue: (r) => r.unrealizedPnlPct,
        exportValue: (r) => r.unrealizedPnlPct,
        render: (r) => (
          <span
            className={`font-mono tabular-nums font-semibold ${
              r.unrealizedPnlPct >= 0 ? 'text-[#065F46] dark:text-[#1FD195]' : 'text-[#B91C1C] dark:text-[#F05A66]'
            }`}
          >
            {formatPct(r.unrealizedPnlPct)}
          </span>
        ),
      },
      {
        key: 'dividendIncome',
        label: 'Dividen Neto',
        align: 'right',
        defaultVisible: showAllCols,
        sortValue: (r) => r.dividendIncome,
        exportValue: (r) => Math.round(r.dividendIncome),
        render: (r) => <span className="font-mono tabular-nums">{formatCompactIDR(r.dividendIncome)}</span>,
      },
      {
        key: 'contributionToReturnPct',
        label: 'Kontribusi',
        align: 'right',
        sortValue: (r) => r.contributionToReturnPct,
        exportValue: (r) => r.contributionToReturnPct,
        render: (r) => (
          <span
            className={`font-mono tabular-nums ${
              r.contributionToReturnPct >= 0
                ? 'text-[#065F46] dark:text-[#1FD195]'
                : 'text-[#B91C1C] dark:text-[#F05A66]'
            }`}
          >
            {formatPct(r.contributionToReturnPct)}
          </span>
        ),
      },
    ],
    [showAllCols]
  );

  const holdingColumns = useMemo<FinancialColumn<SimulatedHoldingRow>[]>(
    () => [
      {
        key: 'symbol',
        label: 'Emiten',
        sticky: true,
        sortValue: (r) => r.symbol,
        exportValue: (r) => r.symbol,
        render: (r) => (
          <div className="min-w-[130px]">
            <Link
              to={`/stocks/${r.symbol}`}
              className="font-mono font-semibold text-[#3744D6] dark:text-[#6C7CFF] hover:underline"
            >
              {r.symbol}
            </Link>
            <div className="text-[10px] text-[var(--wt-muted)] truncate max-w-[150px]">{r.name}</div>
          </div>
        ),
      },
      {
        key: 'industryName',
        label: 'Sektor · Industri',
        sortValue: (r) => r.industryName,
        exportValue: (r) => `${r.sectorName} - ${r.industryName}`,
        render: (r) => (
          <div className="text-[11px]">
            <div className="text-[var(--wt-text)]">{r.industryName}</div>
            <div className="text-[10px] text-[var(--wt-muted)]">{r.sectorName}</div>
          </div>
        ),
      },
      {
        key: 'lots',
        label: 'Lot',
        align: 'right',
        sortValue: (r) => r.lots,
        exportValue: (r) => r.lots,
        render: (r) => (
          <span className="font-mono tabular-nums">
            {r.lots.toLocaleString('id-ID')} <span className="text-[10px] text-[var(--wt-muted)]">({r.units.toLocaleString('id-ID')})</span>
          </span>
        ),
      },
      {
        key: 'avgCost',
        label: 'Avg Cost',
        align: 'right',
        defaultVisible: showAllCols,
        sortValue: (r) => r.avgCost,
        exportValue: (r) => Math.round(r.avgCost),
        render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.avgCost)}</span>,
      },
      {
        key: 'marketPrice',
        label: 'Harga',
        align: 'right',
        sortValue: (r) => r.marketPrice,
        exportValue: (r) => r.marketPrice,
        render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.marketPrice)}</span>,
      },
      {
        key: 'marketValue',
        label: 'Nilai Pasar',
        align: 'right',
        sortValue: (r) => r.marketValue,
        exportValue: (r) => Math.round(r.marketValue),
        render: (r) => <span className="font-mono tabular-nums font-semibold">{formatCompactIDR(r.marketValue)}</span>,
      },
      {
        key: 'actualWeightPct',
        label: 'Bobot',
        align: 'right',
        sortValue: (r) => r.actualWeightPct,
        exportValue: (r) => r.actualWeightPct,
        render: (r) => (
          <span className="font-mono tabular-nums">
            {r.actualWeightPct.toFixed(1)}%{' '}
            <span className="text-[10px] text-[var(--wt-muted)]">/ {r.targetWeightPct.toFixed(1)}%</span>
          </span>
        ),
      },
      {
        key: 'unrealizedPnl',
        label: 'Unrealized P/L',
        align: 'right',
        sortValue: (r) => r.unrealizedPnlPct,
        exportValue: (r) => Math.round(r.unrealizedPnl),
        render: (r) => (
          <div
            className={`font-mono tabular-nums ${
              r.unrealizedPnl >= 0 ? 'text-[#065F46] dark:text-[#1FD195]' : 'text-[#B91C1C] dark:text-[#F05A66]'
            }`}
          >
            <div className="font-semibold">{formatPct(r.unrealizedPnlPct)}</div>
            <div className="text-[10px]">{formatCompactIDR(r.unrealizedPnl)}</div>
          </div>
        ),
      },
      {
        key: 'dividendReceived',
        label: 'Dividen',
        align: 'right',
        defaultVisible: showAllCols,
        sortValue: (r) => r.dividendReceived,
        exportValue: (r) => Math.round(r.dividendReceived),
        render: (r) => <span className="font-mono tabular-nums">{formatCompactIDR(r.dividendReceived)}</span>,
      },
      {
        key: 'ratios',
        label: 'PER / ROE',
        align: 'right',
        defaultVisible: showAllCols,
        sortValue: (r) => r.roePct ?? 0,
        exportValue: (r) => `PER ${r.per?.toFixed(1) ?? '-'} / ROE ${r.roePct?.toFixed(1) ?? '-'}%`,
        render: (r) => (
          <span className="font-mono tabular-nums text-[10.5px] text-[var(--wt-muted)]">
            {r.per !== null ? `${r.per.toFixed(1)}x` : '—'} · {r.roePct !== null ? `${r.roePct.toFixed(1)}%` : '—'}
          </span>
        ),
      },
    ],
    [showAllCols]
  );

  const txColumns = useMemo<FinancialColumn<LedgerTransaction>[]>(
    () => [
      {
        key: 'txDate',
        label: 'Tanggal',
        sortValue: (r) => r.txDate,
        exportValue: (r) => r.txDate.slice(0, 10),
        render: (r) => <span className="font-mono tabular-nums">{r.txDate.slice(0, 10)}</span>,
      },
      {
        key: 'txType',
        label: 'Tipe',
        sortValue: (r) => r.txType,
        exportValue: (r) => r.txType,
        render: (r) => (
          <StatusTextBadge
            label={r.txType}
            tone={
              r.txType === 'BUY'
                ? 'info'
                : r.txType === 'SELL'
                  ? 'warning'
                  : r.txType === 'DIVIDEND' || r.txType === 'DEPOSIT'
                    ? 'positive'
                    : 'neutral'
            }
          />
        ),
      },
      {
        key: 'symbol',
        label: 'Emiten / Industri',
        sortValue: (r) => r.symbol ?? 'RDN',
        exportValue: (r) => r.symbol ?? 'KAS RDN',
        render: (r) =>
          r.symbol ? (
            <div>
              <span className="font-mono font-semibold text-[#3744D6] dark:text-[#6C7CFF]">{r.symbol}</span>
              {r.sectorName && <span className="text-[10px] text-[var(--wt-muted)] ml-1.5">{r.sectorName}</span>}
            </div>
          ) : (
            <span className="text-[var(--wt-muted)]">Kas RDN</span>
          ),
      },
      {
        key: 'units',
        label: 'Lembar / Lot',
        align: 'right',
        sortValue: (r) => r.units,
        exportValue: (r) => r.units,
        render: (r) => (
          <span className="font-mono tabular-nums">
            {r.txType === 'DEPOSIT' ? '—' : `${r.units.toLocaleString('id-ID')} lbr (${(r.units / 100).toFixed(0)} lot)`}
          </span>
        ),
      },
      {
        key: 'price',
        label: 'Harga / Nominal',
        align: 'right',
        sortValue: (r) => r.price,
        exportValue: (r) => r.price,
        render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.price)}</span>,
      },
      {
        key: 'fees',
        label: 'Fee / Pajak',
        align: 'right',
        sortValue: (r) => r.feeAmount + r.taxAmount,
        exportValue: (r) => r.feeAmount + r.taxAmount,
        render: (r) => (
          <span className="font-mono tabular-nums text-[var(--wt-muted)]">
            {r.feeAmount + r.taxAmount > 0 ? formatIDR(r.feeAmount + r.taxAmount) : '—'}
          </span>
        ),
      },
      {
        key: 'netValue',
        label: 'Nilai Bersih',
        align: 'right',
        sortValue: (r) => r.units * r.price,
        exportValue: (r) => {
          const gross = r.units * r.price;
          return r.txType === 'BUY' ? gross + r.feeAmount : gross - r.feeAmount - r.taxAmount;
        },
        render: (r) => {
          const gross = r.units * r.price;
          const net = r.txType === 'BUY' ? gross + r.feeAmount : gross - r.feeAmount - r.taxAmount;
          return <span className="font-mono tabular-nums font-medium">{formatIDR(net)}</span>;
        },
      },
      {
        key: 'notes',
        label: 'Keterangan',
        sortValue: (r) => r.notes ?? '',
        exportValue: (r) => r.notes ?? '',
        render: (r) => <span className="text-[11px] text-[var(--wt-muted)] truncate max-w-[260px] block">{r.notes ?? '—'}</span>,
      },
    ],
    []
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Simulasi Portofolio Multi-Industri BEI"
        subtitle="Bangun portofolio dummy lengkap lintas 11 sektor & 19 sub-industri Bursa Efek Indonesia, uji skenario makro, lalu simpan langsung menjadi portofolio nyata di workspace."
        meta={[
          `Workspace: ${workspaceUser.name}`,
          simResult ? `${simResult.summary.activeSectorsCount} Sektor · ${simResult.summary.activeIndustriesCount} Industri` : '11 Sektor IDX-IC',
          simResult ? `${simResult.startDate} s.d. ${simResult.endDate}` : 'Lot BEI 100 Lembar',
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => void runSimulation()}
              disabled={running}
              className="wt-btn-secondary whitespace-nowrap shrink-0"
              data-testid="sim-run-btn"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{running ? 'Menghitung...' : 'Jalankan Simulasi'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleApplyToWorkspace()}
              disabled={applying || running}
              className="wt-btn-primary whitespace-nowrap shrink-0"
              data-testid="sim-apply-workspace-btn"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{applying ? 'Menyimpan...' : 'Buat Portofolio Dummy ke Workspace'}</span>
            </button>
          </>
        }
      />

      {appliedPortfolioInfo && (
        <Panel emphasis="positive" className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <CheckCircle2 className="w-4 h-4 text-[#166534] dark:text-[#22C55E] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[var(--wt-text)]">
                Portofolio dummy multi-industri &ldquo;{appliedPortfolioInfo.portfolioName}&rdquo; telah aktif di workspace!
              </div>
              <div className="text-[11px] text-[var(--wt-muted)] mt-0.5 font-mono tabular-nums">
                {appliedPortfolioInfo.sectorsCount} Sektor · {appliedPortfolioInfo.industriesCount} Sub-Industri ·{' '}
                {appliedPortfolioInfo.holdingsCount} Emiten · {appliedPortfolioInfo.transactionCount} Transaksi Buku Besar
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate(`/portfolio/${appliedPortfolioInfo.portfolioId}`)}
              className="wt-btn-primary !h-7 !px-2.5 whitespace-nowrap shrink-0"
            >
              <span>Buka Detail Portofolio</span>
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/holdings')}
              className="wt-btn-secondary !h-7 !px-2.5 whitespace-nowrap shrink-0"
            >
              <span>Lihat Holdings</span>
            </button>
          </div>
        </Panel>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-lg border border-[#D63C49]/40 bg-[#D63C49]/10 text-xs text-[#B91C1C] dark:text-[#F05A66]"
        >
          {errorMsg}
        </div>
      )}

      {/* Preset Selection Studio */}
      <Panel>
        <SectionHeader
          title="1. Pilih Blueprint Portofolio Multi-Industri BEI"
          meta={['6 Strategi Lintas Industri', 'Siap Simulasi & Terapkan']}
          actions={
            <button
              type="button"
              onClick={() => setShowBuilderDrawer((v) => !v)}
              className="wt-btn-secondary !h-7 !px-2.5 whitespace-nowrap shrink-0"
              aria-expanded={showBuilderDrawer}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>{showBuilderDrawer ? 'Tutup Bobot 19 Industri' : 'Atur Bobot 19 Industri'}</span>
              {showBuilderDrawer ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          }
        />
        <div className="p-3 sm:p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {presets.map((preset) => {
              const active = selectedPresetId === preset.id;
              const activeIndCount = Object.values(preset.industryWeights).filter((w) => w > 0).length;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  data-testid={`preset-btn-${preset.id}`}
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    active
                      ? 'border-[var(--wt-blue)] bg-[var(--wt-blue)]/8'
                      : 'border-[var(--wt-border)] bg-[var(--wt-surface)] hover:bg-[var(--wt-elevated)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--wt-text)] leading-snug">
                      {preset.name}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--wt-muted)] whitespace-nowrap shrink-0">
                      {preset.riskProfile}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--wt-muted)] mt-1 leading-relaxed line-clamp-2">
                    {preset.description}
                  </p>
                  <div className="flex items-center gap-2 mt-2 text-[10.5px] font-mono tabular-nums text-[var(--wt-muted)]">
                    <span>{activeIndCount} Industri</span>
                    <span>·</span>
                    <span>Modal {formatCompactIDR(preset.defaultCapital)}</span>
                    <span>·</span>
                    <span>{preset.onlySyariah ? 'Syariah' : 'Konvensional & Syariah'}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Core Simulation Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-2 border-t border-[var(--wt-border)] text-xs items-end">
            <div className="lg:col-span-2">
              <label htmlFor="sim-port-name" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                Nama Portofolio Simulasi
              </label>
              <input
                id="sim-port-name"
                value={portfolioName}
                onChange={(e) => setPortfolioName(e.target.value)}
                maxLength={80}
                className="wt-input w-full"
                placeholder="Nama portofolio dummy..."
              />
            </div>
            <div>
              <label htmlFor="sim-init-cap" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                Modal Awal RDN (IDR)
              </label>
              <NominalInput
                id="sim-init-cap"
                min={5_000_000}
                value={String(initialCapital)}
                onValueChange={(num) => setInitialCapital(Math.max(5_000_000, num || 50_000_000))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="sim-dca" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                Top-Up Bulanan DCA
              </label>
              <NominalInput
                id="sim-dca"
                min={0}
                value={String(monthlyContribution)}
                onValueChange={(num) => setMonthlyContribution(Math.max(0, num || 0))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="sim-horizon" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                Periode Simulasi
              </label>
              <select
                id="sim-horizon"
                value={horizonMonths}
                onChange={(e) => setHorizonMonths(Number(e.target.value) as 3 | 6 | 12 | 18 | 24)}
                className="wt-select w-full"
              >
                <option value={3}>3 Bulan (~63 Hari)</option>
                <option value={6}>6 Bulan (~126 Hari)</option>
                <option value={12}>12 Bulan (1 Tahun)</option>
                <option value={18}>18 Bulan</option>
                <option value={24}>24 Bulan (2 Tahun)</option>
              </select>
            </div>
            <div>
              <label htmlFor="sim-scenario" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                Skenario Makro BEI
              </label>
              <select
                id="sim-scenario"
                value={scenarioId}
                onChange={(e) => setScenarioId(e.target.value as MacroScenarioId)}
                className="wt-select w-full"
              >
                {MACRO_SCENARIO_PRESETS.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs min-w-0 max-w-full">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 min-w-0 max-w-full">
              <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
                <span className="text-[11px] text-[var(--wt-muted)]">Metode Cost Basis:</span>
                <SegmentedControl<CostBasisMethod>
                  value={costBasisMethod}
                  onChange={setCostBasisMethod}
                  ariaLabel="Metode Cost Basis"
                  options={[
                    { value: 'AVG_COST', label: 'AVG_COST' },
                    { value: 'FIFO', label: 'FIFO' },
                  ]}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
                <span className="text-[11px] text-[var(--wt-muted)]">Rebalancing:</span>
                <SegmentedControl<RebalanceCadence>
                  value={rebalanceCadence}
                  onChange={setRebalanceCadence}
                  ariaLabel="Frekuensi Rebalancing"
                  options={[
                    { value: 'NONE', label: 'Buy & Hold' },
                    { value: 'QUARTERLY', label: 'Kuartalan' },
                    { value: 'SEMIANNUAL', label: 'Semester' },
                  ]}
                />
              </div>
              <label className="inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 cursor-pointer text-[11px] text-[var(--wt-text)]">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-[#2563EB]"
                  checked={includeDividends}
                  onChange={(e) => setIncludeDividends(e.target.checked)}
                />
                <span>Sertakan Dividen (PPh 10%)</span>
              </label>
              <label className="inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 cursor-pointer text-[11px] text-[var(--wt-text)]">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-[#2563EB]"
                  checked={onlySyariah}
                  onChange={(e) => setOnlySyariah(e.target.checked)}
                />
                <span>Hanya Saham Syariah (DES/JII)</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--wt-muted)]">
              <label className="inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-[#2563EB]"
                  checked={seedWatchlist}
                  onChange={(e) => setSeedWatchlist(e.target.checked)}
                />
                <span>+ Watchlist</span>
              </label>
              <label className="inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-[#2563EB]"
                  checked={seedTheses}
                  onChange={(e) => setSeedTheses(e.target.checked)}
                />
                <span>+ Tesis Top 3 Sektor</span>
              </label>
              <label className="inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-[#2563EB]"
                  checked={seedAlerts}
                  onChange={(e) => setSeedAlerts(e.target.checked)}
                />
                <span>+ Alert Risiko</span>
              </label>
            </div>
          </div>

          {/* Custom 19-Industry Weight Adjuster Drawer */}
          {showBuilderDrawer && (
            <div className="pt-3 border-t border-[var(--wt-border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <span className="font-semibold text-[var(--wt-text)]">
                    Kustomisasi Bobot 11 Sektor & 19 Sub-Industri
                  </span>
                  <span className="ml-2 font-mono text-[11px] text-[var(--wt-muted)] tabular-nums">
                    Total Bobot: {rawWeightTotal.toFixed(1)}% (otomatis dinormalisasi ke 100%)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleNormalizeWeights}
                    className="wt-btn-secondary !h-7 !px-2.5 text-[11px] whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Normalisasi 100%</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void runSimulation()}
                    className="wt-btn-primary !h-7 !px-2.5 text-[11px] whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3 h-3" />
                    <span>Simulasikan Bobot Kustom</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {groupedTaxonomy.map(([sectorCode, group]) => (
                  <div
                    key={sectorCode}
                    className="p-2.5 rounded-md border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--wt-border)]/70 pb-1">
                      <span className="font-semibold text-[var(--wt-text)] text-[11.5px]">
                        {group.sectorNameId}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--wt-muted)]">
                        {group.items
                          .reduce((s, i) => s + (industryWeights[i.industryCode] ?? 0), 0)
                          .toFixed(1)}
                        %
                      </span>
                    </div>
                    {group.items.map((ind) => {
                      const val = industryWeights[ind.industryCode] ?? 0;
                      return (
                        <div key={ind.industryCode} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <div className="min-w-0">
                              <span className="text-[var(--wt-text)] font-medium">{ind.industryNameId}</span>
                              <span className="ml-1.5 font-mono text-[10px] text-[var(--wt-muted)]">
                                {ind.defaultTickers.slice(0, 3).join('·')}
                              </span>
                            </div>
                            <span className="font-mono tabular-nums font-semibold w-11 text-right shrink-0">
                              {val.toFixed(1)}%
                            </span>
                          </div>
                          <input
                            aria-label={`Bobot ${ind.industryNameId}`}
                            type="range"
                            min={0}
                            max={35}
                            step={1}
                            value={val}
                            onChange={(e) => {
                              const next = Number(e.target.value);
                              setIndustryWeights((prev) => ({
                                ...prev,
                                [ind.industryCode]: next,
                              }));
                            }}
                            className="w-full accent-[var(--wt-blue)] h-1.5 cursor-pointer"
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Panel>

      {/* Main Simulation Results */}
      {running && !simResult ? (
        <Panel>
          <TableSkeleton rows={6} cols={5} />
        </Panel>
      ) : !simResult ? (
        <Panel>
          <EmptyState
            title="Siap Menjalankan Simulasi Multi-Industri"
            description="Pilih salah satu template portofolio lintas industri di atas dan klik Jalankan Simulasi."
            actionLabel="Jalankan Simulasi Sekarang"
            onAction={() => void runSimulation()}
          />
        </Panel>
      ) : (
        <>
          <MetricStrip
            columns={6}
            testId="sim-kpi-strip"
            items={[
              {
                label: 'Nilai Total Simulasi',
                value: formatCompactIDR(simResult.summary.totalValue),
                subValue: `Setoran: ${formatCompactIDR(simResult.summary.totalDeposits)}`,
              },
              {
                label: 'Return vs IHSG',
                value: formatPct(simResult.summary.totalReturnPct),
                tone: simResult.summary.totalReturnPct >= 0 ? 'positive' : 'negative',
                subValue: `IHSG ${formatPct(simResult.summary.benchmarkReturnPct)} · Alpha ${formatPct(simResult.summary.excessReturnPct)}`,
              },
              {
                label: `Realized P/L (${simResult.config.costBasisMethod})`,
                value: formatCompactIDR(
                  simResult.config.costBasisMethod === 'FIFO'
                    ? simResult.summary.realizedPnlFifo
                    : simResult.summary.realizedPnlAvgCost
                ),
                tone:
                  (simResult.config.costBasisMethod === 'FIFO'
                    ? simResult.summary.realizedPnlFifo
                    : simResult.summary.realizedPnlAvgCost) >= 0
                    ? 'positive'
                    : 'negative',
                subValue: `AVG: ${formatCompactIDR(simResult.summary.realizedPnlAvgCost)} / FIFO: ${formatCompactIDR(simResult.summary.realizedPnlFifo)}`,
              },
              {
                label: 'Dividen Neto & Kas RDN',
                value: formatCompactIDR(simResult.summary.dividendIncomeNet),
                tone: 'positive',
                subValue: `Sisa Kas RDN: ${formatCompactIDR(simResult.summary.cashBalance)}`,
              },
              {
                label: 'Risiko & Sharpe',
                value:
                  simResult.riskMetrics.sharpeRatio !== null
                    ? `Sharpe ${simResult.riskMetrics.sharpeRatio.toFixed(2)}`
                    : 'Sharpe —',
                subValue: `Max DD ${formatPct(simResult.riskMetrics.maxDrawdownPct)} · Beta ${simResult.riskMetrics.beta?.toFixed(2) ?? '—'}`,
              },
              {
                label: 'Skor Diversifikasi',
                value: `${simResult.summary.diversificationScore}/100`,
                tone: simResult.summary.diversificationScore >= 70 ? 'positive' : 'neutral',
                subValue: `${simResult.summary.activeSectorsCount} Sektor · ${simResult.summary.activeIndustriesCount} Industri · ${simResult.summary.activeHoldingsCount} Saham`,
              },
            ]}
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl<SimulatorViewTab>
              value={activeTab}
              onChange={setActiveTab}
              ariaLabel="Tab Analisis Simulasi Multi-Industri"
              options={[
                { value: 'overview', label: 'Kurva & Stress Test' },
                { value: 'industries', label: `Alokasi ${simResult.summary.activeIndustriesCount} Industri` },
                { value: 'holdings', label: `Kepemilikan (${simResult.summary.activeHoldingsCount})` },
                { value: 'ledger', label: `Buku Besar (${simResult.transactions.length})` },
              ]}
            />
            <AdaptiveColumnToggle showAllColumns={showAllCols} onToggle={() => setShowAllCols((v) => !v)} />
          </div>

          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <FinancialEquityCurve
                title="Kurva Nilai Portofolio Multi-Industri vs IHSG"
                subtitle={`${simResult.presetName} · ${simResult.tradingDays} hari bursa (${simResult.startDate} – ${simResult.endDate})`}
                badgeText={simResult.config.scenarioId}
                points={equityPoints}
                portfolioLabel={simResult.presetName}
                benchmarkLabel="IHSG (^JKSE)"
                height={300}
                exportFilename="WealthTerminal_MultiIndustry_Equity"
                testId="sim-equity-chart"
              />

              <FinancialBarChart
                title="Perbandingan Dampak 6 Skenario Makro & Industri"
                subtitle="Proyeksi imbal hasil (%) lintas rezim suku bunga, komoditas, dan stress koreksi pasar"
                badgeText="Stress Matrix"
                categories={simResult.scenarioComparison.map((s) => s.name)}
                series={[
                  {
                    name: 'Proyeksi Return (%)',
                    values: simResult.scenarioComparison.map((s) => s.projectedReturnPct),
                    colorBySign: true,
                  },
                ]}
                valueSuffix="%"
                height={300}
                exportFilename="WealthTerminal_Scenario_Stress"
                testId="sim-scenario-bar"
              />

              <FinancialAreaChart
                title="Underwater Drawdown Historis (%)"
                subtitle={`Max Drawdown ${formatPct(simResult.riskMetrics.maxDrawdownPct)} · VaR 95% Harian ${formatPct(simResult.riskMetrics.historicalVar95Pct)}`}
                badgeText="Drawdown"
                labels={simResult.equityCurve.map((p) => p.date)}
                values={simResult.equityCurve.map((p) => p.drawdownPct)}
                seriesName="Drawdown (%)"
                tone="negative"
                yAxisSuffix="%"
                height={270}
                exportFilename="WealthTerminal_MultiIndustry_Drawdown"
                testId="sim-drawdown-chart"
              />

              <FinancialCorrelationMatrix
                title="Matriks Korelasi Return Antar-Industri"
                subtitle="Mengukur keterkaitan harian antar sub-industri utama dalam portofolio dummy"
                badgeText="Korelasi Industri"
                symbols={correlationGrid.symbols}
                matrix={correlationGrid.matrix}
                height={270}
                exportFilename="WealthTerminal_Industry_Correlation"
                testId="sim-correlation-matrix"
              />
            </div>
          )}

          {activeTab === 'industries' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <FinancialTreemap
                  title="Peta Hierarki Sektor & 19 Sub-Industri BEI"
                  subtitle="Luas kotak mencerminkan nilai pasar; warna mencerminkan unrealized return (%)"
                  badgeText="11 Sektor IDX-IC"
                  nodes={treemapNodes}
                  height={320}
                  exportFilename="WealthTerminal_Industry_Treemap"
                  testId="sim-industry-treemap"
                />
                <FinancialBarChart
                  title="Target Bobot vs Bobot Aktual Lintas Sektor (%)"
                  subtitle={`HHI Konsentrasi Sektor: ${simResult.summary.sectorHhi} · Skor Diversifikasi ${simResult.summary.diversificationScore}/100`}
                  badgeText="Sector Drift"
                  categories={simResult.sectors.map((s) => s.sectorName)}
                  horizontal
                  series={[
                    { name: 'Target (%)', values: simResult.sectors.map((s) => s.targetWeightPct) },
                    { name: 'Aktual (%)', values: simResult.sectors.map((s) => s.actualWeightPct) },
                  ]}
                  valueSuffix="%"
                  height={320}
                  exportFilename="WealthTerminal_Sector_Weights"
                  testId="sim-sector-drift-bar"
                />
              </div>

              <Panel>
                <SectionHeader
                  title="Rincian Kinerja & Atribusi Per Sub-Industri"
                  meta={[`${simResult.industries.length} Sub-Industri Aktif`, `HHI ${simResult.summary.sectorHhi}`]}
                />
                <FinancialTable
                  rows={simResult.industries}
                  columns={industryColumns}
                  rowKey={(r) => r.industryCode}
                  searchPlaceholder="Cari sektor, sub-industri, atau ticker..."
                  exportFileName="WealthTerminal_Simulasi_Industri"
                  initialSortKey="marketValue"
                  testId="sim-industries-table"
                />
              </Panel>
            </div>
          )}

          {activeTab === 'holdings' && (
            <Panel>
              <SectionHeader
                title="Daftar Kepemilikan Saham Hasil Simulasi"
                meta={[
                  `${simResult.summary.activeHoldingsCount} Emiten Aktif`,
                  `Total Ekuitas ${formatCompactIDR(simResult.summary.equityValue)}`,
                ]}
              />
              <FinancialTable
                rows={simResult.holdings}
                columns={holdingColumns}
                rowKey={(r) => r.symbol}
                searchPlaceholder="Cari kode saham, nama, atau sub-industri..."
                exportFileName="WealthTerminal_Simulasi_Holdings"
                initialSortKey="marketValue"
                testId="sim-holdings-table"
              />
            </Panel>
          )}

          {activeTab === 'ledger' && (
            <div className="space-y-4">
              <Panel>
                <SectionHeader
                  title="Komparasi Akuntansi Biaya Modal: AVG_COST vs FIFO"
                  meta={[
                    `Basis Aktif: ${simResult.config.costBasisMethod}`,
                    `Total Biaya Fee & Pajak: ${formatIDR(simResult.summary.totalFeesAndTaxes)}`,
                  ]}
                />
                <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                    <div className="text-[10.5px] uppercase tracking-wider font-semibold text-[var(--wt-muted)]">
                      Realized P/L (AVG_COST)
                    </div>
                    <div
                      className={`font-mono tabular-nums text-base font-semibold mt-1 ${
                        simResult.summary.realizedPnlAvgCost >= 0
                          ? 'text-[#065F46] dark:text-[#1FD195]'
                          : 'text-[#B91C1C] dark:text-[#F05A66]'
                      }`}
                    >
                      {formatIDR(simResult.summary.realizedPnlAvgCost, true)}
                    </div>
                    <p className="text-[11px] text-[var(--wt-muted)] mt-1 leading-relaxed">
                      Menghitung harga rata-rata tertimbang dari seluruh tranche pembelian dan rebalancing sebelumnya.
                    </p>
                  </div>
                  <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                    <div className="text-[10.5px] uppercase tracking-wider font-semibold text-[var(--wt-muted)]">
                      Realized P/L (FIFO)
                    </div>
                    <div
                      className={`font-mono tabular-nums text-base font-semibold mt-1 ${
                        simResult.summary.realizedPnlFifo >= 0
                          ? 'text-[#065F46] dark:text-[#1FD195]'
                          : 'text-[#B91C1C] dark:text-[#F05A66]'
                      }`}
                    >
                      {formatIDR(simResult.summary.realizedPnlFifo, true)}
                    </div>
                    <p className="text-[11px] text-[var(--wt-muted)] mt-1 leading-relaxed">
                      Lot saham yang dibeli paling awal dianggap terjual lebih dahulu saat eksekusi partial profit-taking.
                    </p>
                  </div>
                  <div className="p-3 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)]">
                    <div className="text-[10.5px] uppercase tracking-wider font-semibold text-[var(--wt-muted)]">
                      Selisih Akuntansi (FIFO - AVG)
                    </div>
                    <div className="font-mono tabular-nums text-base font-semibold mt-1 text-[var(--wt-text)]">
                      {formatIDR(
                        simResult.summary.realizedPnlFifo - simResult.summary.realizedPnlAvgCost,
                        true
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--wt-muted)] mt-1 leading-relaxed">
                      Total fee broker BEI (0,15% beli / 0,25% jual) dan pajak dividen 10%: {formatIDR(simResult.summary.totalFeesAndTaxes)}.
                    </p>
                  </div>
                </div>
              </Panel>

              <Panel>
                <SectionHeader
                  title="Buku Besar Mutasi Dummy (Deposit, Beli, Jual & Dividen)"
                  meta={[`${filteredTransactions.length} Baris Mutasi`]}
                  actions={
                    <SegmentedControl<TxFilterKind>
                      value={txFilter}
                      onChange={setTxFilter}
                      ariaLabel="Filter Tipe Transaksi Simulasi"
                      options={[
                        { value: 'ALL', label: 'Semua' },
                        { value: 'DEPOSIT', label: 'Deposit' },
                        { value: 'BUY', label: 'Beli' },
                        { value: 'SELL', label: 'Jual' },
                        { value: 'DIVIDEND', label: 'Dividen' },
                      ]}
                    />
                  }
                />
                <FinancialTable
                  rows={filteredTransactions}
                  columns={txColumns}
                  rowKey={(r) => r.id}
                  searchPlaceholder="Cari tanggal, kode saham, atau catatan..."
                  exportFileName="WealthTerminal_Buku_Besar_Simulasi"
                  testId="sim-ledger-table"
                />
              </Panel>

              {simResult.dividendSchedule.length > 0 && (
                <Panel>
                  <SectionHeader
                    title="Riwayat & Proyeksi Penerimaan Dividen Tunai Lintas Industri"
                    meta={[
                      `${simResult.dividendSchedule.length} Pembayaran`,
                      `Total Neto ${formatIDR(simResult.summary.dividendIncomeNet)}`,
                    ]}
                  />
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="wt-table-head">
                          <th className="text-left px-4 py-2 font-medium">Emiten</th>
                          <th className="text-left px-3 py-2 font-medium">Sub-Industri</th>
                          <th className="text-left px-3 py-2 font-medium">Ex-Date</th>
                          <th className="text-right px-3 py-2 font-medium">DPS</th>
                          <th className="text-right px-3 py-2 font-medium">Lembar</th>
                          <th className="text-right px-3 py-2 font-medium">PPh 10%</th>
                          <th className="text-right px-4 py-2 font-medium">Neto Diterima</th>
                        </tr>
                      </thead>
                      <tbody>
                        {simResult.dividendSchedule.map((dv, idx) => (
                          <tr key={`${dv.symbol}-${dv.exDate}-${idx}`} className="wt-table-row">
                            <td className="px-4 py-2 font-mono font-semibold text-[#3744D6] dark:text-[#6C7CFF]">
                              {dv.symbol}
                            </td>
                            <td className="px-3 py-2 text-[var(--wt-muted)]">{dv.industryName}</td>
                            <td className="px-3 py-2 font-mono tabular-nums">{dv.exDate}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{formatIDR(dv.dps)}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {dv.unitsHeld.toLocaleString('id-ID')}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--wt-muted)]">
                              {formatIDR(dv.taxAmount)}
                            </td>
                            <td className="px-4 py-2 text-right font-mono tabular-nums font-semibold text-[#065F46] dark:text-[#1FD195]">
                              {formatIDR(dv.netAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
