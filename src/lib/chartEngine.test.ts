import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDcfValuationBridge,
  buildHistogramBins,
  buildMonthlyReturnMatrix,
  buildPortfolioAttributionWaterfall,
  buildVarLossDistribution,
  deleteAnalyticalView,
  downsampleLTTB,
  downsampleOHLC,
  getChartThemeTokens,
  loadSavedAnalyticalViews,
  saveAnalyticalView,
} from './chartEngine.ts';

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('getChartThemeTokens returns cohesive dark & light palettes', () => {
  const dark = getChartThemeTokens('dark');
  const light = getChartThemeTokens('light');
  assert.equal(dark.bg, '#0B1120');
  assert.equal(dark.positive, '#16A34A');
  assert.equal(dark.negative, '#EF4444');
  assert.equal(light.bg, '#F5F7FA');
  assert.equal(light.primary, '#2563EB');
});

test('downsampleLTTB preserves endpoints and reduces length accurately', () => {
  const pts = Array.from({ length: 1000 }, (_, i) => ({
    x: i,
    y: Math.sin(i / 25) * 100 + (i === 412 ? 500 : 0),
  }));
  const sampled = downsampleLTTB(pts, 120, (p) => p.x, (p) => p.y);
  assert.equal(sampled.length, 120);
  assert.equal(sampled[0].x, 0);
  assert.equal(sampled[sampled.length - 1].x, 999);
  assert.ok(sampled.some((p) => p.x === 412), 'Peak spike at index 412 should be preserved');
});

test('downsampleOHLC preserves OHLC invariants and sums volume', () => {
  const bars = Array.from({ length: 100 }, (_, i) => ({
    date: `2025-01-${String((i % 28) + 1).padStart(2, '0')}`,
    open: 100 + i,
    high: 120 + i,
    low: 90 + i,
    close: 105 + i,
    volume: 1000,
  }));
  const out = downsampleOHLC(bars, 20);
  assert.ok(out.length <= 20);
  assert.equal(out[0].open, bars[0].open);
  assert.equal(out[out.length - 1].close, bars[bars.length - 1].close);
  const totalVol = out.reduce((s, b) => s + (b.volume ?? 0), 0);
  assert.equal(totalVol, 100 * 1000);
});

test('Saved Analytical Views CRUD persists scoped views cleanly', () => {
  const store = createMemoryStorage();
  const afterSave = saveAnalyticalView(
    {
      scope: 'markets',
      name: 'Fokus Perbankan LQ45',
      filters: { selectedSector: 'IDXFIN', indexFilter: 'LQ45' },
    },
    store
  );
  assert.equal(afterSave.length, 1);
  assert.equal(afterSave[0].name, 'Fokus Perbankan LQ45');

  const loadedMarkets = loadSavedAnalyticalViews('markets', store);
  assert.equal(loadedMarkets.length, 1);
  assert.equal(loadedMarkets[0].filters.selectedSector, 'IDXFIN');

  const loadedRisk = loadSavedAnalyticalViews('risk', store);
  assert.equal(loadedRisk.length, 0);

  const afterDel = deleteAnalyticalView(afterSave[0].id, 'markets', store);
  assert.equal(afterDel.length, 0);
});

test('buildPortfolioAttributionWaterfall reconciles basis + deltas into ending total', () => {
  const steps = buildPortfolioAttributionWaterfall(
    [
      { symbol: 'BBCA', marketValue: 110_000_000, unrealizedPnl: 10_000_000 },
      { symbol: 'BMRI', marketValue: 45_000_000, unrealizedPnl: -5_000_000 },
    ],
    20_000_000,
    2_000_000,
    1_000_000
  );
  assert.equal(steps[0].kind, 'start');
  assert.equal(steps[0].value, 170_000_000); // (100M + 50M) + 20M cash
  const total = steps[steps.length - 1];
  assert.equal(total.kind, 'total');
  assert.equal(total.value, 178_000_000);
});

test('buildDcfValuationBridge builds Enterprise Value and Equity Value steps', () => {
  const steps = buildDcfValuationBridge({
    pvStage1: 400,
    pvTerminal: 600,
    cashAndEquivalents: 150,
    totalDebt: 250,
  });
  const ev = steps.find((s) => s.label === 'Enterprise Value');
  const eq = steps.find((s) => s.label === 'Equity Value');
  assert.equal(ev?.value, 1000);
  assert.equal(eq?.value, 900);
});

test('buildMonthlyReturnMatrix & buildVarLossDistribution structure bins accurately', () => {
  const mat = buildMonthlyReturnMatrix([
    { year: 2024, month: 1, returnPct: 2.5 },
    { year: 2024, month: 12, returnPct: -3.2 },
    { year: 2025, month: 3, returnPct: 4.1 },
  ]);
  assert.deepEqual(mat.years, ['2024', '2025']);
  assert.equal(mat.cells.length, 3);
  assert.deepEqual(mat.cells[0], [0, 0, 2.5]);

  const bins = buildHistogramBins([-4, -2, -1, 0, 1, 2, 3, 5], 4);
  assert.equal(bins.length, 4);
  assert.equal(bins.reduce((s, b) => s + b.count, 0), 8);

  const varBins = buildVarLossDistribution([-5, -3.5, -2.1, -0.5, 0.5, 1.2, 2.5, 3.0], 2.0, 3.5, 8);
  assert.ok(varBins.some((b) => b.zone === 'tail99'));
  assert.ok(varBins.some((b) => b.zone === 'normal'));
});
