import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { TerminalProvider } from './context/TerminalContext.tsx';
import { SecurityProvider } from './context/SecurityContext.tsx';
import { QuantLabProvider } from './context/QuantLabContext.tsx';
import { DesktopProvider } from './hooks/useDesktopUpdater.tsx';
import { TerminalShell } from './components/layout/TerminalShell.tsx';
import { PinGate } from './components/security/PinGate.tsx';
import { TableSkeleton } from './components/ui/TerminalPrimitives.tsx';

const DashboardPage = lazy(() => import('./pages/DashboardPage.tsx').then((m) => ({ default: m.DashboardPage })));
const PortfolioListPage = lazy(() => import('./pages/PortfolioPages.tsx').then((m) => ({ default: m.PortfolioListPage })));
const PortfolioDetailPage = lazy(() => import('./pages/PortfolioPages.tsx').then((m) => ({ default: m.PortfolioDetailPage })));
const HoldingsPage = lazy(() => import('./pages/PortfolioPages.tsx').then((m) => ({ default: m.HoldingsPage })));
const TransactionsPage = lazy(() => import('./pages/PortfolioPages.tsx').then((m) => ({ default: m.TransactionsPage })));
const PortfolioSimulatorPage = lazy(() =>
  import('./pages/PortfolioSimulatorPage.tsx').then((m) => ({ default: m.PortfolioSimulatorPage }))
);
const MarketsPage = lazy(() => import('./pages/MarketPages.tsx').then((m) => ({ default: m.MarketsPage })));
const StocksListPage = lazy(() => import('./pages/MarketPages.tsx').then((m) => ({ default: m.StocksListPage })));
const StockDetailPage = lazy(() => import('./pages/MarketPages.tsx').then((m) => ({ default: m.StockDetailPage })));
const ScreenerPage = lazy(() => import('./pages/ScreenerPage.tsx').then((m) => ({ default: m.ScreenerPage })));
const ResearchPage = lazy(() => import('./pages/ResearchAndValuationPages.tsx').then((m) => ({ default: m.ResearchPage })));
const ResearchWorkbenchPage = lazy(() => import('./pages/ResearchWorkbenchPage.tsx').then((m) => ({ default: m.ResearchWorkbenchPage })));
const ValuationPage = lazy(() => import('./pages/ResearchAndValuationPages.tsx').then((m) => ({ default: m.ValuationPage })));
const TechnicalPage = lazy(() => import('./pages/TechnicalPage.tsx').then((m) => ({ default: m.TechnicalPage })));
const DividendsPage = lazy(() => import('./pages/DividendsAndSectorsPages.tsx').then((m) => ({ default: m.DividendsPage })));
const SectorsPage = lazy(() => import('./pages/DividendsAndSectorsPages.tsx').then((m) => ({ default: m.SectorsPage })));
const RiskPage = lazy(() => import('./pages/RiskPage.tsx').then((m) => ({ default: m.RiskPage })));
const BacktestBuilderPage = lazy(() => import('./pages/BacktestPages.tsx').then((m) => ({ default: m.BacktestBuilderPage })));
const BacktestDetailPage = lazy(() => import('./pages/BacktestPages.tsx').then((m) => ({ default: m.BacktestDetailPage })));
const QuantLabPage = lazy(() => import('./pages/QuantLabPage.tsx').then((m) => ({ default: m.QuantLabPage })));
const SmartMoneyLabPage = lazy(() => import('./pages/SmartMoneyLabPage.tsx').then((m) => ({ default: m.SmartMoneyLabPage })));
const FixedIncomeDerivativesPage = lazy(() =>
  import('./pages/FixedIncomeDerivativesPage.tsx').then((m) => ({ default: m.FixedIncomeDerivativesPage }))
);
const AcademicResearchLabPage = lazy(() =>
  import('./pages/AcademicResearchLabPage.tsx').then((m) => ({ default: m.AcademicResearchLabPage }))
);
const LearningHubPage = lazy(() =>
  import('./pages/LearningHubPage.tsx').then((m) => ({ default: m.LearningHubPage }))
);
const DecisionIntelligencePage = lazy(() =>
  import('./pages/DecisionIntelligencePage.tsx').then((m) => ({ default: m.DecisionIntelligencePage }))
);
const WatchlistsPage = lazy(() => import('./pages/WorkspaceToolsPages.tsx').then((m) => ({ default: m.WatchlistsPage })));
const JournalPage = lazy(() => import('./pages/WorkspaceToolsPages.tsx').then((m) => ({ default: m.JournalPage })));
const ReportsPage = lazy(() => import('./pages/WorkspaceToolsPages.tsx').then((m) => ({ default: m.ReportsPage })));
const DataCenterPage = lazy(() => import('./pages/WorkspaceToolsPages.tsx').then((m) => ({ default: m.DataCenterPage })));
const DataIntelligenceCenterPage = lazy(() =>
  import('./pages/DataIntelligenceCenterPage.tsx').then((m) => ({ default: m.DataIntelligenceCenterPage }))
);
const SettingsPage = lazy(() => import('./pages/WorkspaceToolsPages.tsx').then((m) => ({ default: m.SettingsPage })));
const QuantBacktestingDashboardPage = lazy(() =>
  import('./pages/quant/BacktestingDashboardPage.tsx').then((m) => ({ default: m.BacktestingDashboardPage }))
);
const QuantStrategyBuilderPage = lazy(() =>
  import('./pages/quant/StrategyBuilderPage.tsx').then((m) => ({ default: m.StrategyBuilderPage }))
);
const QuantStrategyLibraryPage = lazy(() =>
  import('./pages/quant/StrategyLibraryPage.tsx').then((m) => ({ default: m.StrategyLibraryPage }))
);
const QuantMarketDataPage = lazy(() =>
  import('./pages/quant/MarketDataAndIndicatorsPages.tsx').then((m) => ({ default: m.MarketDataPage }))
);
const QuantIndicatorsExplorerPage = lazy(() =>
  import('./pages/quant/MarketDataAndIndicatorsPages.tsx').then((m) => ({ default: m.IndicatorsExplorerPage }))
);
const QuantOptimizationPage = lazy(() =>
  import('./pages/quant/OptimizationAndWalkForwardPages.tsx').then((m) => ({ default: m.OptimizationPage }))
);
const QuantWalkForwardPage = lazy(() =>
  import('./pages/quant/OptimizationAndWalkForwardPages.tsx').then((m) => ({ default: m.WalkForwardPage }))
);
const QuantMonteCarloPage = lazy(() =>
  import('./pages/quant/MonteCarloAndPortfolioPages.tsx').then((m) => ({ default: m.MonteCarloPage }))
);
const QuantPortfolioBacktestPage = lazy(() =>
  import('./pages/quant/MonteCarloAndPortfolioPages.tsx').then((m) => ({ default: m.PortfolioBacktestPage }))
);
const QuantTradeJournalPage = lazy(() =>
  import('./pages/quant/TradeJournalPerformanceRiskPages.tsx').then((m) => ({ default: m.TradeJournalPage }))
);
const QuantPerformanceAnalyticsPage = lazy(() =>
  import('./pages/quant/TradeJournalPerformanceRiskPages.tsx').then((m) => ({ default: m.PerformanceAnalyticsPage }))
);
const QuantRiskAnalysisPage = lazy(() =>
  import('./pages/quant/TradeJournalPerformanceRiskPages.tsx').then((m) => ({ default: m.RiskAnalysisPage }))
);
const QuantExperimentsComparisonPage = lazy(() =>
  import('./pages/quant/ExperimentsAndRegimePages.tsx').then((m) => ({ default: m.ExperimentsComparisonPage }))
);
const QuantMarketRegimePage = lazy(() =>
  import('./pages/quant/ExperimentsAndRegimePages.tsx').then((m) => ({ default: m.MarketRegimeDashboardPage }))
);
const QuantPhysicsSurgePage = lazy(() =>
  import('./pages/quant/PhysicsSurgeEnginePage.tsx').then((m) => ({ default: m.PhysicsSurgeEnginePage }))
);
const QuantFactorAndSignalsPage = lazy(() =>
  import('./pages/quant/FactorAndSignalsPage.tsx').then((m) => ({ default: m.FactorAndSignalsPage }))
);
function lazyWithRetry<T extends React.ComponentType<unknown>>(
  importer: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      const mod = await importer();
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('wt_chunk_retry');
      }
      return mod;
    } catch (err) {
      if (typeof window !== 'undefined') {
        const retried = sessionStorage.getItem('wt_chunk_retry');
        if (!retried) {
          sessionStorage.setItem('wt_chunk_retry', '1');
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      }
      throw err;
    }
  });
}

