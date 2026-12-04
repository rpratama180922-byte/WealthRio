import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Play, GitBranch, Download, Trash2, Search } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useQuantLab } from '../../context/QuantLabContext.tsx';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import { EmptyState, Panel, SectionHeader, StatusTextBadge } from '../../components/ui/TerminalPrimitives.tsx';
import type { StrategyDslDefinition } from '../../lib/strategyTemplates.ts';

export function StrategyLibraryPage() {
  const navigate = useNavigate();
  const { notify } = useTerminal();
  const {
    templates,
    userStrategies,
    setActiveStrategy,
    apiV1Fetch,
    refreshStrategies,
    runBacktestV2,
  } = useQuantLab();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);

  const allStrategies = useMemo(() => {
    const combined = [
      ...userStrategies.map((s) => ({ ...s, isTemplate: false })),
      ...templates.map((t) => ({ ...t, isTemplate: true })),
    ];
    const q = query.trim().toLowerCase();
    return combined.filter((s) => {
      if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [templates, userStrategies, query, categoryFilter]);

  const comparedStrategies = useMemo(
    () => allStrategies.filter((s) => compareSlugs.includes(s.id || s.slug)),
    [allStrategies, compareSlugs]
  );

  const handleClone = async (item: StrategyDslDefinition) => {
    try {
      const idOrSlug = item.id || item.slug;
      await apiV1Fetch(`/strategies/${encodeURIComponent(idOrSlug)}/clone`, { method: 'POST' });
      await refreshStrategies();
      notify('success', `Strategi "${item.name}" berhasil dikloning ke koleksi pribadi.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengkloning strategi.');
    }
  };

  const handleDelete = async (item: StrategyDslDefinition) => {
    if (!item.id || item.isTemplate) return;
    try {
      await apiV1Fetch(`/strategies/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      await refreshStrategies();
      notify('info', `Strategi "${item.name}" dihapus.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menghapus strategi.');
    }
  };

  const handleExportJson = (item: StrategyDslDefinition) => {
    const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.slug || 'strategy'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenBuilder = (item: StrategyDslDefinition) => {
    setActiveStrategy(item);
    navigate('/quant-lab/strategy-builder');
  };

  const handleRunBacktest = async (item: StrategyDslDefinition) => {
    setActiveStrategy(item);
    const res = await runBacktestV2({
      name: item.name,
      mode: 'MULTI_ASSET',
      strategyType: item.category,
      strategyDsl: item,
      universe: item.universeDefault === 'CUSTOM' ? 'LQ45' : item.universeDefault,
      timeframe: item.timeframe || '1D',
      executionTiming: 'NEXT_BAR_OPEN',
      riskControls: item.riskRules as unknown as Record<string, unknown>,
    });
    if (res) navigate('/quant-lab/backtesting');
  };

  return (
    <div className="space-y-3" data-testid="quant-strategy-library">
      <QuantLabChrome
        title="Strategy Library & Template Institusional"
        subtitle="10 blueprint strategi kuantitatif siap pakai untuk BEI ditambah koleksi strategi kustom Anda. Kloning, bandingkan parameter risiko, atau kirim langsung ke mesin backtesting."
      />

      {/* Filter Bar */}
      <Panel className="p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-[var(--wt-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari strategi (MA Crossover, RSI, Supertrend...)"
            aria-label="Cari strategi kuantitatif"
            className="wt-input w-full pl-8 !h-8 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', 'TREND', 'MOMENTUM', 'MEAN_REVERSION', 'VOLATILITY', 'VOLUME', 'MULTI_FACTOR'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`h-7 px-2.5 rounded border text-[10.5px] font-mono ${
                categoryFilter === cat
                  ? 'border-[var(--wt-blue)] bg-[var(--wt-blue)]/10 text-[var(--wt-blue)]'
                  : 'border-[var(--wt-border)] text-[var(--wt-muted)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </Panel>

      {/* Side-by-Side Comparison Matrix */}
      {comparedStrategies.length >= 2 && (
        <Panel className="p-3.5 space-y-2">
          <SectionHeader
            title={`Perbandingan Strategi (${comparedStrategies.length})`}
            actions={
              <button type="button" onClick={() => setCompareSlugs([])} className="wt-btn-secondary !h-7 !px-2 text-[10.5px]">
                Bersihkan Pilihan
              </button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="wt-table-head">
                  <th className="px-2.5 py-1.5 text-left">Dimensi</th>
                  {comparedStrategies.map((s) => (
                    <th key={s.id || s.slug} className="px-2.5 py-1.5 text-left font-semibold">
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="wt-table-row">
                  <td className="px-2.5 py-1.5 text-[var(--wt-muted)]">Kategori / Universe</td>
                  {comparedStrategies.map((s) => (
                    <td key={s.id || s.slug} className="px-2.5 py-1.5 font-mono">
                      {s.category} · {s.universeDefault}
                    </td>
                  ))}
                </tr>
                <tr className="wt-table-row">
                  <td className="px-2.5 py-1.5 text-[var(--wt-muted)]">Blok Entry / Exit</td>
                  {comparedStrategies.map((s) => (
                    <td key={s.id || s.slug} className="px-2.5 py-1.5 font-mono">
                      {s.entryRules.reduce((a, g) => a + g.conditions.length, 0)} Entry ·{' '}
                      {s.exitRules.reduce((a, g) => a + g.conditions.length, 0)} Exit
                    </td>
                  ))}
                </tr>
                <tr className="wt-table-row">
                  <td className="px-2.5 py-1.5 text-[var(--wt-muted)]">Proteksi Risiko</td>
                  {comparedStrategies.map((s) => (
                    <td key={s.id || s.slug} className="px-2.5 py-1.5 font-mono">
                      SL {s.riskRules.stopLossPct ?? '—'}% · TP {s.riskRules.takeProfitPct ?? '—'}% · TS{' '}
                      {s.riskRules.trailingStopPct ?? '—'}%
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Strategy Grid */}
      {allStrategies.length === 0 ? (
        <Panel className="p-6">
          <EmptyState title="Strategi Tidak Ditemukan" description="Ubah kata kunci pencarian atau pilih kategori lain." />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {allStrategies.map((item) => {
            const key = item.id || item.slug;
            const selectedForCompare = compareSlugs.includes(key);
            return (
              <Panel key={key} variant="bento" className="p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-heading text-xs sm:text-[13px] font-semibold text-[var(--wt-text)] leading-snug">
                        {item.name}
                      </h3>
                      <div className="font-mono text-[10px] text-[var(--wt-muted)] mt-0.5">
                        {item.category} · {item.universeDefault} · TF {item.timeframe || '1D'} · v{item.version ?? 1}
                      </div>
                    </div>
                    <StatusTextBadge
                      label={item.isTemplate ? 'TEMPLATE' : 'CUSTOM'}
                      tone={item.isTemplate ? 'info' : 'positive'}
                    />
                  </div>

                  <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">{item.description}</p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[var(--wt-text)] pt-1 border-t border-[var(--wt-border)]">
                    <span>Entry: {item.entryRules.reduce((a, g) => a + g.conditions.length, 0)}</span>
                    <span>Exit: {item.exitRules.reduce((a, g) => a + g.conditions.length, 0)}</span>
                    <span>SL: {item.riskRules.stopLossPct ?? 'Off'}%</span>
                    <span>TP: {item.riskRules.takeProfitPct ?? 'Off'}%</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--wt-border)]">
                  <button
                    type="button"
                    onClick={() => handleRunBacktest(item)}
                    className="wt-btn-primary !h-7 !px-2.5 text-[10.5px]"
                  >
                    <Play className="w-3 h-3" />
                    <span>Backtest</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenBuilder(item)}
                    className="wt-btn-secondary !h-7 !px-2 text-[10.5px]"
                  >
                    <GitBranch className="w-3 h-3" />
                    <span>Builder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleClone(item)}
                    className="wt-btn-secondary !h-7 !px-2 text-[10.5px]"
                    title="Kloning strategi"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportJson(item)}
                    className="wt-btn-secondary !h-7 !px-2 text-[10.5px]"
                    title="Ekspor JSON DSL"
                  >
                    <Download className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCompareSlugs((prev) =>
                        prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key].slice(-4)
                      )
                    }
                    className={`h-7 px-2 rounded border text-[10.5px] font-mono ml-auto ${
                      selectedForCompare
                        ? 'border-[var(--wt-blue)] bg-[var(--wt-blue)]/10 text-[var(--wt-blue)]'
                        : 'border-[var(--wt-border)] text-[var(--wt-muted)]'
                    }`}
                  >
                    {selectedForCompare ? 'Dipilih' : 'Bandingkan'}
                  </button>
                  {!item.isTemplate && item.id && (
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      aria-label={`Hapus strategi ${item.name}`}
                      className="p-1.5 rounded text-[var(--wt-muted)] hover:text-[#DC2626] dark:hover:text-[#F87171]"
                      title="Hapus strategi"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
