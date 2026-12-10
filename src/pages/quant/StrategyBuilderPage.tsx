import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Play,
  Save,
  ArrowRight,
  Eye,
  Code2,
  Sparkles,
  Layers,
  GitMerge,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useQuantLab } from '../../context/QuantLabContext.tsx';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import { Panel, SectionHeader, SegmentedControl, StatusTextBadge } from '../../components/ui/TerminalPrimitives.tsx';
import {
  DISCIPLINE_LABELS,
  INDICATOR_SPECS,
  STRATEGY_LIBRARY_TEMPLATES,
  type DslComparisonOperator,
  type DslCondition,
  type DslLogicalOperator,
  type DslOperand,
  type DslRuleGroup,
  type StrategyDslDefinition,
} from '../../lib/strategyTemplates.ts';

const OPERATORS: Array<{ value: DslComparisonOperator; label: string }> = [
  { value: '>', label: '>' },
  { value: '<', label: '<' },
  { value: '>=', label: '>=' },
  { value: '<=', label: '<=' },
  { value: '==', label: '==' },
  { value: '!=', label: '!=' },
  { value: 'CROSS_ABOVE', label: 'Cross Above' },
  { value: 'CROSS_BELOW', label: 'Cross Below' },
  { value: 'BETWEEN', label: 'Between' },
  { value: 'OUTSIDE', label: 'Outside' },
  { value: 'RISING', label: 'Rising' },
  { value: 'FALLING', label: 'Falling' },
];

type BuilderMode = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

const CONSTRUCTION_MODES: Array<{ code: BuilderMode; short: string; title: string }> = [
  { code: 'A', short: 'A. Indikator', title: 'Mode A: Blok Indikator & Harga' },
  { code: 'B', short: 'B. Logika Bersarang', title: 'Mode B: Sub-Grup AND/OR/NOT Bersarang' },
  { code: 'C', short: 'C. Fisika & Entropi', title: 'Mode C: Model Ilmiah, Fisika, Hurst & Kalman' },
  { code: 'D', short: 'D. Smart Money', title: 'Mode D: Proxy Akumulasi, Wyckoff & VSA' },
  { code: 'E', short: 'E. Multi-Timeframe', title: 'Mode E: Sinyal Lintas Timeframe (1W + 1D)' },
  { code: 'F', short: 'F. Kombinasi', title: 'Mode F: Gabungkan 2 Strategi Blueprint' },
  { code: 'G', short: 'G. Hipotesis AI', title: 'Mode G: Konverter Bahasa Alami → Strategi DSL' },
];

interface QuickBlock {
  label: string;
  tag: string;
  modeFilter: Array<'A' | 'C' | 'D' | 'E'>;
  operand: DslOperand;
  defaultOp: DslComparisonOperator;
  defaultRight?: DslOperand;
  defaultUpper?: DslOperand;
}

const QUICK_BLOCKS: QuickBlock[] = [
  {
    label: 'EMA Crossover (12 / 26)',
    tag: 'Trend',
    modeFilter: ['A'],
    operand: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 12 }, shift: 0, timeframe: '1D' },
    defaultOp: 'CROSS_ABOVE',
    defaultRight: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, shift: 0, timeframe: '1D' },
  },
  {
    label: 'RSI(14) Oversold (< 35)',
    tag: 'Momentum',
    modeFilter: ['A'],
    operand: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0, timeframe: '1D' },
    defaultOp: '<',
    defaultRight: { kind: 'CONSTANT', value: 35 },
  },
  {
    label: 'MACD Cross Above Signal',
    tag: 'Momentum',
    modeFilter: ['A'],
    operand: { kind: 'INDICATOR', indicator: 'MACD', field: 'macd', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 },
    defaultOp: 'CROSS_ABOVE',
    defaultRight: { kind: 'INDICATOR', indicator: 'MACD', field: 'signal', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 },
  },
  {
    label: 'Supertrend Bullish (+1)',
    tag: 'Trend',
    modeFilter: ['A'],
    operand: { kind: 'INDICATOR', indicator: 'SUPERTREND', field: 'direction', params: { period: 10, multiplier: 3 }, shift: 0 },
    defaultOp: '==',
    defaultRight: { kind: 'CONSTANT', value: 1 },
  },
  {
    label: 'ROE >= 12% (Fundamental PIT)',
    tag: 'Fundamental',
    modeFilter: ['A'],
    operand: { kind: 'FUNDAMENTAL', field: 'roePct' },
    defaultOp: '>=',
    defaultRight: { kind: 'CONSTANT', value: 12 },
  },
  // Mode C: Physics / Entropy / Econometric
  {
    label: 'Price Velocity > 0.15%/bar',
    tag: 'Fisika',
    modeFilter: ['C', 'A'],
    operand: { kind: 'INDICATOR', indicator: 'VELOCITY', field: 'value', params: { period: 10 }, shift: 0 },
    defaultOp: '>',
    defaultRight: { kind: 'CONSTANT', value: 0.15 },
  },
  {
    label: 'Price Acceleration > 0',
    tag: 'Fisika',
    modeFilter: ['C'],
    operand: { kind: 'INDICATOR', indicator: 'ACCELERATION', field: 'value', params: { period: 10 }, shift: 0 },
    defaultOp: '>',
    defaultRight: { kind: 'CONSTANT', value: 0 },
  },
  {
    label: 'Hurst Exponent > 0.54 (Tren Persisten)',
    tag: 'Fraktal',
    modeFilter: ['C'],
    operand: { kind: 'INDICATOR', indicator: 'HURST', field: 'value', params: { period: 40 }, shift: 0 },
    defaultOp: '>',
    defaultRight: { kind: 'CONSTANT', value: 0.54 },
  },
  {
    label: 'Shannon Entropy < 2.25 bit',
    tag: 'Informasi',
    modeFilter: ['C'],
    operand: { kind: 'INDICATOR', indicator: 'ENTROPY', field: 'value', params: { period: 20 }, shift: 0 },
    defaultOp: '<',
    defaultRight: { kind: 'CONSTANT', value: 2.25 },
  },
  {
    label: 'Z-Score(20) < -1.5 (Oversold Statistik)',
    tag: 'Ekonometrika',
    modeFilter: ['C'],
    operand: { kind: 'INDICATOR', indicator: 'ZSCORE', field: 'value', params: { period: 20 }, shift: 0 },
    defaultOp: '<',
    defaultRight: { kind: 'CONSTANT', value: -1.5 },
  },
  {
    label: 'Close Cross Above Kalman Price',
    tag: 'State-Space',
    modeFilter: ['C'],
    operand: { kind: 'PRICE', field: 'close', shift: 0 },
    defaultOp: 'CROSS_ABOVE',
    defaultRight: { kind: 'INDICATOR', indicator: 'KALMAN_PRICE', field: 'value', params: { period: 20 }, shift: 0 },
  },
  // Mode D: Smart Money & VSA Proxies
  {
    label: 'Chaikin Money Flow > 0.04 (Proxy)',
    tag: 'Smart Money',
    modeFilter: ['D', 'A'],
    operand: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, shift: 0 },
    defaultOp: '>',
    defaultRight: { kind: 'CONSTANT', value: 0.04 },
  },
  {
    label: 'OBV > OBV_MA(20) (Akumulasi Proxy)',
    tag: 'Smart Money',
    modeFilter: ['D'],
    operand: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'obv', params: { period: 20 }, shift: 0 },
    defaultOp: '>',
    defaultRight: { kind: 'INDICATOR', indicator: 'OBV_MA', field: 'ma', params: { period: 20 }, shift: 0 },
  },
  {
    label: 'A/D Line > A/D MA(20) (Proxy)',
    tag: 'Wyckoff',
    modeFilter: ['D'],
    operand: { kind: 'INDICATOR', indicator: 'ADL', field: 'value', params: { period: 20 }, shift: 0 },
    defaultOp: '>',
    defaultRight: { kind: 'INDICATOR', indicator: 'ADL', field: 'ma', params: { period: 20 }, shift: 0 },
  },
  {
    label: 'VSA Effort-vs-Result >= 0.9',
    tag: 'VSA Proxy',
    modeFilter: ['D'],
    operand: { kind: 'INDICATOR', indicator: 'VSA_RATIO', field: 'value', params: { period: 14 }, shift: 0 },
    defaultOp: '>=',
    defaultRight: { kind: 'CONSTANT', value: 0.9 },
  },
  {
    label: 'RVOL(20) Between 1.1x – 2.8x',
    tag: 'Likuiditas',
    modeFilter: ['D', 'A'],
    operand: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 },
    defaultOp: 'BETWEEN',
    defaultRight: { kind: 'CONSTANT', value: 1.1 },
    defaultUpper: { kind: 'CONSTANT', value: 2.8 },
  },
  {
    label: 'CLV > +0.25 (Tekanan Beli Penutupan)',
    tag: 'Smart Money',
    modeFilter: ['D'],
    operand: { kind: 'INDICATOR', indicator: 'CLV', field: 'value', params: { period: 5 }, shift: 0 },
    defaultOp: '>',
    defaultRight: { kind: 'CONSTANT', value: 0.25 },
  },
  {
    label: 'Volume Z-Score(20) >= 1.5 (Anomali)',
    tag: 'Volume',
    modeFilter: ['D', 'A'],
    operand: { kind: 'INDICATOR', indicator: 'VOL_ZSCORE', field: 'value', params: { period: 20 }, shift: 0 },
    defaultOp: '>=',
    defaultRight: { kind: 'CONSTANT', value: 1.5 },
  },
  {
    label: 'VWAP Distance Cross Above 0% (Reclaim)',
    tag: 'VWAP',
    modeFilter: ['D'],
    operand: { kind: 'INDICATOR', indicator: 'VWAP_DIST', field: 'value', params: { period: 20 }, shift: 0 },
    defaultOp: 'CROSS_ABOVE',
    defaultRight: { kind: 'CONSTANT', value: 0 },
  },
  {
    label: 'Ease of Movement (EOM 14) > 0',
    tag: 'Likuiditas',
    modeFilter: ['D'],
    operand: { kind: 'INDICATOR', indicator: 'EOM', field: 'value', params: { period: 14 }, shift: 0 },
    defaultOp: '>',
    defaultRight: { kind: 'CONSTANT', value: 0 },
  },
  // Mode E: Multi-Timeframe
  {
    label: 'Weekly (1W) EMA 10 > EMA 26',
    tag: 'MTF 1W',
    modeFilter: ['E'],
    operand: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 10 }, shift: 0, timeframe: '1W' },
    defaultOp: '>',
    defaultRight: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, shift: 0, timeframe: '1W' },
  },
  {
    label: 'Weekly (1W) Close > SMA 20',
    tag: 'MTF 1W',
    modeFilter: ['E'],
    operand: { kind: 'PRICE', field: 'close', shift: 0, timeframe: '1W' },
    defaultOp: '>',
    defaultRight: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 20 }, shift: 0, timeframe: '1W' },
  },
  {
    label: 'Monthly (1M) Close > EMA 6',
    tag: 'MTF 1M',
    modeFilter: ['E'],
    operand: { kind: 'PRICE', field: 'close', shift: 0, timeframe: '1M' },
    defaultOp: '>',
    defaultRight: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 6 }, shift: 0, timeframe: '1M' },
  },
];

