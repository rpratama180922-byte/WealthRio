import React, { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Panel, SectionHeader } from '../ui/TerminalPrimitives.tsx';
import { formatCompactIDR, formatIDR, formatPct } from '../../lib/finance.ts';
import {
  buildIntegratedThreeStatementModel,
  computeCapmWacc,
} from '../../lib/phase1Intelligence.ts';

export function ThreeStatementForecastPanel({
  symbol,
  baseYear,
  baseRevenue,
  baseCash,
  baseDebt,
  baseNetPpe,
  baseWorkingCapital,
  baseEquity,
  sharesOutstanding,
  currentPrice,
  waccPct,
  terminalGrowthPct,
  onApplyWacc,
}: {
  symbol: string;
  baseYear: number;
  baseRevenue: number;
  baseCash: number;
  baseDebt: number;
  baseNetPpe: number;
  baseWorkingCapital: number;
  baseEquity: number;
  sharesOutstanding: number | null;
  currentPrice: number;
  waccPct: number;
  terminalGrowthPct: number;
  onApplyWacc: (newWacc: number, newKe: number) => void;
}) {
  // CAPM WACC Builder Drivers
  const [rfPct, setRfPct] = useState(6.85); // SBN 10Y Reference
  const [beta, setBeta] = useState(1.0);
  const [erpPct, setErpPct] = useState(6.0);
  const [kdPreTaxPct, setKdPreTaxPct] = useState(8.5);
  const [taxRatePct, setTaxRatePct] = useState(22.0);
  const [debtWeightPct, setDebtWeightPct] = useState(() => {
    const mcap = sharesOutstanding && currentPrice > 0 ? sharesOutstanding * currentPrice : 0;
    const totalCap = mcap + Math.max(0, baseDebt);
    return totalCap > 0 ? Number(((Math.max(0, baseDebt) / totalCap) * 100).toFixed(1)) : 15;
  });

  // 3-Statement Operating Drivers
  const [revGrowthPct, setRevGrowthPct] = useState(8.5);
  const [ebitMarginPct, setEbitMarginPct] = useState(24.0);
  const [daPctOfRev, setDaPctOfRev] = useState(4.5);
  const [capexPctOfRev, setCapexPctOfRev] = useState(5.0);
  const [nwcPctOfRev, setNwcPctOfRev] = useState(8.0);
  const [payoutRatioPct, setPayoutRatioPct] = useState(40.0);

  const capm = useMemo(
    () =>
      computeCapmWacc({
        riskFreeRatePct: rfPct,
        beta,
        equityRiskPremiumPct: erpPct,
        costOfDebtPreTaxPct: kdPreTaxPct,
        taxRatePct,
        debtWeightPct,
      }),
    [rfPct, beta, erpPct, kdPreTaxPct, taxRatePct, debtWeightPct]
  );

  const model = useMemo(
    () =>
      buildIntegratedThreeStatementModel({
        baseYear,
        baseRevenue,
        baseCash,
        baseDebt,
        baseNetPpe,
        baseWorkingCapital,
        baseEquity,
        sharesOutstanding,
        currentPrice,
        revenueGrowthPct: revGrowthPct,
        ebitMarginPct,
        daPctOfRev,
        capexPctOfRev,
        nwcPctOfRev,
        taxRatePct,
        interestRateOnDebtPct: kdPreTaxPct,
        payoutRatioPct,
        waccPct,
        terminalGrowthPct,
      }),
    [
      baseYear,
      baseRevenue,
      baseCash,
      baseDebt,
      baseNetPpe,
      baseWorkingCapital,
      baseEquity,
      sharesOutstanding,
      currentPrice,
      revGrowthPct,
      ebitMarginPct,
      daPctOfRev,
      capexPctOfRev,
      nwcPctOfRev,
      taxRatePct,
      kdPreTaxPct,
      payoutRatioPct,
      waccPct,
      terminalGrowthPct,
    ]
  );

  return (
    <div className="space-y-4">
      {/* CAPM Macro-Linked WACC Builder */}
      <Panel testId="capm-wacc-builder">
        <SectionHeader
          title={`Kalkulator WACC & Cost of Equity Berbasis CAPM Makro (${symbol})`}
          meta={[`Ke: ${capm.costOfEquityPct}%`, `WACC Terhitung: ${capm.waccPct}%`]}
          actions={
            <button
              type="button"
              onClick={() => onApplyWacc(capm.waccPct, capm.costOfEquityPct)}
              className="wt-btn-primary"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Terapkan WACC {capm.waccPct}% ke DCF &amp; DDM</span>
            </button>
          }
        />
        <div className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div>
              <label htmlFor="capm-rf" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                SBN 10Y Rf (%)
              </label>
              <input
                id="capm-rf"
                type="number"
                step="0.05"
                value={rfPct}
                onChange={(e) => setRfPct(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="capm-beta" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                Beta Saham (β)
              </label>
              <input
                id="capm-beta"
                type="number"
                step="0.05"
                value={beta}
                onChange={(e) => setBeta(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="capm-erp" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                Equity Risk Prem. (%)
              </label>
              <input
                id="capm-erp"
                type="number"
                step="0.25"
                value={erpPct}
                onChange={(e) => setErpPct(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="capm-kd" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                Cost of Debt (%)
              </label>
              <input
                id="capm-kd"
                type="number"
                step="0.25"
                value={kdPreTaxPct}
                onChange={(e) => setKdPreTaxPct(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="capm-tax" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                Tarif Pajak (%)
              </label>
              <input
                id="capm-tax"
                type="number"
                step="1"
                value={taxRatePct}
                onChange={(e) => setTaxRatePct(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="capm-wd" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                Bobot Utang (%)
              </label>
              <input
                id="capm-wd"
                type="number"
                step="1"
                min="0"
                max="85"
                value={debtWeightPct}
                onChange={(e) => setDebtWeightPct(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
          </div>
          <div className="text-[11px] font-mono text-[#475569] dark:text-[#8C95AA]">
            {capm.formulaNote}
          </div>
        </div>
      </Panel>

      {/* Integrated 3-Statement 5-Year Forecast Schedule */}
      <Panel testId="three-statement-forecast-panel">
        <SectionHeader
          title={`Model Proyeksi 3-Statement Terintegrasi 5 Tahun (${symbol})`}
          meta={
            model.status === 'VALID'
              ? [
                  `Neraca Seimbang: ${model.allYearsBalanced ? 'YA (Diff Rp 0)' : 'CEK'}`,
                  model.impliedValuation.intrinsicValuePerShare
                    ? `Nilai Intrinsik 3-Stmt FCFF: ${formatIDR(model.impliedValuation.intrinsicValuePerShare)}`
                    : 'FCFF Proyeksi',
                ]
              : ['Data Dasar Diperlukan']
          }
        />

        <div className="p-4 space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div>
              <label htmlFor="ts-revg" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                Growth Pendapatan (%)
              </label>
              <input
                id="ts-revg"
                type="number"
                step="0.5"
                value={revGrowthPct}
                onChange={(e) => setRevGrowthPct(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="ts-ebitm" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                Margin EBIT (%)
              </label>
              <input
                id="ts-ebitm"
                type="number"
                step="0.5"
                value={ebitMarginPct}
                onChange={(e) => setEbitMarginPct(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="ts-da" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                D&amp;A (% Rev)
              </label>
              <input
                id="ts-da"
                type="number"
                step="0.5"
                value={daPctOfRev}
                onChange={(e) => setDaPctOfRev(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="ts-capex" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                CapEx (% Rev)
              </label>
              <input
                id="ts-capex"
                type="number"
                step="0.5"
                value={capexPctOfRev}
                onChange={(e) => setCapexPctOfRev(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="ts-nwc" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                Modal Kerja (% Rev)
              </label>
              <input
                id="ts-nwc"
                type="number"
                step="0.5"
                value={nwcPctOfRev}
                onChange={(e) => setNwcPctOfRev(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="ts-payout" className="block text-[11px] text-[#475569] dark:text-[#8C95AA] mb-1">
                Dividend Payout (%)
              </label>
              <input
                id="ts-payout"
                type="number"
                step="5"
                min="0"
                max="100"
                value={payoutRatioPct}
                onChange={(e) => setPayoutRatioPct(Number(e.target.value))}
                className="wt-input w-full font-mono"
              />
            </div>
          </div>

          {model.status !== 'VALID' ? (
            <div className="p-3 rounded border border-[#D97706]/40 bg-[#D97706]/8 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#92400E] dark:text-[#E5A93B] shrink-0 mt-0.5" />
              <span>{model.reason}</span>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 py-2 px-3 rounded border border-[#E2E7F0] dark:border-[#232A3B] bg-[#F1F4F9]/60 dark:bg-[#0B0D13]/50">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#065F46] dark:text-[#1FD195] shrink-0" />
                  <span className="font-medium">
                    Verifikasi Identitas Neraca 5 Tahun (Aset = Liabilitas + Ekuitas):{' '}
                    <strong className="font-mono">
                      {model.allYearsBalanced ? 'TERPENUHI (Selisih Rp 0)' : `Selisih Maks ${formatIDR(model.maxDiscrepancyIdr)}`}
                    </strong>
                  </span>
                </div>
                {model.impliedValuation.intrinsicValuePerShare !== null && (
                  <div className="font-mono tabular-nums">
                    Harga Wajar 3-Statement FCFF:{' '}
                    <strong className="text-[var(--wt-blue)]">
                      {formatIDR(model.impliedValuation.intrinsicValuePerShare)}
                    </strong>{' '}
                    <span
                      className={
                        (model.impliedValuation.marginOfSafetyPct ?? 0) >= 0
                          ? 'text-[#065F46] dark:text-[#1FD195]'
                          : 'text-[#B91C1C] dark:text-[#F05A66]'
                      }
                    >
                      ({formatPct(model.impliedValuation.marginOfSafetyPct)})
                    </span>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto rounded border border-[#E2E7F0] dark:border-[#232A3B]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="wt-table-head">
                      <th className="text-left px-3 py-2 font-medium">Pos Proyeksi (IS · CF · BS)</th>
                      {model.forecastYears.map((col) => (
                        <th key={col.fiscalYear} className="text-right px-3 py-2 font-mono font-medium">
                          FY{col.fiscalYear}E
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { label: '1. Pendapatan Usaha (IS)', pick: (c: typeof model.forecastYears[number]) => c.revenue },
                      { label: '2. Laba Usaha / EBIT (IS)', pick: (c: typeof model.forecastYears[number]) => c.ebit },
                      { label: '3. Laba Bersih (IS)', pick: (c: typeof model.forecastYears[number]) => c.netIncome },
                      { label: '4. Arus Kas Operasi / OCF (CF)', pick: (c: typeof model.forecastYears[number]) => c.operatingCashFlow },
                      { label: '5. Belanja Modal / CapEx (CF)', pick: (c: typeof model.forecastYears[number]) => -c.capex },
                      { label: '6. Free Cash Flow to Firm / FCFF (CF)', pick: (c: typeof model.forecastYears[number]) => c.fcff },
                      { label: '7. Saldo Kas Akhir (BS)', pick: (c: typeof model.forecastYears[number]) => c.endingCash },
                      { label: '8. Total Aset (BS)', pick: (c: typeof model.forecastYears[number]) => c.totalAssets },
                      { label: '9. Total Ekuitas (BS)', pick: (c: typeof model.forecastYears[number]) => c.endingEquity },
                      { label: '10. Liabilitas + Ekuitas (BS)', pick: (c: typeof model.forecastYears[number]) => c.liabilitiesPlusEquity },
                      { label: '11. Selisih Neraca (A - L - E)', pick: (c: typeof model.forecastYears[number]) => c.balanceSheetDiscrepancy },
                    ].map((row) => (
                      <tr key={row.label} className="wt-table-row">
                        <td className="px-3 py-2 font-medium text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                          {row.label}
                        </td>
                        {model.forecastYears.map((col) => (
                          <td key={col.fiscalYear} className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.label.includes('Selisih')
                              ? `Rp ${row.pick(col).toLocaleString('id-ID')}`
                              : formatCompactIDR(row.pick(col))}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="text-[11px] text-[#475569] dark:text-[#8C95AA]">{model.methodologyNote}</div>
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}
