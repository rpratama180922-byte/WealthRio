import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Play, GitBranch, Download, Trash2, Search, BookOpen, X, FlaskConical } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useQuantLab } from '../../context/QuantLabContext.tsx';
import { QuantLabChrome } from '../../components/quant/QuantLabChrome.tsx';
import { EmptyState, Panel, SectionHeader, StatusTextBadge } from '../../components/ui/TerminalPrimitives.tsx';
import {
  DISCIPLINE_LABELS,
  type StrategyDiscipline,
  type StrategyDslDefinition,
} from '../../lib/strategyTemplates.ts';

function countConditionsRecursive(groups: StrategyDslDefinition['entryRules']): number {
  let count = 0;
  for (const g of groups) {
    count += g.conditions.length;
    if (g.groups && g.groups.length > 0) {
      count += countConditionsRecursive(g.groups);
    }
  }
  return count;
}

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
  const [disciplineFilter, setDisciplineFilter] = useState<string>('ALL');
  const [comboOnly, setComboOnly] = useState(false);
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);
  const [inspectedStrategy, setInspectedStrategy] = useState<StrategyDslDefinition | null>(null);

  const allStrategies = useMemo(() => {
    const combined = [
      ...userStrategies.map((s) => ({ ...s, isTemplate: false })),
      ...templates.map((t) => ({ ...t, isTemplate: true })),
    ];
    const q = query.trim().toLowerCase();
    return combined.filter((s) => {
      if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false;
      if (disciplineFilter !== 'ALL' && s.scientificMeta?.discipline !== disciplineFilter) return false;
      if (comboOnly && !s.scientificMeta?.isCombinationBlueprint) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.scientificMeta?.scientificFoundation || '').toLowerCase().includes(q)
      );
    });
  }, [templates, userStrategies, query, categoryFilter, disciplineFilter, comboOnly]);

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
    if (item.dataDependencies?.requiresRealBrokerFlow || item.dataDependencies?.requiresOrderBookL2) {
      const fb = item.dataDependencies.fallbackProxySlug
        ? templates.find((t) => t.slug === item.dataDependencies?.fallbackProxySlug)
        : null;
      notify(
        'error',
        `Backtest diblokir: "${item.name}" membutuhkan feed ${
          item.dataDependencies.requiresRealBrokerFlow ? 'Broker Summary KSEI riil' : 'Order Book L2 riil'
        } (saat ini DATA NOT AVAILABLE). ${fb ? `Gunakan "${fb.name}" sebagai versi Proxy OHLCV.` : ''}`
      );
      return;
    }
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
        title="Strategy Library & Blueprint Ilmiah Multidisiplin"
        subtitle={`${templates.length} blueprint kuantitatif siap pakai untuk BEI (klasik, fisika-entropi, smart money proxy, ekonometrika, dan strategi kombinasi) ditambah koleksi kustom Anda.`}
      />

      {/* Filter Bar */}
      <Panel className="p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[var(--wt-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari strategi (Newtonian, Wyckoff, Hurst, Kalman, RSI...)"
              aria-label="Cari strategi kuantitatif"
              className="wt-input w-full pl-8 !h-8 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--wt-text)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={comboOnly}
                onChange={(e) => setComboOnly(e.target.checked)}
                className="accent-[var(--wt-blue)]"
              />
              <span>Hanya Blueprint Kombinasi</span>
            </label>
            <button
              type="button"
              onClick={() => navigate('/quant-lab/experiments')}
              className="wt-btn-secondary !h-7 !px-2.5 text-[10.5px]"
            >
              <FlaskConical className="w-3 h-3" />
              <span>Buka Lab Perbandingan</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase text-[var(--wt-muted)] mr-1">Kategori:</span>
          {['ALL', 'TREND', 'MOMENTUM', 'MEAN_REVERSION', 'VOLATILITY', 'VOLUME', 'MULTI_FACTOR'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`h-6 px-2 rounded border text-[10px] font-mono ${
                categoryFilter === cat
                  ? 'border-[var(--wt-blue)] bg-[var(--wt-blue)]/10 text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)] font-semibold'
                  : 'border-[var(--wt-border)] text-[var(--wt-muted)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase text-[var(--wt-muted)] mr-1">Disiplin:</span>
          {(['ALL', ...Object.keys(DISCIPLINE_LABELS)] as Array<'ALL' | StrategyDiscipline>).map((disc) => (
            <button
              key={disc}
              type="button"
              onClick={() => setDisciplineFilter(disc)}
              className={`h-6 px-2 rounded border text-[10px] ${
                disciplineFilter === disc
                  ? 'border-[var(--wt-blue)] bg-[var(--wt-blue)]/10 text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)] font-semibold'
                  : 'border-[var(--wt-border)] text-[var(--wt-muted)]'
              }`}
            >
              {disc === 'ALL' ? 'Semua Disiplin' : DISCIPLINE_LABELS[disc]}
            </button>
          ))}
        </div>
      </Panel>

      {/* Side-by-Side Parameter Comparison Matrix */}
      {comparedStrategies.length >= 2 && (
        <Panel className="p-3.5 space-y-2">
          <SectionHeader
            title={`Matriks Ringkas Strategi (${comparedStrategies.length})`}
            actions={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => navigate('/quant-lab/experiments')}
                  className="wt-btn-primary !h-7 !px-2.5 text-[10.5px]"
                >
                  Uji Backtest Side-by-Side
                </button>
                <button type="button" onClick={() => setCompareSlugs([])} className="wt-btn-secondary !h-7 !px-2 text-[10.5px]">
                  Bersihkan
                </button>
              </div>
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
                  <td className="px-2.5 py-1.5 text-[var(--wt-muted)]">Disiplin / Kategori</td>
                  {comparedStrategies.map((s) => (
                    <td key={s.id || s.slug} className="px-2.5 py-1.5 font-mono text-[11px]">
                      {s.scientificMeta ? DISCIPLINE_LABELS[s.scientificMeta.discipline] : s.category} · {s.universeDefault}
                    </td>
                  ))}
                </tr>
                <tr className="wt-table-row">
                  <td className="px-2.5 py-1.5 text-[var(--wt-muted)]">Blok Entry / Exit</td>
                  {comparedStrategies.map((s) => (
                    <td key={s.id || s.slug} className="px-2.5 py-1.5 font-mono text-[11px]">
                      {countConditionsRecursive(s.entryRules)} Entry · {countConditionsRecursive(s.exitRules)} Exit
                    </td>
                  ))}
                </tr>
                <tr className="wt-table-row">
                  <td className="px-2.5 py-1.5 text-[var(--wt-muted)]">Proteksi Risiko</td>
                  {comparedStrategies.map((s) => (
                    <td key={s.id || s.slug} className="px-2.5 py-1.5 font-mono text-[11px]">
                      SL {s.riskRules.stopLossPct ?? '—'}% · TP {s.riskRules.takeProfitPct ?? '—'}% · TS{' '}
                      {s.riskRules.trailingStopPct ?? '—'}%
                    </td>
                  ))}
                </tr>
                <tr className="wt-table-row">
                  <td className="px-2.5 py-1.5 text-[var(--wt-muted)]">Kompatibilitas Rezim</td>
                  {comparedStrategies.map((s) => (
                    <td key={s.id || s.slug} className="px-2.5 py-1.5 text-[11px] text-[var(--wt-muted)]">
                      {s.scientificMeta?.regimeCompatibility || 'Umum'}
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
          <EmptyState title="Strategi Tidak Ditemukan" description="Ubah kata kunci pencarian, disiplin, atau kategori lain." />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {allStrategies.map((item) => {
            const key = item.id || item.slug;
            const selectedForCompare = compareSlugs.includes(key);
            const entryCount = countConditionsRecursive(item.entryRules);
            const exitCount = countConditionsRecursive(item.exitRules);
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
                      {item.scientificMeta && (
                        <div className="text-[10.5px] font-medium text-[var(--wt-blue)] mt-0.5">
                          {DISCIPLINE_LABELS[item.scientificMeta.discipline]}
                          {item.scientificMeta.isProxyBased ? ' · Proxy OHLCV' : ''}
                        </div>
                      )}
                    </div>
                    <StatusTextBadge
                      label={item.isTemplate ? 'BLUEPRINT' : 'CUSTOM'}
                      tone={item.isTemplate ? 'info' : 'positive'}
                    />
                  </div>

                  <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">{item.description}</p>

                  {item.scientificMeta && (
                    <div className="p-2 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] text-[10.5px] space-y-1">
                      <div className="font-semibold text-[var(--wt-text)] line-clamp-1">
                        Dasar: {item.scientificMeta.scientificFoundation}
                      </div>
                      <div className="text-[var(--wt-muted)] line-clamp-2">
                        Rezim: {item.scientificMeta.regimeCompatibility}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[var(--wt-text)] pt-1 border-t border-[var(--wt-border)]">
                    <span>Entry: {entryCount}</span>
                    <span>Exit: {exitCount}</span>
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
                  {item.scientificMeta && (
                    <button
                      type="button"
                      onClick={() => setInspectedStrategy(item)}
                      className="wt-btn-secondary !h-7 !px-2 text-[10.5px]"
                      title="Lihat Spesifikasi Ilmiah 13 Poin"
                    >
                      <BookOpen className="w-3 h-3" />
                      <span>Ilmiah</span>
                    </button>
                  )}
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
                        ? 'border-[var(--wt-blue)] bg-[var(--wt-blue)]/10 text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)]'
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

      {/* 13-Point Scientific Strategy Specification Modal */}
      {inspectedStrategy && inspectedStrategy.scientificMeta && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Spesifikasi Ilmiah ${inspectedStrategy.name}`}
        >
          <div className="bg-[var(--wt-surface)] border border-[var(--wt-border)] rounded-lg shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[var(--wt-border)]">
              <div>
                <h2 className="font-heading text-sm sm:text-base font-bold text-[var(--wt-text)]">
                  {inspectedStrategy.name}
                </h2>
                <div className="font-mono text-[11px] text-[var(--wt-muted)] mt-0.5">
                  {DISCIPLINE_LABELS[inspectedStrategy.scientificMeta.discipline]} · {inspectedStrategy.category} ·{' '}
                  {inspectedStrategy.universeDefault} · TF {inspectedStrategy.timeframe}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedStrategy(null)}
                aria-label="Tutup spesifikasi ilmiah"
                className="p-1.5 rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              {inspectedStrategy.scientificMeta.isProxyBased && (
                <div className="p-2.5 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#92400E] dark:text-[#FBBF24] text-[11.5px]">
                  <strong>Transparansi Proxy Data:</strong> Strategi ini menggunakan indikator proxy berbasis OHLCV harian (bukan order book tick level-2 atau broker summary aktual).
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[var(--wt-muted)]">1. Landasan Ilmiah</div>
                  <div className="font-medium text-[var(--wt-text)]">{inspectedStrategy.scientificMeta.scientificFoundation}</div>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[var(--wt-muted)]">2. Hipotesis Pasar</div>
                  <div className="text-[var(--wt-text)] leading-relaxed">{inspectedStrategy.scientificMeta.marketHypothesis}</div>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[var(--wt-muted)]">3. Variabel & Indikator</div>
                  <div className="font-mono text-[11px] text-[var(--wt-blue)]">
                    {inspectedStrategy.scientificMeta.variablesUsed.join(' · ')}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[var(--wt-muted)]">4. Kompatibilitas Rezim Pasar</div>
                  <div className="text-[var(--wt-text)]">{inspectedStrategy.scientificMeta.regimeCompatibility}</div>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#166534] dark:text-[#22C55E]">5. Ringkasan Logika Entry</div>
                  <div className="text-[var(--wt-text)]">{inspectedStrategy.scientificMeta.entryLogicSummary}</div>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#B91C1C] dark:text-[#F87171]">6. Ringkasan Logika Exit</div>
                  <div className="text-[var(--wt-text)]">{inspectedStrategy.scientificMeta.exitLogicSummary}</div>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[var(--wt-muted)]">7. Panduan Position Sizing</div>
                  <div className="text-[var(--wt-text)]">{inspectedStrategy.scientificMeta.positionSizingGuidance}</div>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[var(--wt-muted)]">8. Manajemen Risiko</div>
                  <div className="text-[var(--wt-text)]">{inspectedStrategy.scientificMeta.riskManagementGuidance}</div>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[var(--wt-muted)]">9. Perilaku yang Diharapkan</div>
                  <div className="text-[var(--wt-text)]">{inspectedStrategy.scientificMeta.expectedBehavior}</div>
                </div>
                <div className="p-2.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[var(--wt-muted)]">10. Keterbatasan & Caveats</div>
                  <div className="text-[var(--wt-text)]">{inspectedStrategy.scientificMeta.knownLimitations}</div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--wt-border)]">
              <button
                type="button"
                onClick={() => {
                  const s = inspectedStrategy;
                  setInspectedStrategy(null);
                  handleOpenBuilder(s);
                }}
                className="wt-btn-secondary !h-8 !px-3 text-xs"
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>Edit di Builder</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const s = inspectedStrategy;
                  setInspectedStrategy(null);
                  handleRunBacktest(s);
                }}
                className="wt-btn-primary !h-8 !px-3 text-xs"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Jalankan Backtest</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
