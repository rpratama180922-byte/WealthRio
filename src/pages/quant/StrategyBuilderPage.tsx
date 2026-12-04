import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, CheckCircle2, AlertTriangle, Play, Save, ArrowRight, Eye, Code2 } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useQuantLab } from '../../context/QuantLabContext.tsx';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import { Panel, SectionHeader, SegmentedControl, StatusTextBadge } from '../../components/ui/TerminalPrimitives.tsx';
import type {
  DslComparisonOperator,
  DslCondition,
  DslLogicalOperator,
  DslOperand,
  DslRuleGroup,
  StrategyDslDefinition,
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

const QUICK_COMPONENTS: Array<{
  label: string;
  category: string;
  operand: DslOperand;
  defaultOp: DslComparisonOperator;
  defaultRight?: DslOperand;
}> = [
  {
    label: 'EMA Crossover (12 / 26)',
    category: 'Trend',
    operand: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 12 }, shift: 0 },
    defaultOp: 'CROSS_ABOVE',
    defaultRight: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 26 }, shift: 0 },
  },
  {
    label: 'Close > SMA(50)',
    category: 'Trend',
    operand: { kind: 'PRICE', field: 'close', shift: 0 },
    defaultOp: '>',
    defaultRight: { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 50 }, shift: 0 },
  },
  {
    label: 'RSI(14) Oversold (< 35)',
    category: 'Momentum',
    operand: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 },
    defaultOp: '<',
    defaultRight: { kind: 'CONSTANT', value: 35 },
  },
  {
    label: 'MACD Cross Above Signal',
    category: 'Momentum',
    operand: { kind: 'INDICATOR', indicator: 'MACD', field: 'macd', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 },
    defaultOp: 'CROSS_ABOVE',
    defaultRight: { kind: 'INDICATOR', indicator: 'MACD', field: 'signal', params: { fast: 12, slow: 26, signal: 9 }, shift: 0 },
  },
  {
    label: 'Supertrend Bullish (+1)',
    category: 'Trend',
    operand: { kind: 'INDICATOR', indicator: 'SUPERTREND', field: 'direction', params: { period: 10, multiplier: 3 }, shift: 0 },
    defaultOp: '==',
    defaultRight: { kind: 'CONSTANT', value: 1 },
  },
  {
    label: 'ADX(14) > 20',
    category: 'Trend',
    operand: { kind: 'INDICATOR', indicator: 'ADX', field: 'adx', params: { period: 14 }, shift: 0 },
    defaultOp: '>',
    defaultRight: { kind: 'CONSTANT', value: 20 },
  },
  {
    label: 'Close < Lower Bollinger',
    category: 'Volatility',
    operand: { kind: 'PRICE', field: 'close', shift: 0 },
    defaultOp: '<',
    defaultRight: { kind: 'INDICATOR', indicator: 'BOLLINGER', field: 'lower', params: { period: 20, stdDev: 2 }, shift: 0 },
  },
  {
    label: 'RVOL >= 1.3x',
    category: 'Volume',
    operand: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, shift: 0 },
    defaultOp: '>=',
    defaultRight: { kind: 'CONSTANT', value: 1.3 },
  },
  {
    label: 'ROE >= 12% (Fundamental)',
    category: 'Fundamental',
    operand: { kind: 'FUNDAMENTAL', field: 'roePct' },
    defaultOp: '>=',
    defaultRight: { kind: 'CONSTANT', value: 12 },
  },
];