const INDICATOR_CATEGORIES: Array<{ key: string; label: string }> = [
  { key: 'TREND', label: 'Trend & Moving Averages' },
  { key: 'MOMENTUM', label: 'Momentum & Oscillators' },
  { key: 'VOLATILITY', label: 'Volatility & Envelopes' },
  { key: 'VOLUME', label: 'Volume & Smart Money Proxies' },
  { key: 'STATISTICAL', label: 'Statistical & Econometric' },
  { key: 'PHYSICS', label: 'Physics & Kinematics' },
  { key: 'INFORMATION', label: 'Information Theory & Fractal' },
];

function findIndicatorSpec(code?: string) {
  return INDICATOR_SPECS.find((s) => s.code === (code || 'SMA')) || INDICATOR_SPECS[0];
}

function summarizeOperand(op?: DslOperand): string {
  if (!op) return '—';
  const tfSuffix = op.timeframe && op.timeframe !== '1D' ? `@${op.timeframe}` : '';
  if (op.kind === 'CONSTANT') return String(op.value ?? 0);
  if (op.kind === 'PRICE') return `${(op.field || 'close').toUpperCase()}[t-${op.shift ?? 0}]${tfSuffix}`;
  if (op.kind === 'FUNDAMENTAL') return `FUND.${op.field || 'per'}`;
  const p = op.params ? Object.values(op.params).join(',') : '';
  const f = op.field && op.field !== 'value' ? `.${op.field}` : '';
  return `${op.indicator || 'SMA'}(${p})${f}${tfSuffix}`;
}

function summarizeGroup(grp: DslRuleGroup): string {
  const condStrs = grp.conditions.map((c) => {
    if (c.operator === 'RISING' || c.operator === 'FALLING') {
      return `${summarizeOperand(c.left)} ${c.operator}`;
    }
    if ((c.operator === 'BETWEEN' || c.operator === 'OUTSIDE') && c.upper) {
      return `${summarizeOperand(c.left)} ${c.operator} [${summarizeOperand(c.right)}, ${summarizeOperand(c.upper)}]`;
    }
    return `${summarizeOperand(c.left)} ${c.operator} ${summarizeOperand(c.right)}`;
  });
  const subStrs = (grp.groups ?? []).map((sub) => summarizeGroup(sub));
  const combined = [...condStrs, ...subStrs];
  if (grp.logic === 'NOT') {
    return `NOT (${combined.join(' AND ')})`;
  }
  return `(${combined.join(` ${grp.logic} `)})`;
}

function updateGroupByPath(
  groups: DslRuleGroup[],
  path: number[],
  updater: (grp: DslRuleGroup) => DslRuleGroup | null
): DslRuleGroup[] {
  if (path.length === 0) return groups;
  const [head, ...rest] = path;
  const result: DslRuleGroup[] = [];
  groups.forEach((g, idx) => {
    if (idx !== head) {
      result.push(g);
      return;
    }
    if (rest.length === 0) {
      const updated = updater(g);
      if (updated !== null) result.push(updated);
    } else {
      const nextSub = updateGroupByPath(g.groups ?? [], rest, updater);
      result.push({ ...g, groups: nextSub });
    }
  });
  return result;
}

interface CompiledHypothesisPreview {
  source: 'GEMINI' | 'DETERMINISTIC_PARSER';
  requiresConfirmation: true;
  strategyName: string;
  scientificDiscipline: string;
  hypothesisSummary: string;
  rationale: string;
  indicatorsRequired: Array<{ code: string; params: Record<string, number>; purpose: string }>;
  assumptions: string[];
  limitations: string[];
  recommendedConfig: {
    universe: string;
    timeframe: '1D' | '1W' | '1M';
    executionTiming: 'NEXT_BAR_OPEN';
    positionSizing: string;
    maxPositions: number;
  };
  strategyDsl: StrategyDslDefinition;
  validation?: { valid: boolean; errors: string[]; warnings: string[] };
}

