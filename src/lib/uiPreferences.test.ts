import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DASHBOARD_WIDGETS,
  DEFAULT_UI_PREFERENCES,
  applyDashboardPreset,
  fuzzyMatchScore,
  isWithinQuietHours,
  normalizeDashboardWidgets,
  normalizeUiPreferences,
} from './uiPreferences.ts';

test('DEFAULT_UI_PREFERENCES initializes all 13 dashboard widgets cleanly', () => {
  assert.equal(DEFAULT_DASHBOARD_WIDGETS.length, 13);
  assert.equal(DEFAULT_UI_PREFERENCES.dashboard.widgets.length, 13);
  assert.equal(DEFAULT_UI_PREFERENCES.interface.density, 'compact');
  assert.equal(DEFAULT_UI_PREFERENCES.dashboard.activePreset, 'PORTFOLIO_MONITOR');
});

test('normalizeUiPreferences recovers safely from malformed payloads and preserves valid overrides', () => {
  const fallback = normalizeUiPreferences(null);
  assert.deepEqual(fallback.interface, DEFAULT_UI_PREFERENCES.interface);
  assert.equal(fallback.dashboard.widgets.length, 13);

  const merged = normalizeUiPreferences({
    interface: { density: 'comfortable', fontScale: 'large', surfaceStyle: 'glass', sidebarCollapsed: true },
    dashboard: {
      activePreset: 'INVALID_PRESET',
      showMarketOverview: false,
      widgets: [{ id: 'riskSummary', visible: false, colSpan: 4, order: 0 }],
    },
    charts: { showVolume: false, syncCrosshair: false },
    notifications: {
      sound: true,
      quietHoursEnabled: true,
      quietHoursStart: '23:00',
      quietHoursEnd: 'bad-format',
    },
  });

  assert.equal(merged.interface.density, 'comfortable');
  assert.equal(merged.interface.fontScale, 'large');
  assert.equal(merged.interface.surfaceStyle, 'glass');
  assert.equal(merged.interface.sidebarCollapsed, true);
  assert.equal(merged.dashboard.activePreset, 'PORTFOLIO_MONITOR');
  assert.equal(merged.dashboard.showMarketOverview, false);
  const riskWidget = merged.dashboard.widgets.find((w) => w.id === 'riskSummary');
  assert.equal(riskWidget?.visible, false);
  assert.equal(riskWidget?.colSpan, 4);
  assert.equal(merged.charts.showVolume, false);
  assert.equal(merged.charts.syncCrosshair, false);
  assert.equal(merged.notifications.sound, true);
  assert.equal(merged.notifications.quietHoursEnabled, true);
  assert.equal(merged.notifications.quietHoursStart, '23:00');
  assert.equal(merged.notifications.quietHoursEnd, '07:00');
});

test('normalizeDashboardWidgets deduplicates, keeps all 13 widgets, and normalizes sequential order', () => {
  const normalized = normalizeDashboardWidgets([
    { id: 'watchlistWidget', visible: false, colSpan: 8, order: 1 },
    { id: 'unknownWidget', visible: true, colSpan: 12, order: 0 },
  ]);
  assert.equal(normalized.length, 13);
  assert.equal(normalized.find((w) => w.id === 'watchlistWidget')?.colSpan, 8);
  assert.equal(normalized.find((w) => w.id === 'watchlistWidget')?.visible, false);
  assert.deepEqual(
    normalized.map((w) => w.order),
    Array.from({ length: 13 }, (_, i) => i)
  );
});

test('applyDashboardPreset applies template visibility and colSpan accurately', () => {
  const updated = applyDashboardPreset(DEFAULT_UI_PREFERENCES, 'MARKET_MONITOR');
  assert.equal(updated.dashboard.activePreset, 'MARKET_MONITOR');
  assert.equal(updated.dashboard.widgets.find((w) => w.id === 'marketBreadth')?.visible, true);
  assert.equal(updated.dashboard.widgets.find((w) => w.id === 'recentTransactions')?.visible, false);
  assert.equal(updated.dashboard.widgets.find((w) => w.id === 'marketBreadth')?.colSpan, 6);
});

test('isWithinQuietHours handles same-day and overnight windows accurately', () => {
  const makeTime = (h: number, m: number) => new Date(2026, 10, 25, h, m, 0);

  // Overnight window 22:00 -> 07:00
  assert.equal(isWithinQuietHours('22:00', '07:00', makeTime(23, 30)), true);
  assert.equal(isWithinQuietHours('22:00', '07:00', makeTime(2, 15)), true);
  assert.equal(isWithinQuietHours('22:00', '07:00', makeTime(6, 59)), true);
  assert.equal(isWithinQuietHours('22:00', '07:00', makeTime(7, 0)), false);
  assert.equal(isWithinQuietHours('22:00', '07:00', makeTime(14, 0)), false);

  // Daytime window 12:00 -> 13:30
  assert.equal(isWithinQuietHours('12:00', '13:30', makeTime(12, 45)), true);
  assert.equal(isWithinQuietHours('12:00', '13:30', makeTime(13, 30)), false);

  // Edge / malformed cases
  assert.equal(isWithinQuietHours('22:00', '22:00', makeTime(22, 0)), false);
  assert.equal(isWithinQuietHours('99:00', '07:00', makeTime(23, 0)), false);
});

test('fuzzyMatchScore ranks exact, prefix, substring, and subsequence matches cleanly', () => {
  const exact = fuzzyMatchScore('BBCA', 'BBCA');
  const prefix = fuzzyMatchScore('BB', 'BBCA');
  const substr = fuzzyMatchScore('BCA', 'BBCA');
  const subseq = fuzzyMatchScore('bca', 'Bank Central Asia');
  const miss = fuzzyMatchScore('TLKM', 'BBCA');

  assert.ok(exact > prefix);
  assert.ok(prefix > substr);
  assert.ok(substr > subseq);
  assert.ok(subseq > 0);
  assert.equal(miss, 0);
});