function summarizeOperand(op?: DslOperand): string {
  if (!op) return '—';
  if (op.kind === 'CONSTANT') return String(op.value ?? 0);
  if (op.kind === 'PRICE') return `${(op.field || 'close').toUpperCase()}[t-${op.shift ?? 0}]`;
  if (op.kind === 'FUNDAMENTAL') return `FUND.${op.field || 'per'}`;
  const p = op.params ? Object.values(op.params).join(',') : '';
  const f = op.field && op.field !== 'value' ? `.${op.field}` : '';
  return `${op.indicator || 'SMA'}(${p})${f}`;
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
  const [viewTab, setViewTab] = useState<'BUILDER' | 'FLOWCHART' | 'JSON'>('BUILDER');
  const [jsonText, setJsonText] = useState(() => JSON.stringify(activeStrategy, null, 2));
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    errors: string[];
    warnings: string[];
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const syncDraft = (next: StrategyDslDefinition) => {
    setDraft(next);
    setActiveStrategy(next);
    setJsonText(JSON.stringify(next, null, 2));
  };

  const addConditionToGroup = (
    target: 'entryRules' | 'exitRules',
    preset?: (typeof QUICK_COMPONENTS)[number]
  ) => {
    const newCond: DslCondition = {
      id: `cond-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      left: preset ? { ...preset.operand } : { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, shift: 0 },
      operator: preset ? preset.defaultOp : '<',
      right: preset?.defaultRight ? { ...preset.defaultRight } : { kind: 'CONSTANT', value: 35 },
    };

    const groups = [...draft[target]];
    if (groups.length === 0) {
      groups.push({
        id: `${target}-grp-1`,
        logic: target === 'entryRules' ? 'AND' : 'OR',
        conditions: [newCond],
      });
    } else {
      groups[0] = {
        ...groups[0],
        conditions: [...groups[0].conditions, newCond],
      };
    }
    syncDraft({ ...draft, [target]: groups });
  };

  const updateGroupLogic = (target: 'entryRules' | 'exitRules', grpIdx: number, logic: DslLogicalOperator) => {
    const groups = [...draft[target]];
    groups[grpIdx] = { ...groups[grpIdx], logic };
    syncDraft({ ...draft, [target]: groups });
  };

  const updateCondition = (
    target: 'entryRules' | 'exitRules',
    grpIdx: number,
    condIdx: number,
    patch: Partial<DslCondition>
  ) => {
    const groups = [...draft[target]];
    const conds = [...groups[grpIdx].conditions];
    conds[condIdx] = { ...conds[condIdx], ...patch };
    groups[grpIdx] = { ...groups[grpIdx], conditions: conds };
    syncDraft({ ...draft, [target]: groups });
  };

  const removeCondition = (target: 'entryRules' | 'exitRules', grpIdx: number, condIdx: number) => {
    const groups = [...draft[target]];
    const conds = groups[grpIdx].conditions.filter((_, i) => i !== condIdx);
    groups[grpIdx] = { ...groups[grpIdx], conditions: conds };
    syncDraft({ ...draft, [target]: groups.filter((g) => g.conditions.length > 0) });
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

  const handleApplyJson = () => {
    try {
      const parsed = JSON.parse(jsonText) as StrategyDslDefinition;
      syncDraft(parsed);
      notify('info', 'JSON DSL diterapkan ke builder.');
    } catch {
      notify('error', 'Sintaks JSON tidak valid.');
    }
  };

  const handleRunDirectly = async () => {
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

  const renderConditionEditor = (target: 'entryRules' | 'exitRules', grp: DslRuleGroup, grpIdx: number) => (
    <div key={grp.id} className="p-2.5 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px]">
          <span className="font-mono font-semibold text-[var(--wt-blue)]">
            {target === 'entryRules' ? 'IF ENTRY' : 'IF EXIT'}
          </span>
          <select
            aria-label={`Operator logika grup ${target === 'entryRules' ? 'Entry' : 'Exit'} ${grpIdx + 1}`}
            value={grp.logic}
            onChange={(e) => updateGroupLogic(target, grpIdx, e.target.value as DslLogicalOperator)}
            className="wt-select !h-7 text-[10.5px] font-mono"
          >
            <option value="AND">ALL (AND)</option>
            <option value="OR">ANY (OR)</option>
            <option value="NOT">NEGATE (NOT)</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => addConditionToGroup(target)}
          className="wt-btn-secondary !h-7 !px-2 text-[10.5px]"
        >
          <Plus className="w-3 h-3" />
          <span>Kondisi</span>
        </button>
      </div>

      <div className="space-y-2">
        {grp.conditions.map((cond, cIdx) => (
          <div
            key={cond.id}
            className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-surface)] text-[11px]"
          >
            {/* Left Operand */}
            <div className="sm:col-span-4 flex items-center gap-1">
              <select
                aria-label="Jenis operan kiri"
                value={cond.left.kind}
                onChange={(e) => {
                  const k = e.target.value as DslOperand['kind'];
                  updateCondition(target, grpIdx, cIdx, {
                    left:
                      k === 'PRICE'
                        ? { kind: 'PRICE', field: 'close', shift: 0 }
                        : k === 'FUNDAMENTAL'
                          ? { kind: 'FUNDAMENTAL', field: 'per' }
                          : { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 12 }, shift: 0 },
                  });
                }}
                className="wt-select !h-7 w-24 text-[10px]"
              >
                <option value="INDICATOR">IND</option>
                <option value="PRICE">PRICE</option>
                <option value="FUNDAMENTAL">FUND</option>
              </select>

              {cond.left.kind === 'INDICATOR' ? (
                <>
                  <select
                    aria-label="Indikator operan kiri"
                    value={cond.left.indicator || 'SMA'}
                    onChange={(e) =>
                      updateCondition(target, grpIdx, cIdx, {
                        left: { ...cond.left, indicator: e.target.value, params: { period: cond.left.params?.period ?? 14 } },
                      })
                    }
                    className="wt-select !h-7 flex-1 min-w-0 text-[10px] font-mono"
                  >
                    {['SMA', 'EMA', 'WMA', 'RSI', 'MACD', 'STOCHASTIC', 'SUPERTREND', 'BOLLINGER', 'ADX', 'ATR', 'ROC', 'MFI', 'RVOL', 'VWAP', 'DONCHIAN'].map(
                      (ind) => (
                        <option key={ind} value={ind}>
                          {ind}
                        </option>
                      )
                    )}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={250}
                    aria-label="Periode indikator operan kiri"
                    title="Period"
                    value={cond.left.params?.period ?? 14}
                    onChange={(e) =>
                      updateCondition(target, grpIdx, cIdx, {
                        left: {
                          ...cond.left,
                          params: { ...(cond.left.params ?? {}), period: Number(e.target.value) || 14 },
                        },
                      })
                    }
                    className="wt-input !h-7 w-14 font-mono text-[10.5px]"
                  />
                </>
              ) : cond.left.kind === 'PRICE' ? (
                <select
                  aria-label="Kolom harga operan kiri"
                  value={cond.left.field || 'close'}
                  onChange={(e) =>
                    updateCondition(target, grpIdx, cIdx, { left: { ...cond.left, field: e.target.value } })
                  }
                  className="wt-select !h-7 flex-1 min-w-0 font-mono text-[10.5px]"
                >
                  <option value="close">Close</option>
                  <option value="open">Open</option>
                  <option value="high">High</option>
                  <option value="low">Low</option>
                  <option value="volume">Volume</option>
                </select>
              ) : (
                <select
                  aria-label="Metrik fundamental operan kiri"
                  value={cond.left.field || 'per'}
                  onChange={(e) =>
                    updateCondition(target, grpIdx, cIdx, { left: { ...cond.left, field: e.target.value } })
                  }
                  className="wt-select !h-7 flex-1 min-w-0 font-mono text-[10.5px]"
                >
                  <option value="per">PER</option>
                  <option value="pbv">PBV</option>
                  <option value="roePct">ROE %</option>
                  <option value="dividendYieldPct">Div Yield %</option>
                  <option value="der">DER</option>
                </select>
              )}
            </div>

            {/* Operator */}
            <div className="sm:col-span-3">
              <select
                aria-label="Operator perbandingan kondisi"
                value={cond.operator}
                onChange={(e) => updateCondition(target, grpIdx, cIdx, { operator: e.target.value as DslComparisonOperator })}
                className="wt-select !h-7 w-full font-mono text-[10.5px]"
              >
                {OPERATORS.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Right Operand */}
            <div className="sm:col-span-4 flex items-center gap-1">
              {cond.operator === 'RISING' || cond.operator === 'FALLING' ? (
                <span className="font-mono text-[10px] text-[var(--wt-muted)]">dibanding bar (t-1)</span>
              ) : (
                <>
                  <select
                    aria-label="Jenis operan kanan"
                    value={cond.right?.kind || 'CONSTANT'}
                    onChange={(e) => {
                      const k = e.target.value as DslOperand['kind'];
                      updateCondition(target, grpIdx, cIdx, {
                        right:
                          k === 'CONSTANT'
                            ? { kind: 'CONSTANT', value: 50 }
                            : k === 'PRICE'
                              ? { kind: 'PRICE', field: 'close', shift: 0 }
                              : { kind: 'INDICATOR', indicator: 'SMA', field: 'value', params: { period: 50 }, shift: 0 },
                      });
                    }}
                    className="wt-select !h-7 w-20 text-[10px]"
                  >
                    <option value="CONSTANT">VAL</option>
                    <option value="INDICATOR">IND</option>
                    <option value="PRICE">PRICE</option>
                  </select>

                  {cond.right?.kind === 'INDICATOR' ? (
                    <>
                      <select
                        aria-label="Indikator operan kanan"
                        value={cond.right.indicator || 'SMA'}
                        onChange={(e) =>
                          updateCondition(target, grpIdx, cIdx, {
                            right: { ...cond.right!, indicator: e.target.value, params: { period: cond.right?.params?.period ?? 50 } },
                          })
                        }
                        className="wt-select !h-7 flex-1 min-w-0 font-mono text-[10px]"
                      >
                        {['SMA', 'EMA', 'MACD', 'BOLLINGER', 'DONCHIAN', 'VWAP', 'STOCHASTIC'].map((ind) => (
                          <option key={ind} value={ind}>
                            {ind}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={250}
                        aria-label="Periode indikator operan kanan"
                        value={cond.right.params?.period ?? 50}
                        onChange={(e) =>
                          updateCondition(target, grpIdx, cIdx, {
                            right: { ...cond.right!, params: { ...(cond.right?.params ?? {}), period: Number(e.target.value) || 50 } },
                          })
                        }
                        className="wt-input !h-7 w-14 font-mono text-[10.5px]"
                      />
                    </>
                  ) : cond.right?.kind === 'PRICE' ? (
                    <span className="font-mono text-[10.5px] px-1.5">Close</span>
                  ) : (
                    <input
                      type="number"
                      step="any"
                      aria-label="Nilai konstanta operan kanan"
                      value={cond.right?.value ?? 0}
                      onChange={(e) =>
                        updateCondition(target, grpIdx, cIdx, {
                          right: { kind: 'CONSTANT', value: Number(e.target.value) },
                        })
                      }
                      className="wt-input !h-7 flex-1 min-w-0 font-mono text-[10.5px]"
                    />
                  )}
                </>
              )}
            </div>

            {/* Delete */}
            <div className="sm:col-span-1 flex justify-end">
              <button
                type="button"
                aria-label="Hapus kondisi"
                onClick={() => removeCondition(target, grpIdx, cIdx)}
                className="p-1 rounded text-[var(--wt-muted)] hover:text-[#EF4444]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-3" data-testid="quant-strategy-builder">
      <QuantLabChrome
        title="Visual Strategy Builder & JSON DSL Compiler"
        subtitle="Rancang aturan entry, exit, filter fundamental, dan proteksi risiko berbasis blok logika AND/OR/NOT yang dikompilasi deterministik di Python."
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

      {validationResult && (
        <Panel className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {validationResult.valid ? (
              <CheckCircle2 className="w-4 h-4 text-[#166534]" />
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
          <SectionHeader title="Katalog Blok Strategi" meta={['Klik untuk tambah ke Entry / Exit']} />
          <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-0.5">
            {QUICK_COMPONENTS.map((comp) => (
              <div
                key={comp.label}
                className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-[var(--wt-text)]">{comp.label}</span>
                  <span className="text-[9.5px] font-mono text-[var(--wt-muted)]">{comp.category}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => addConditionToGroup('entryRules', comp)}
                    className="flex-1 h-6 rounded border border-[#16A34A]/40 bg-[#16A34A]/10 text-[#166534] dark:text-[#22C55E] text-[10px] font-medium hover:bg-[#16A34A]/20"
                  >
                    + Entry
                  </button>
                  <button
                    type="button"
                    onClick={() => addConditionToGroup('exitRules', comp)}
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="sm:col-span-2">
              <label htmlFor="sb-strategy-name" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Nama Strategi</label>
              <input
                id="sb-strategy-name"
                type="text"
                value={draft.name}
                onChange={(e) => syncDraft({ ...draft, name: e.target.value })}
                className="wt-input w-full !h-8 text-xs font-medium"
              />
            </div>
            <div>
              <label htmlFor="sb-strategy-category" className="block text-[10px] font-medium text-[var(--wt-muted)] mb-1">Kategori</label>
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
          </div>

          {viewTab === 'BUILDER' && (
            <div className="space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#166534] dark:text-[#22C55E]">
                    Aturan Entry (Sinyal Beli)
                  </span>
                  <button
                    type="button"
                    onClick={() => addConditionToGroup('entryRules')}
                    className="wt-btn-secondary !h-6 !px-2 text-[10px]"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Blok Entry</span>
                  </button>
                </div>
                {draft.entryRules.map((g, idx) => renderConditionEditor('entryRules', g, idx))}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#B91C1C] dark:text-[#F87171]">
                    Aturan Exit (Sinyal Keluar)
                  </span>
                  <button
                    type="button"
                    onClick={() => addConditionToGroup('exitRules')}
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
                  draft.exitRules.map((g, idx) => renderConditionEditor('exitRules', g, idx))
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
                    2. ENTRY CONDITIONS
                  </div>
                  {draft.entryRules.map((g) => (
                    <div key={g.id} className="mt-1 font-mono text-[11px]">
                      ({g.conditions
                        .map((c) => `${summarizeOperand(c.left)} ${c.operator} ${summarizeOperand(c.right)}`)
                        .join(` ${g.logic} `)})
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
                      <div key={g.id} className="mt-1 font-mono text-[11px]">
                        ({g.conditions
                          .map((c) => `${summarizeOperand(c.left)} ${c.operator} ${summarizeOperand(c.right)}`)
                          .join(` ${g.logic} `)})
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
                  Terapkan JSON ke Builder
                </button>
              </div>
              <textarea
                rows={18}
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
            title="Aturan Risiko & Manajemen Posisi"
            actions={<StatusTextBadge label={`v${draft.version ?? 1}`} tone="info" />}
          />

          <div className="space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="sb-stop-loss" className="block text-[10px] text-[var(--wt-muted)] mb-1">Stop Loss (%)</label>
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
                <label htmlFor="sb-take-profit" className="block text-[10px] text-[var(--wt-muted)] mb-1">Take Profit (%)</label>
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
                <label htmlFor="sb-trailing-stop" className="block text-[10px] text-[var(--wt-muted)] mb-1">Trailing Stop (%)</label>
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
                <label htmlFor="sb-max-holding" className="block text-[10px] text-[var(--wt-muted)] mb-1">Max Holding (Hari)</label>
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
                <label htmlFor="sb-partial-exit" className="block text-[10px] text-[var(--wt-muted)] mb-1">Partial Exit (%)</label>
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
                <label htmlFor="sb-cooldown" className="block text-[10px] text-[var(--wt-muted)] mb-1">Cooldown (Bar)</label>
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
              <label htmlFor="sb-description" className="block text-[10px] text-[var(--wt-muted)] mb-1">Deskripsi Hipotesis Strategi</label>
              <textarea
                id="sb-description"
                rows={4}
                value={draft.description}
                onChange={(e) => syncDraft({ ...draft, description: e.target.value })}
                className="wt-input w-full !h-auto p-2 text-[11px]"
              />
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