export function StrategyBuilderPage() {
  const navigate = useNavigate();
  const { notify } = useTerminal();
  const {
    activeStrategy,
    setActiveStrategy,
    apiV1Fetch,
    refreshStrategies,
    runBacktestV2,
    runningBacktest,
  } = useQuantLab();

  const [draft, setDraft] = useState<StrategyDslDefinition>(activeStrategy);
  const [mode, setMode] = useState<BuilderMode>('A');
  const [viewTab, setViewTab] = useState<'BUILDER' | 'FLOWCHART' | 'JSON'>('BUILDER');
  const [jsonText, setJsonText] = useState(() => JSON.stringify(activeStrategy, null, 2));
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    errors: string[];
    warnings: string[];
  } | null>(null);
  const [saving, setSaving] = useState(false);

  // Mode F Combination state
  const [comboSlugA, setComboSlugA] = useState(STRATEGY_LIBRARY_TEMPLATES[0]?.slug || '');
  const [comboSlugB, setComboSlugB] = useState(STRATEGY_LIBRARY_TEMPLATES[6]?.slug || '');
  const [comboLogic, setComboLogic] = useState<'AND' | 'OR'>('AND');

  // Mode G Hypothesis Compiler state
  const [hypothesisText, setHypothesisText] = useState('');
  const [compilingHypothesis, setCompilingHypothesis] = useState(false);
  const [compiledPreview, setCompiledPreview] = useState<CompiledHypothesisPreview | null>(null);

  const syncDraft = (next: StrategyDslDefinition) => {
    setDraft(next);
    setActiveStrategy(next);
    setJsonText(JSON.stringify(next, null, 2));
  };

  const visibleQuickBlocks = useMemo(() => {
    if (mode === 'C') return QUICK_BLOCKS.filter((b) => b.modeFilter.includes('C'));
    if (mode === 'D') return QUICK_BLOCKS.filter((b) => b.modeFilter.includes('D'));
    if (mode === 'E') return QUICK_BLOCKS.filter((b) => b.modeFilter.includes('E'));
    return QUICK_BLOCKS;
  }, [mode]);

  const addConditionAtPath = (
    target: 'entryRules' | 'exitRules',
    path: number[],
    preset?: QuickBlock
  ) => {
    const newCond: DslCondition = {
      id: `cond-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      left: preset
        ? { ...preset.operand, params: preset.operand.params ? { ...preset.operand.params } : undefined }
        : { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0, timeframe: '1D' },
      operator: preset ? preset.defaultOp : '<',
      right: preset?.defaultRight
        ? { ...preset.defaultRight, params: preset.defaultRight.params ? { ...preset.defaultRight.params } : undefined }
        : { kind: 'CONSTANT', value: 35 },
      upper: preset?.defaultUpper ? { ...preset.defaultUpper } : undefined,
    };

    const groups = [...draft[target]];
    if (groups.length === 0) {
      groups.push({
        id: `${target}-grp-1`,
        logic: target === 'entryRules' ? 'AND' : 'OR',
        conditions: [newCond],
      });
      syncDraft({ ...draft, [target]: groups });
      return;
    }

    const updated = updateGroupByPath(groups, path, (g) => ({
      ...g,
      conditions: [...g.conditions, newCond],
    }));
    syncDraft({ ...draft, [target]: updated });
  };

  const addSubGroupAtPath = (target: 'entryRules' | 'exitRules', path: number[]) => {
    if (path.length >= 4) {
      notify('info', 'Kedalaman nested sub-grup dibatasi maksimal 4 tingkat.');
      return;
    }
    const newGroup: DslRuleGroup = {
      id: `sub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      logic: 'AND',
      conditions: [
        {
          id: `cond-${Date.now().toString(36)}`,
          left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 },
          operator: '<',
          right: { kind: 'CONSTANT', value: 40 },
        },
      ],
    };
    const updated = updateGroupByPath(draft[target], path, (g) => ({
      ...g,
      groups: [...(g.groups ?? []), newGroup],
    }));
    syncDraft({ ...draft, [target]: updated });
  };

  const addTopLevelGroup = (target: 'entryRules' | 'exitRules') => {
    const groups = [...draft[target]];
    groups.push({
      id: `${target}-grp-${Date.now().toString(36)}`,
      logic: target === 'entryRules' ? 'AND' : 'OR',
      conditions: [
        {
          id: `cond-${Date.now().toString(36)}`,
          left: { kind: 'PRICE', field: 'close', shift: 0 },
          operator: '>',
          right: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 20 }, shift: 0 },
        },
      ],
    });
    syncDraft({ ...draft, [target]: groups });
  };

  const removeGroupAtPath = (target: 'entryRules' | 'exitRules', path: number[]) => {
    const updated = updateGroupByPath(draft[target], path, () => null);
    syncDraft({ ...draft, [target]: updated });
  };

  const updateGroupLogicAtPath = (
    target: 'entryRules' | 'exitRules',
    path: number[],
    logic: DslLogicalOperator
  ) => {
    const updated = updateGroupByPath(draft[target], path, (g) => ({ ...g, logic }));
    syncDraft({ ...draft, [target]: updated });
  };

  const updateConditionAtPath = (
    target: 'entryRules' | 'exitRules',
    path: number[],
    condIdx: number,
    patch: Partial<DslCondition>
  ) => {
    const updated = updateGroupByPath(draft[target], path, (g) => {
      const nextConds = [...g.conditions];
      nextConds[condIdx] = { ...nextConds[condIdx], ...patch };
      return { ...g, conditions: nextConds };
    });
    syncDraft({ ...draft, [target]: updated });
  };

  const removeConditionAtPath = (target: 'entryRules' | 'exitRules', path: number[], condIdx: number) => {
    const updated = updateGroupByPath(draft[target], path, (g) => {
      const nextConds = g.conditions.filter((_, i) => i !== condIdx);
      if (nextConds.length === 0 && (g.groups?.length ?? 0) === 0) return null;
      return { ...g, conditions: nextConds };
    });
    syncDraft({ ...draft, [target]: updated });
  };

  const handleApplyCombination = () => {
    const sA = STRATEGY_LIBRARY_TEMPLATES.find((t) => t.slug === comboSlugA);
    const sB = STRATEGY_LIBRARY_TEMPLATES.find((t) => t.slug === comboSlugB);
    if (!sA || !sB) return;

    const mergedEntry: DslRuleGroup = {
      id: `combo-entry-${Date.now().toString(36)}`,
      logic: comboLogic,
      conditions: [],
      groups: [
        ...(sA.entryRules.length === 1 ? sA.entryRules : [{ id: 'cmb-a', logic: 'AND' as const, conditions: [], groups: sA.entryRules }]),
        ...(sB.entryRules.length === 1 ? sB.entryRules : [{ id: 'cmb-b', logic: 'AND' as const, conditions: [], groups: sB.entryRules }]),
      ],
    };
    const mergedExit: DslRuleGroup = {
      id: `combo-exit-${Date.now().toString(36)}`,
      logic: 'OR',
      conditions: [],
      groups: [...sA.exitRules, ...sB.exitRules],
    };

    syncDraft({
      ...draft,
      id: undefined,
      isTemplate: false,
      slug: `combo-${sA.slug}-${sB.slug}`.slice(0, 48),
      name: `Kombinasi (${comboLogic}): ${sA.name.split('(')[0].trim()} + ${sB.name.split('(')[0].trim()}`.slice(0, 100),
      category: 'MULTI_FACTOR',
      description: `Strategi gabungan (${comboLogic}) antara "${sA.name}" dan "${sB.name}".`,
      entryRules: [mergedEntry],
      exitRules: mergedExit.groups && mergedExit.groups.length > 0 ? [mergedExit] : [],
      riskRules: {
        stopLossPct: Math.min(sA.riskRules.stopLossPct ?? 6, sB.riskRules.stopLossPct ?? 6),
        takeProfitPct: Math.max(sA.riskRules.takeProfitPct ?? 18, sB.riskRules.takeProfitPct ?? 18),
        trailingStopPct: sA.riskRules.trailingStopPct ?? sB.riskRules.trailingStopPct ?? 5,
        maxHoldingDays: Math.min(sA.riskRules.maxHoldingDays ?? 45, sB.riskRules.maxHoldingDays ?? 45),
      },
      scientificMeta: {
        discipline: 'MULTI_FACTOR_HYBRID',
        scientificFoundation: `Kombinasi Logika (${comboLogic}) Lintas Strategi`,
        marketHypothesis: `Menggabungkan logika "${sA.name}" dan "${sB.name}" untuk ${comboLogic === 'AND' ? 'memperketat konfirmasi sinyal' : 'memperluas cakupan lintas rezim'}.`,
        variablesUsed: [
          ...(sA.scientificMeta?.variablesUsed ?? [sA.category]),
          ...(sB.scientificMeta?.variablesUsed ?? [sB.category]),
        ].slice(0, 6),
        entryLogicSummary: `Gabungan (${comboLogic}) aturan entry dari kedua blueprint.`,
        exitLogicSummary: 'Exit OR apabila salah satu sinyal keluar atau aturan risiko aktif.',
        positionSizingGuidance: 'Gunakan alokasi 10% merata atau ATR-based sizing.',
        riskManagementGuidance: 'Stop loss diambil dari batas paling konservatif di antara kedua strategi.',
        regimeCompatibility: 'Adaptif bergantung kombinasi blueprint terpilih.',
        expectedBehavior: comboLogic === 'AND' ? 'Frekuensi sinyal lebih selektif dan presisi lebih tinggi.' : 'Frekuensi sinyal lebih tinggi dengan diversifikasi pemicu.',
        knownLimitations: 'Kombinasi terlalu banyak syarat AND dapat mengurangi sampel statistik secara drastis.',
        isCombinationBlueprint: true,
      },
    });
    notify('success', `Kombinasi (${comboLogic}) berhasil disusun ke Rule Canvas!`);
  };

  const handleCompileHypothesis = async () => {
    if (hypothesisText.trim().length < 8) {
      notify('error', 'Tuliskan hipotesis strategi minimal 8 karakter.');
      return;
    }
    setCompilingHypothesis(true);
    try {
      const res = await apiV1Fetch<CompiledHypothesisPreview>('/strategies/from-hypothesis', {
        method: 'POST',
        body: JSON.stringify({
          hypothesis: hypothesisText,
          universe: draft.universeDefault === 'CUSTOM' ? 'LQ45' : draft.universeDefault,
          timeframe: draft.timeframe || '1D',
          initialCapital: 100_000_000,
        }),
      });
      setCompiledPreview(res);
      notify('success', 'Hipotesis dikompilasi. Periksa asumsi & klik Konfirmasi untuk menerapkan.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengompilasi hipotesis.');
    } finally {
      setCompilingHypothesis(false);
    }
  };

  const handleConfirmCompiledHypothesis = () => {
    if (!compiledPreview) return;
    const dsl = compiledPreview.strategyDsl;
    syncDraft({
      ...draft,
      id: undefined,
      isTemplate: false,
      slug: `hyp-${Date.now().toString(36)}`,
      name: compiledPreview.strategyName || dsl.name || 'Strategi Hipotesis Kustom',
      category: 'MULTI_FACTOR',
      universeDefault: (compiledPreview.recommendedConfig.universe as StrategyDslDefinition['universeDefault']) || draft.universeDefault,
      timeframe: compiledPreview.recommendedConfig.timeframe || draft.timeframe,
      description: compiledPreview.hypothesisSummary || compiledPreview.rationale,
      entryRules: Array.isArray(dsl.entryRules) ? dsl.entryRules : draft.entryRules,
      exitRules: Array.isArray(dsl.exitRules) ? dsl.exitRules : draft.exitRules,
      riskRules: dsl.riskRules ?? draft.riskRules,
      scientificMeta: {
        discipline: 'MULTI_FACTOR_HYBRID',
        scientificFoundation: compiledPreview.scientificDiscipline,
        marketHypothesis: compiledPreview.hypothesisSummary,
        variablesUsed: compiledPreview.indicatorsRequired.map((i) => i.code),
        entryLogicSummary: compiledPreview.rationale,
        exitLogicSummary: 'Sesuai aturan exit & risk rules terkompilasi.',
        positionSizingGuidance: compiledPreview.recommendedConfig.positionSizing,
        riskManagementGuidance: `Stop Loss ${dsl.riskRules?.stopLossPct ?? 6}% · Maks ${compiledPreview.recommendedConfig.maxPositions} posisi.`,
        regimeCompatibility: 'Lihat asumsi dan hasil validasi di dashboard backtest.',
        expectedBehavior: compiledPreview.rationale,
        knownLimitations: compiledPreview.limitations.join('; '),
      },
    });
    setValidationResult(compiledPreview.validation ?? null);
    setCompiledPreview(null);
    notify('success', 'Strategi dari hipotesis diterapkan ke Rule Canvas.');
  };

  const handleValidate = async () => {
    try {
      const res = await apiV1Fetch<{ valid: boolean; errors: string[]; warnings: string[] }>(
        '/strategies/validate',
        { method: 'POST', body: JSON.stringify(draft) }
      );
      setValidationResult(res);
      if (res.valid) notify('success', 'Aturan Strategy DSL lolos validasi.');
      else notify('error', res.errors[0] || 'Validasi DSL gagal.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memvalidasi strategi.');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        name: draft.name,
        category: draft.category,
        universeDefault: draft.universeDefault,
        timeframe: draft.timeframe,
        description: draft.description,
        entryRules: draft.entryRules,
        exitRules: draft.exitRules,
        riskRules: draft.riskRules,
        defaultParams: draft.defaultParams,
      };
      if (draft.id && !draft.isTemplate) {
        const res = await apiV1Fetch<{ strategy: { id: string; activeVersion?: number } }>(
          `/strategies/${encodeURIComponent(draft.id)}`,
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        syncDraft({ ...draft, version: res.strategy.activeVersion ?? (draft.version ?? 1) + 1 });
        notify('success', `Strategi diperbarui ke versi v${res.strategy.activeVersion ?? (draft.version ?? 1) + 1}.`);
      } else {
        const res = await apiV1Fetch<{ strategy: { id: string; slug: string; activeVersion?: number } }>(
          '/strategies',
          { method: 'POST', body: JSON.stringify(payload) }
        );
        syncDraft({ ...draft, id: res.strategy.id, slug: res.strategy.slug, isTemplate: false, version: 1 });
        notify('success', `Strategi "${draft.name}" berhasil disimpan.`);
      }
      await refreshStrategies();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan strategi.');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyJson = async () => {
    try {
      const parsed = JSON.parse(jsonText) as StrategyDslDefinition;
      if (!parsed || !Array.isArray(parsed.entryRules) || parsed.entryRules.length === 0) {
        notify('error', 'Skema JSON tidak lengkap: entryRules minimal harus berisi 1 grup aturan.');
        return;
      }
      const res = await apiV1Fetch<{ valid: boolean; errors: string[]; warnings: string[] }>(
        '/strategies/validate',
        { method: 'POST', body: JSON.stringify(parsed) }
      );
      setValidationResult(res);
      if (!res.valid) {
        notify('error', res.errors[0] || 'Validasi skema JSON gagal.');
        return;
      }
      syncDraft(parsed);
      notify('success', 'JSON DSL tervalidasi dan diterapkan ke builder.');
    } catch {
      notify('error', 'Sintaks JSON tidak valid.');
    }
  };

  const handleRunDirectly = async () => {
    if (draft.dataDependencies?.requiresRealBrokerFlow || draft.dataDependencies?.requiresOrderBookL2) {
      const targetSym = draft.universeDefault === 'IDX30' ? 'BBCA' : 'BBCA';
      try {
        const chk = await apiV1Fetch<{ status?: string; rowsCount?: number }>(`/../smart-money/broker-flow/${targetSym}`, { method: 'GET' }).catch(() => null);
        if (draft.dataDependencies.requiresRealBrokerFlow && (!chk || chk.status !== 'AVAILABLE')) {
          notify(
            'error',
            'Backtest diblokir: Strategi membutuhkan data Broker Summary KSEI riil (saat ini DATA NOT AVAILABLE). Impor data di Smart Money Lab atau gunakan template OHLCV Proxy.'
          );
          return;
        }
      } catch {
        // continue to server check
      }
      if (draft.dataDependencies.requiresOrderBookL2) {
        notify(
          'error',
          'Backtest diblokir: Strategi membutuhkan Order Book L2 riil (DATA NOT AVAILABLE tanpa impor tick L2). Beralihlah ke template Volume Breakout Proxy.'
        );
        return;
      }
    }
    const res = await runBacktestV2({
      name: draft.name,
      mode: 'MULTI_ASSET',
      strategyType: draft.category,
      strategyDsl: draft,
      universe: draft.universeDefault === 'CUSTOM' ? 'LQ45' : draft.universeDefault,
      timeframe: draft.timeframe,
      executionTiming: 'NEXT_BAR_OPEN',
      riskControls: draft.riskRules as unknown as Record<string, unknown>,
    });
    if (res) {
      navigate('/quant-lab/backtesting');
    }
  };

  const renderOperandEditor = (
    op: DslOperand | undefined,
    onChange: (next: DslOperand) => void,
    sideLabel: string
  ) => {
    const current: DslOperand = op ?? { kind: 'CONSTANT', value: 0 };
    const spec = current.kind === 'INDICATOR' ? findIndicatorSpec(current.indicator) : null;

    return (
      <div className="flex flex-wrap items-center gap-1 min-w-0">
        <select
          aria-label={`Jenis operan ${sideLabel}`}
          value={current.kind}
          onChange={(e) => {
            const k = e.target.value as DslOperand['kind'];
            if (k === 'CONSTANT') onChange({ kind: 'CONSTANT', value: 0 });
            else if (k === 'PRICE') onChange({ kind: 'PRICE', field: 'close', shift: 0, timeframe: '1D' });
            else if (k === 'FUNDAMENTAL') onChange({ kind: 'FUNDAMENTAL', field: 'per' });
            else {
              onChange({
                kind: 'INDICATOR',
                indicator: 'EMA',
                field: 'value',
                params: { period: 20 },
                shift: 0,
                timeframe: '1D',
              });
            }
          }}
          className="wt-select !h-7 w-[72px] text-[10px]"
        >
          <option value="INDICATOR">IND</option>
          <option value="PRICE">PRICE</option>
          <option value="CONSTANT">VAL</option>
          <option value="FUNDAMENTAL">FUND</option>
        </select>

        {current.kind === 'INDICATOR' && spec && (
          <>
            <select
              aria-label={`Indikator ${sideLabel}`}
              value={spec.code}
              onChange={(e) => {
                const nextSpec = findIndicatorSpec(e.target.value);
                onChange({
                  ...current,
                  kind: 'INDICATOR',
                  indicator: nextSpec.code,
                  field: nextSpec.fields[0] ?? 'value',
                  params: { ...nextSpec.defaultParams },
                });
              }}
              className="wt-select !h-7 min-w-[115px] flex-1 font-mono text-[10px]"
            >
              {INDICATOR_CATEGORIES.map((cat) => (
                <optgroup key={cat.key} label={cat.label}>
                  {INDICATOR_SPECS.filter((s) => s.category === cat.key).map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} — {s.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            {spec.fields.length > 1 && (
              <select
                aria-label={`Field output ${sideLabel}`}
                value={current.field || spec.fields[0]}
                onChange={(e) => onChange({ ...current, field: e.target.value })}
                className="wt-select !h-7 w-20 font-mono text-[10px]"
              >
                {spec.fields.map((f) => (
                  <option key={f} value={f}>
                    .{f}
                  </option>
                ))}
              </select>
            )}

            {Object.entries(spec.defaultParams).map(([pKey, pDef]) => (
              <label key={pKey} className="inline-flex items-center gap-0.5 text-[9.5px] font-mono text-[var(--wt-muted)]">
                <span>{pKey}:</span>
                <input
                  type="number"
                  step={pKey.includes('step') || pKey === 'multiplier' || pKey === 'stdDev' ? '0.1' : '1'}
                  min={0.01}
                  max={500}
                  aria-label={`Param ${pKey} ${sideLabel}`}
                  value={current.params?.[pKey] ?? pDef}
                  onChange={(e) =>
                    onChange({
                      ...current,
                      params: { ...(current.params ?? spec.defaultParams), [pKey]: Number(e.target.value) || pDef },
                    })
                  }
                  className="wt-input !h-7 w-12 font-mono text-[10px]"
                />
              </label>
            ))}

            <select
              aria-label={`Timeframe ${sideLabel}`}
              value={current.timeframe || '1D'}
              onChange={(e) => onChange({ ...current, timeframe: e.target.value as '1D' | '1W' | '1M' })}
              className="wt-select !h-7 w-14 font-mono text-[10px]"
              title="Timeframe operan (anti look-ahead)"
            >
              <option value="1D">1D</option>
              <option value="1W">1W</option>
              <option value="1M">1M</option>
            </select>

            <label className="inline-flex items-center gap-0.5 text-[9.5px] font-mono text-[var(--wt-muted)]" title="Lag bar (t - shift)">
              <span>t-</span>
              <input
                type="number"
                min={0}
                max={20}
                aria-label={`Shift bar ${sideLabel}`}
                value={current.shift ?? 0}
                onChange={(e) => onChange({ ...current, shift: Math.max(0, Number(e.target.value) || 0) })}
                className="wt-input !h-7 w-10 font-mono text-[10px]"
              />
            </label>
          </>
        )}

        {current.kind === 'PRICE' && (
          <>
            <select
              aria-label={`Kolom harga ${sideLabel}`}
              value={current.field || 'close'}
              onChange={(e) => onChange({ ...current, field: e.target.value })}
              className="wt-select !h-7 w-24 font-mono text-[10.5px]"
            >
              <option value="close">Close</option>
              <option value="open">Open</option>
              <option value="high">High</option>
              <option value="low">Low</option>
              <option value="volume">Volume</option>
            </select>
            <select
              aria-label={`Timeframe harga ${sideLabel}`}
              value={current.timeframe || '1D'}
              onChange={(e) => onChange({ ...current, timeframe: e.target.value as '1D' | '1W' | '1M' })}
              className="wt-select !h-7 w-14 font-mono text-[10px]"
            >
              <option value="1D">1D</option>
              <option value="1W">1W</option>
              <option value="1M">1M</option>
            </select>
          </>
        )}

        {current.kind === 'FUNDAMENTAL' && (
          <select
            aria-label={`Metrik fundamental ${sideLabel}`}
            value={current.field || 'per'}
            onChange={(e) => onChange({ ...current, field: e.target.value })}
            className="wt-select !h-7 flex-1 min-w-[110px] font-mono text-[10.5px]"
          >
            <option value="per">PER (x)</option>
            <option value="pbv">PBV (x)</option>
            <option value="roePct">ROE (%)</option>
            <option value="dividendYieldPct">Div Yield (%)</option>
            <option value="netMarginPct">Net Margin (%)</option>
            <option value="der">DER (x)</option>
          </select>
        )}

        {current.kind === 'CONSTANT' && (
          <input
            type="number"
            step="any"
            aria-label={`Nilai konstanta ${sideLabel}`}
            value={current.value ?? 0}
            onChange={(e) => onChange({ kind: 'CONSTANT', value: Number(e.target.value) })}
            className="wt-input !h-7 w-20 font-mono text-[10.5px]"
          />
        )}
      </div>
    );
  };

  const renderRuleGroup = (
    target: 'entryRules' | 'exitRules',
    grp: DslRuleGroup,
    path: number[],
    depth = 0
  ): React.ReactNode => (
    <div
      key={grp.id}
      className={`p-2.5 rounded-lg border border-[var(--wt-border)] ${
        depth === 0 ? 'bg-[var(--wt-bg)]' : 'bg-[var(--wt-surface)] ml-2 sm:ml-4 border-l-2 border-l-[var(--wt-blue)]'
      } space-y-2`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px]">
          <span className="font-mono font-semibold text-[var(--wt-blue)]">
            {depth === 0 ? (target === 'entryRules' ? 'IF ENTRY' : 'IF EXIT') : `SUB-GRUP L${depth + 1}`}
          </span>
          <select
            aria-label={`Operator logika grup ${target} kedalaman ${depth + 1}`}
            value={grp.logic}
            onChange={(e) => updateGroupLogicAtPath(target, path, e.target.value as DslLogicalOperator)}
            className="wt-select !h-7 text-[10.5px] font-mono"
          >
            <option value="AND">ALL (AND)</option>
            <option value="OR">ANY (OR)</option>
            <option value="NOT">NEGATE (NOT)</option>
          </select>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => addConditionAtPath(target, path)}
            className="wt-btn-secondary !h-6 !px-2 text-[10px]"
          >
            <Plus className="w-3 h-3" />
            <span>Kondisi</span>
          </button>
          {depth < 3 && (
            <button
              type="button"
              onClick={() => addSubGroupAtPath(target, path)}
              className="wt-btn-secondary !h-6 !px-2 text-[10px]"
              title="Tambah sub-grup logika AND/OR/NOT bersarang"
            >
              <Layers className="w-3 h-3" />
              <span>Sub-Grup</span>
            </button>
          )}
          {(depth > 0 || draft[target].length > 1) && (
            <button
              type="button"
              onClick={() => removeGroupAtPath(target, path)}
              aria-label="Hapus grup aturan"
              className="p-1 rounded text-[var(--wt-muted)] hover:text-[#EF4444]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        {grp.conditions.map((cond, cIdx) => {
          const isUnary = cond.operator === 'RISING' || cond.operator === 'FALLING';
          const isRange = cond.operator === 'BETWEEN' || cond.operator === 'OUTSIDE';

          return (
            <div
              key={cond.id}
              className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1.5 text-[11px]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[9.5px] uppercase text-[var(--wt-muted)] w-9">Kiri</span>
                    {renderOperandEditor(
                      cond.left,
                      (next) => updateConditionAtPath(target, path, cIdx, { left: next }),
                      'kiri'
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[9.5px] uppercase text-[var(--wt-muted)] w-9">Op</span>
                    <select
                      aria-label="Operator perbandingan kondisi"
                      value={cond.operator}
                      onChange={(e) => {
                        const nextOp = e.target.value as DslComparisonOperator;
                        const patch: Partial<DslCondition> = { operator: nextOp };
                        if ((nextOp === 'BETWEEN' || nextOp === 'OUTSIDE') && !cond.upper) {
                          patch.upper = { kind: 'CONSTANT', value: (cond.right?.value ?? 50) + 20 };
                        }
                        updateConditionAtPath(target, path, cIdx, patch);
                      }}
                      className="wt-select !h-7 w-32 font-mono text-[10.5px]"
                    >
                      {OPERATORS.map((op) => (
                        <option key={op.value} value={op.value}>
                          {op.label}
                        </option>
                      ))}
                    </select>
                    {isUnary && (
                      <span className="font-mono text-[10px] text-[var(--wt-muted)]">
                        dibanding bar sebelumnya (t-1)
                      </span>
                    )}
                  </div>

                  {!isUnary && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[9.5px] uppercase text-[var(--wt-muted)] w-9">
                        {isRange ? 'Bawah' : 'Kanan'}
                      </span>
                      {renderOperandEditor(
                        cond.right,
                        (next) => updateConditionAtPath(target, path, cIdx, { right: next }),
                        isRange ? 'batas bawah' : 'kanan'
                      )}
                    </div>
                  )}

                  {isRange && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[9.5px] uppercase text-[var(--wt-muted)] w-9">Atas</span>
                      {renderOperandEditor(
                        cond.upper ?? { kind: 'CONSTANT', value: 75 },
                        (next) => updateConditionAtPath(target, path, cIdx, { upper: next }),
                        'batas atas'
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  aria-label="Hapus kondisi"
                  onClick={() => removeConditionAtPath(target, path, cIdx)}
                  className="p-1 rounded text-[var(--wt-muted)] hover:text-[#EF4444] shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {(grp.groups ?? []).map((sub, sIdx) => renderRuleGroup(target, sub, [...path, sIdx], depth + 1))}
      </div>
    </div>
  );

  return (
    <div className="space-y-3" data-testid="quant-strategy-builder">
      <QuantLabChrome
        title="Multidisciplinary Strategy Builder & Hypothesis Compiler"
        subtitle="Rancang strategi kuantitatif dengan 7 mode konstruksi (A–G): 43 indikator, sub-grup logika bersarang AND/OR/NOT, model fisika/entropi, smart money proxy, multi-timeframe, kombinasi, dan konverter hipotesis bahasa alami."
        actions={
          <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
            <SegmentedControl
              ariaLabel="Mode Tampilan Builder"
              value={viewTab}
              onChange={setViewTab}
              options={[
                { value: 'BUILDER', label: 'Rule Canvas' },
                { value: 'FLOWCHART', label: 'Flowchart' },
                { value: 'JSON', label: 'JSON DSL' },
              ]}
            />
            <button
              type="button"
              onClick={handleValidate}
              className="wt-btn-secondary !h-8 !px-2.5 text-[11px]"
            >
              Validasi DSL
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="wt-btn-secondary !h-8 !px-2.5 text-[11px]"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan'}</span>
            </button>
            <button
              type="button"
              onClick={handleRunDirectly}
              disabled={runningBacktest}
              className="wt-btn-primary !h-8 !px-3 text-[11px]"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Jalankan Backtest</span>
            </button>
          </div>
        }
      />

      {/* 7 Construction Modes Bar (A–G) */}
      <Panel className="p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase text-[var(--wt-muted)] mr-1">Mode Konstruksi:</span>
          {CONSTRUCTION_MODES.map((m) => (
            <button
              key={m.code}
              type="button"
              title={m.title}
              onClick={() => setMode(m.code)}
              className={`h-7 px-2.5 rounded border text-[10.5px] font-medium transition-colors ${
                mode === m.code
                  ? 'border-[var(--wt-blue)] bg-[var(--wt-blue)]/10 text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)] font-semibold'
                  : 'border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
              }`}
            >
              {m.short}
            </button>
          ))}
        </div>
      </Panel>

      {/* Mode F: Strategy Combination Panel */}
      {mode === 'F' && (
        <Panel className="p-3.5 space-y-3" data-testid="builder-mode-combination">
          <SectionHeader
            title="Mode F: Kombinasikan Dua Blueprint Strategi"
            meta={['Gabungkan konfirmasi AND atau union OR multi-rezim secara otomatis']}
          />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
            <div>
              <label htmlFor="cmb-a" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Strategi Pertama</label>
              <select
                id="cmb-a"
                value={comboSlugA}
                onChange={(e) => setComboSlugA(e.target.value)}
                className="wt-select w-full !h-8 text-xs"
              >
                {STRATEGY_LIBRARY_TEMPLATES.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cmb-logic" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Operator Gabung</label>
              <select
                id="cmb-logic"
                value={comboLogic}
                onChange={(e) => setComboLogic(e.target.value as 'AND' | 'OR')}
                className="wt-select w-full !h-8 text-xs font-mono"
              >
                <option value="AND">AND (Konfirmasi Ketat)</option>
                <option value="OR">OR (Multi-Regime Union)</option>
              </select>
            </div>
            <div>
              <label htmlFor="cmb-b" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Strategi Kedua</label>
              <select
                id="cmb-b"
                value={comboSlugB}
                onChange={(e) => setComboSlugB(e.target.value)}
                className="wt-select w-full !h-8 text-xs"
              >
                {STRATEGY_LIBRARY_TEMPLATES.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" onClick={handleApplyCombination} className="wt-btn-primary !h-8 text-xs">
              <GitMerge className="w-3.5 h-3.5" />
              <span>Gabungkan ke Rule Canvas</span>
            </button>
          </div>
        </Panel>
      )}

      {/* Mode G: Natural-Language Hypothesis -> Strategy Compiler */}
      {mode === 'G' && (
        <Panel className="p-3.5 space-y-3" data-testid="builder-mode-hypothesis">
          <SectionHeader
            title="Mode G: Konverter Hipotesis Bahasa Alami → Strategi DSL"
            meta={['Menghasilkan aturan tervalidasi beserta asumsi & keterbatasan sebelum dikonfirmasi']}
          />
          <div className="space-y-2">
            <textarea
              rows={3}
              value={hypothesisText}
              onChange={(e) => setHypothesisText(e.target.value)}
              placeholder="Contoh: Beli saham LQ45 saat aliran dana akumulasi CMF positif dan volume melonjak RVOL >= 1.2 di atas EMA 20, stop loss 6% take profit 18%."
              aria-label="Tuliskan hipotesis strategi bahasa alami"
              className="wt-input w-full !h-auto p-2.5 text-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-[var(--wt-muted)]">Contoh cepat:</span>
                {[
                  'Strategi akumulasi smart money CMF & RVOL di atas EMA 20 dengan stop loss 6% dan take profit 18%',
                  'Mean reversion oversold RSI < 35 atau Z-Score rendah pada saham fundamental ROE kuat, stop loss 5%',
                  'Model fisika velocity positif dengan filter entropy rendah dan trailing stop 6%',
                ].map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setHypothesisText(sample)}
                    className="h-6 px-2 rounded border border-[var(--wt-border)] text-[10px] text-[var(--wt-muted)] hover:text-[var(--wt-blue)]"
                  >
                    Contoh {idx + 1}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCompileHypothesis}
                disabled={compilingHypothesis}
                className="wt-btn-primary !h-8 !px-3 text-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{compilingHypothesis ? 'Mengompilasi...' : 'Kompilasi Hipotesis ke DSL'}</span>
              </button>
            </div>
          </div>

          {compiledPreview && (
            <div className="p-3 rounded-lg border border-[var(--wt-blue)]/40 bg-[var(--wt-bg)] space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-heading font-bold text-[var(--wt-text)]">{compiledPreview.strategyName}</div>
                  <div className="font-mono text-[10.5px] text-[var(--wt-muted)]">
                    Sumber: {compiledPreview.source === 'GEMINI' ? 'AI Hypothesis Compiler' : 'Deterministic Quantitative Parser'} ·{' '}
                    {compiledPreview.scientificDiscipline}
                  </div>
                </div>
                <StatusTextBadge
                  label={compiledPreview.validation?.valid !== false ? 'DSL TERVALIDASI' : 'PERLU PERBAIKAN'}
                  tone={compiledPreview.validation?.valid !== false ? 'positive' : 'negative'}
                />
              </div>

              <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">{compiledPreview.rationale}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[var(--wt-muted)]">Asumsi Eksplisit</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[var(--wt-text)]">
                    {compiledPreview.assumptions.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#92400E] dark:text-[#FBBF24]">Keterbatasan & Risiko Model</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[var(--wt-text)]">
                    {compiledPreview.limitations.map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCompiledPreview(null)}
                  className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                >
                  Batalkan
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCompiledHypothesis}
                  className="wt-btn-primary !h-7 !px-3 text-[11px]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Konfirmasi & Terapkan ke Builder</span>
                </button>
              </div>
            </div>
          )}
        </Panel>
      )}

      {validationResult && (
        <Panel className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {validationResult.valid ? (
              <CheckCircle2 className="w-4 h-4 text-[#166534] dark:text-[#22C55E]" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#B91C1C] dark:text-[#F87171]" />
            )}
            <span className="font-medium">
              {validationResult.valid
                ? 'Validasi DSL Sukses — Bebas look-ahead dan kontradiksi logika.'
                : validationResult.errors.join(' · ')}
            </span>
          </div>
          {validationResult.warnings.length > 0 && (
            <span className="text-[11px] text-[#92400E] dark:text-[#F59E0B]">
              Peringatan: {validationResult.warnings.join(' · ')}
            </span>
          )}
        </Panel>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Left Panel: Component Catalog */}
        <Panel className="xl:col-span-3 p-3.5 space-y-2.5">
          <SectionHeader
            title="Katalog Blok Strategi"
            meta={[
              mode === 'C'
                ? 'Preset Fisika, Entropi & Ekonometrika'
                : mode === 'D'
                  ? 'Preset Smart Money Proxy (OHLCV)'
                  : mode === 'E'
                    ? 'Blok Multi-Timeframe 1W/1M'
                    : '43 Indikator & Preset Siap Pakai',
            ]}
          />
          {mode === 'D' && (
            <div className="p-2 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[10.5px] text-[#92400E] dark:text-[#FBBF24]">
              Semua blok Smart Money/Wyckoff merupakan proxy berbasis OHLCV harian (bukan data order-book atau broker summary).
            </div>
          )}
          <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-0.5">
            {visibleQuickBlocks.map((comp) => (
              <div
                key={comp.label}
                className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-[var(--wt-text)]">{comp.label}</span>
                  <span className="text-[9.5px] font-mono text-[var(--wt-muted)]">{comp.tag}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => addConditionAtPath('entryRules', [0], comp)}
                    className="flex-1 h-6 rounded border border-[#16A34A]/40 bg-[#16A34A]/10 text-[#166534] dark:text-[#22C55E] text-[10px] font-medium hover:bg-[#16A34A]/20"
                  >
                    + Entry
                  </button>
                  <button
                    type="button"
                    onClick={() => addConditionAtPath('exitRules', [0], comp)}
                    className="flex-1 h-6 rounded border border-[#EF4444]/40 bg-[#EF4444]/10 text-[#B91C1C] dark:text-[#F87171] text-[10px] font-medium hover:bg-[#EF4444]/20"
                  >
                    + Exit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        {/* Center Panel: Rule Canvas / Flowchart / JSON */}
        <Panel className="xl:col-span-6 p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <div className="sm:col-span-2">
              <label htmlFor="sb-strategy-name" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                Nama Strategi
              </label>
              <input
                id="sb-strategy-name"
                type="text"
                value={draft.name}
                onChange={(e) => syncDraft({ ...draft, name: e.target.value })}
                className="wt-input w-full !h-8 text-xs font-medium"
              />
            </div>
            <div>
              <label htmlFor="sb-strategy-category" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                Kategori
              </label>
              <select
                id="sb-strategy-category"
                value={draft.category}
                onChange={(e) => syncDraft({ ...draft, category: e.target.value as StrategyDslDefinition['category'] })}
                className="wt-select w-full !h-8 text-[11px]"
              >
                <option value="TREND">Trend Following</option>
                <option value="MOMENTUM">Momentum</option>
                <option value="MEAN_REVERSION">Mean Reversion</option>
                <option value="VOLATILITY">Volatility</option>
                <option value="VOLUME">Volume Flow</option>
                <option value="MULTI_FACTOR">Multi-Factor</option>
              </select>
            </div>
            <div>
              <label htmlFor="sb-strategy-tf" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">
                Timeframe Dasar
              </label>
              <select
                id="sb-strategy-tf"
                value={draft.timeframe || '1D'}
                onChange={(e) => syncDraft({ ...draft, timeframe: e.target.value as '1D' | '1W' | '1M' })}
                className="wt-select w-full !h-8 text-[11px] font-mono"
              >
                <option value="1D">1D (Harian)</option>
                <option value="1W">1W (Mingguan)</option>
                <option value="1M">1M (Bulanan)</option>
              </select>
            </div>
          </div>

          {viewTab === 'BUILDER' && (
            <div className="space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#166534] dark:text-[#22C55E]">
                    Aturan Entry (Sinyal Beli)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => addTopLevelGroup('entryRules')}
                      className="wt-btn-secondary !h-6 !px-2 text-[10px]"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Grup OR/AND Baru</span>
                    </button>
                  </div>
                </div>
                {draft.entryRules.map((g, idx) => renderRuleGroup('entryRules', g, [idx], 0))}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#B91C1C] dark:text-[#F87171]">
                    Aturan Exit (Sinyal Keluar)
                  </span>
                  <button
                    type="button"
                    onClick={() => addTopLevelGroup('exitRules')}
                    className="wt-btn-secondary !h-6 !px-2 text-[10px]"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Blok Exit</span>
                  </button>
                </div>
                {draft.exitRules.length === 0 ? (
                  <p className="text-[11px] text-[var(--wt-muted)] p-2 rounded border border-dashed border-[var(--wt-border)]">
                    Belum ada kondisi exit teknikal. Posisi akan keluar berdasarkan Stop Loss, Take Profit, atau Trailing Stop di panel kanan.
                  </p>
                ) : (
                  draft.exitRules.map((g, idx) => renderRuleGroup('exitRules', g, [idx], 0))
                )}
              </div>
            </div>
          )}

          {viewTab === 'FLOWCHART' && (
            <div className="p-3 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--wt-text)]">
                <Eye className="w-4 h-4 text-[var(--wt-blue)]" />
                <span>Alur Eksekusi Pipeline Strategi</span>
              </div>
              <div className="flex flex-col gap-2">
                <div className="p-2.5 rounded border border-[#3B82F6]/40 bg-[#3B82F6]/10 text-xs">
                  <div className="font-mono text-[10px] text-[var(--wt-blue)] font-semibold">1. DATA & UNIVERSE FILTER</div>
                  <div className="mt-1 font-medium">
                    Universe {draft.universeDefault} · Timeframe {draft.timeframe} · Anti-Survivorship Point-in-Time
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--wt-muted)] mx-auto rotate-90" />
                <div className="p-2.5 rounded border border-[#16A34A]/40 bg-[#16A34A]/10 text-xs">
                  <div className="font-mono text-[10px] text-[#166534] dark:text-[#22C55E] font-semibold">
                    2. ENTRY CONDITIONS (NESTED BOOLEAN DSL)
                  </div>
                  {draft.entryRules.map((g) => (
                    <div key={g.id} className="mt-1 font-mono text-[11px] break-words">
                      {summarizeGroup(g)}
                    </div>
                  ))}
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--wt-muted)] mx-auto rotate-90" />
                <div className="p-2.5 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-xs">
                  <div className="font-mono text-[10px] text-[#92400E] dark:text-[#F59E0B] font-semibold">
                    3. ORDER EXECUTION & RISK GUARD
                  </div>
                  <div className="mt-1 font-mono text-[11px]">
                    SL: {draft.riskRules.stopLossPct ?? 'Off'}% · TP: {draft.riskRules.takeProfitPct ?? 'Off'}% · Trailing:{' '}
                    {draft.riskRules.trailingStopPct ?? 'Off'}% · Max Hold: {draft.riskRules.maxHoldingDays ?? 'Off'} hari
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--wt-muted)] mx-auto rotate-90" />
                <div className="p-2.5 rounded border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs">
                  <div className="font-mono text-[10px] text-[#B91C1C] dark:text-[#F87171] font-semibold">4. SIGNAL EXIT</div>
                  {draft.exitRules.length === 0 ? (
                    <div className="mt-1 font-mono text-[11px]">Risk Exit Only</div>
                  ) : (
                    draft.exitRules.map((g) => (
                      <div key={g.id} className="mt-1 font-mono text-[11px] break-words">
                        {summarizeGroup(g)}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {viewTab === 'JSON' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--wt-muted)]">
                  <Code2 className="w-3.5 h-3.5" />
                  <span>Declarative Strategy JSON DSL</span>
                </span>
                <button type="button" onClick={handleApplyJson} className="wt-btn-secondary !h-7 !px-2 text-[10.5px]">
                  Validasi & Terapkan JSON
                </button>
              </div>
              <textarea
                rows={18}
                aria-label="Declarative Strategy JSON DSL"
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                className="wt-input w-full !h-auto p-2.5 font-mono text-[11px] leading-relaxed"
              />
            </div>
          )}
        </Panel>

        {/* Right Panel: Risk Rules & Strategy Metadata */}
        <Panel className="xl:col-span-3 p-3.5 space-y-3">
          <SectionHeader
            title="Aturan Risiko & Metadata"
            actions={<StatusTextBadge label={`v${draft.version ?? 1}`} tone="info" />}
          />

          <div className="space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="sb-stop-loss" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Stop Loss (%)
                </label>
                <input
                  id="sb-stop-loss"
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  value={draft.riskRules.stopLossPct ?? ''}
                  onChange={(e) =>
                    syncDraft({
                      ...draft,
                      riskRules: { ...draft.riskRules, stopLossPct: e.target.value ? Number(e.target.value) : null },
                    })
                  }
                  placeholder="Off"
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="sb-take-profit" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Take Profit (%)
                </label>
                <input
                  id="sb-take-profit"
                  type="number"
                  step="1"
                  min={0}
                  max={200}
                  value={draft.riskRules.takeProfitPct ?? ''}
                  onChange={(e) =>
                    syncDraft({
                      ...draft,
                      riskRules: { ...draft.riskRules, takeProfitPct: e.target.value ? Number(e.target.value) : null },
                    })
                  }
                  placeholder="Off"
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="sb-trailing-stop" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Trailing Stop (%)
                </label>
                <input
                  id="sb-trailing-stop"
                  type="number"
                  step="0.5"
                  min={0}
                  max={40}
                  value={draft.riskRules.trailingStopPct ?? ''}
                  onChange={(e) =>
                    syncDraft({
                      ...draft,
                      riskRules: { ...draft.riskRules, trailingStopPct: e.target.value ? Number(e.target.value) : null },
                    })
                  }
                  placeholder="Off"
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="sb-max-holding" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Max Holding (Hari)
                </label>
                <input
                  id="sb-max-holding"
                  type="number"
                  min={1}
                  max={365}
                  value={draft.riskRules.maxHoldingDays ?? ''}
                  onChange={(e) =>
                    syncDraft({
                      ...draft,
                      riskRules: { ...draft.riskRules, maxHoldingDays: e.target.value ? Number(e.target.value) : null },
                    })
                  }
                  placeholder="Off"
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="sb-partial-exit" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Partial Exit (%)
                </label>
                <input
                  id="sb-partial-exit"
                  type="number"
                  min={0}
                  max={90}
                  value={draft.riskRules.partialExitPct ?? ''}
                  onChange={(e) =>
                    syncDraft({
                      ...draft,
                      riskRules: { ...draft.riskRules, partialExitPct: e.target.value ? Number(e.target.value) : null },
                    })
                  }
                  placeholder="0%"
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="sb-cooldown" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                  Cooldown (Bar)
                </label>
                <input
                  id="sb-cooldown"
                  type="number"
                  min={0}
                  max={60}
                  value={draft.riskRules.reentryCooldownDays ?? 0}
                  onChange={(e) =>
                    syncDraft({
                      ...draft,
                      riskRules: { ...draft.riskRules, reentryCooldownDays: Number(e.target.value) || 0 },
                    })
                  }
                  className="wt-input w-full !h-8 font-mono text-[11px]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sb-description" className="block text-[10px] text-[var(--wt-muted)] mb-1">
                Deskripsi Hipotesis Strategi
              </label>
              <textarea
                id="sb-description"
                rows={4}
                value={draft.description}
                onChange={(e) => syncDraft({ ...draft, description: e.target.value })}
                className="wt-input w-full !h-auto p-2 text-[11px]"
              />
            </div>

            {draft.scientificMeta && (
              <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1.5 text-[10.5px]">
                <div className="font-mono text-[10px] uppercase text-[var(--wt-blue)] font-semibold">
                  {DISCIPLINE_LABELS[draft.scientificMeta.discipline]}
                </div>
                <div className="text-[var(--wt-text)]">
                  <strong>Landasan:</strong> {draft.scientificMeta.scientificFoundation}
                </div>
                <div className="text-[var(--wt-muted)]">
                  <strong>Rezim Ideal:</strong> {draft.scientificMeta.regimeCompatibility}
                </div>
                <div className="text-[var(--wt-muted)]">
                  <strong>Keterbatasan:</strong> {draft.scientificMeta.knownLimitations}
                </div>
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