const SystemAuditEnginePage = lazyWithRetry(() =>
  import('./pages/SystemAuditEnginePage.tsx').then((m) => ({ default: m.SystemAuditEnginePage }))
);
const ArchitectureAndWorkflowsPage = lazyWithRetry(() =>
  import('./pages/ArchitectureAndWorkflowsPage.tsx').then((m) => ({ default: m.ArchitectureAndWorkflowsPage }))
);
const SystemAtlasPage = lazyWithRetry(() =>
  import('./pages/SystemAtlasPage.tsx').then((m) => ({ default: m.SystemAtlasPage }))
);
const DigitalTwinPage = lazyWithRetry(() =>
  import('./pages/phase3/DigitalTwinPage.tsx').then((m) => ({ default: m.DigitalTwinPage }))
);
const KnowledgeGraphPage = lazyWithRetry(() =>
  import('./pages/phase3/KnowledgeGraphPage.tsx').then((m) => ({ default: m.KnowledgeGraphPage }))
);
const ResearchAssistantPage = lazyWithRetry(() =>
  import('./pages/phase3/ResearchAssistantPage.tsx').then((m) => ({ default: m.ResearchAssistantPage }))
);
const RiskSurveillancePage = lazyWithRetry(() =>
  import('./pages/phase3/RiskSurveillancePage.tsx').then((m) => ({ default: m.RiskSurveillancePage }))
);
const ModelRegistryPage = lazyWithRetry(() =>
  import('./pages/phase3/ModelRegistryPage.tsx').then((m) => ({ default: m.ModelRegistryPage }))
);
const LearningAndOrchestrationPage = lazyWithRetry(() =>
  import('./pages/phase3/LearningAndOrchestrationPage.tsx').then((m) => ({ default: m.LearningAndOrchestrationPage }))
);

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class TerminalErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: Error): ErrorBoundaryState {
    return { hasError: true, message: err?.message || 'Terjadi kendala saat memuat tampilan.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 sm:p-6 bg-white dark:bg-[#141824] border border-[#E2E7F0] dark:border-[#232A3B] rounded-xl space-y-3 text-xs">
          <h2 className="font-heading text-sm font-semibold text-[#B91C1C] dark:text-[#F05A66]">
            Gagal Memuat Modul Terminal
          </h2>
          <p className="text-[#475569] dark:text-[#8C95AA]">{this.state.message}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="wt-btn-primary"
            >
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={() => window.location.assign('/dashboard')}
              className="wt-btn-secondary"
            >
              Kembali ke Dasbor
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function RouteFallback() {
  return (
    <div className="bg-white dark:bg-[#141824] border border-[#E2E7F0] dark:border-[#232A3B] rounded-xl">
      <TableSkeleton rows={6} cols={4} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <TerminalProvider>
        <DesktopProvider>
          <SecurityProvider>
            <PinGate>
              <QuantLabProvider>
                <TerminalShell>
                  <TerminalErrorBoundary>
                    <Suspense fallback={<RouteFallback />}>
                      <Routes>
                        <Route path="/" element={<Navigate to="/dashboard" replace />} />
                        <Route path="/dashboard" element={<DashboardPage />} />
                        <Route path="/portfolio" element={<PortfolioListPage />} />
                        <Route path="/portfolio/:id" element={<PortfolioDetailPage />} />
                        <Route path="/portfolio-simulation" element={<PortfolioSimulatorPage />} />
                        <Route path="/holdings" element={<HoldingsPage />} />
                        <Route path="/transactions" element={<TransactionsPage />} />
                        <Route path="/markets" element={<MarketsPage />} />
                        <Route path="/stocks" element={<StocksListPage />} />
                        <Route path="/stocks/:symbol" element={<StockDetailPage />} />
                        <Route path="/screener" element={<ScreenerPage />} />
                        <Route path="/research" element={<ResearchPage />} />
                        <Route path="/research-workbench" element={<ResearchWorkbenchPage />} />
                        <Route path="/research-workbench/:submodule" element={<ResearchWorkbenchPage />} />
                        <Route path="/valuation" element={<ValuationPage />} />
                        <Route path="/technical" element={<TechnicalPage />} />
                        <Route path="/dividends" element={<DividendsPage />} />
                        <Route path="/sectors" element={<SectorsPage />} />
                        <Route path="/risk" element={<RiskPage />} />
                        <Route path="/backtest" element={<BacktestBuilderPage />} />
                        <Route path="/backtest/:id" element={<BacktestDetailPage />} />
                        <Route path="/quant-lab" element={<QuantLabPage />} />
                        <Route path="/smart-money-lab" element={<SmartMoneyLabPage />} />
                        <Route path="/smart-money-lab/:symbol" element={<SmartMoneyLabPage />} />
                        <Route path="/quant-lab/backtesting" element={<QuantBacktestingDashboardPage />} />
                        <Route path="/quant-lab/strategy-builder" element={<QuantStrategyBuilderPage />} />
                        <Route path="/quant-lab/strategy-library" element={<QuantStrategyLibraryPage />} />
                        <Route path="/quant-lab/market-data" element={<QuantMarketDataPage />} />
                        <Route path="/quant-lab/indicators" element={<QuantIndicatorsExplorerPage />} />
                        <Route path="/quant-lab/optimization" element={<QuantOptimizationPage />} />
                        <Route path="/quant-lab/walk-forward" element={<QuantWalkForwardPage />} />
                        <Route path="/quant-lab/monte-carlo" element={<QuantMonteCarloPage />} />
                        <Route path="/quant-lab/portfolio" element={<QuantPortfolioBacktestPage />} />
                        <Route path="/quant-lab/trade-journal" element={<QuantTradeJournalPage />} />
                        <Route path="/quant-lab/performance" element={<QuantPerformanceAnalyticsPage />} />
                        <Route path="/quant-lab/risk" element={<QuantRiskAnalysisPage />} />
                        <Route path="/quant-lab/experiments" element={<QuantExperimentsComparisonPage />} />
                        <Route path="/quant-lab/market-regime" element={<QuantMarketRegimePage />} />
                        <Route path="/quant-lab/physics-surge" element={<QuantPhysicsSurgePage />} />
                        <Route path="/quant-lab/factor-research" element={<QuantFactorAndSignalsPage />} />
                        <Route path="/derivatives-bonds" element={<FixedIncomeDerivativesPage />} />
                        <Route path="/academy" element={<AcademicResearchLabPage />} />
                        <Route path="/decision-hub" element={<DecisionIntelligencePage />} />
                        <Route path="/digital-twin" element={<DigitalTwinPage />} />
                        <Route path="/knowledge-graph" element={<KnowledgeGraphPage />} />
                        <Route path="/research-assistant" element={<ResearchAssistantPage />} />
                        <Route path="/risk-surveillance" element={<RiskSurveillancePage />} />
                        <Route path="/model-registry" element={<ModelRegistryPage />} />
                        <Route path="/learning-feedback" element={<LearningAndOrchestrationPage />} />
                        <Route path="/learning" element={<LearningHubPage />} />
                        <Route path="/watchlists" element={<WatchlistsPage />} />
                        <Route path="/journal" element={<JournalPage />} />
                        <Route path="/reports" element={<ReportsPage />} />
                        <Route path="/data-center" element={<DataCenterPage />} />
                        <Route path="/data-intelligence" element={<DataIntelligenceCenterPage />} />
                        <Route path="/data-intelligence/:submodule" element={<DataIntelligenceCenterPage />} />
                        <Route path="/architecture-workflows" element={<ArchitectureAndWorkflowsPage />} />
                        <Route path="/system-atlas" element={<SystemAtlasPage />} />
                        <Route path="/system-atlas/:section" element={<SystemAtlasPage />} />
                        <Route path="/system-audit" element={<SystemAuditEnginePage />} />
                        <Route path="/settings" element={<SettingsPage />} />
                        <Route path="*" element={<Navigate to="/dashboard" replace />} />
                      </Routes>
                    </Suspense>
                  </TerminalErrorBoundary>
                </TerminalShell>
              </QuantLabProvider>
            </PinGate>
          </SecurityProvider>
        </DesktopProvider>
      </TerminalProvider>
    </BrowserRouter>
  );
}
