import React, { useEffect, useMemo } from 'react';
import { Download, FileSpreadsheet, FileText, FileJson, X } from 'lucide-react';
import type { BacktestResultV2 } from '../../context/QuantLabContext.tsx';
import type { StrategyDslDefinition } from '../../lib/strategyTemplates.ts';
import {
  build20SectionResearchReport,
  exportQuantConfigJSON,
  exportQuantReportExcel,
  exportQuantReportPDF,
  exportQuantTradesCSV,
} from '../../lib/quantResearchReport.ts';

export function QuantResearchReportModal({
  open,
  onClose,
  backtest,
  strategy,
}: {
  open: boolean;
  onClose: () => void;
  backtest: BacktestResultV2 | null;
  strategy?: StrategyDslDefinition | null;
}) {
  const sections = useMemo(() => {
    if (!backtest) return [];
    return build20SectionResearchReport(backtest, strategy);
  }, [backtest, strategy]);

  useEffect(() => {
    if (!open || !backtest) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, backtest, onClose]);

  if (!open || !backtest) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Laporan Riset Strategi Kuantitatif 20 Bagian"
      data-testid="quant-research-report-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[var(--wt-surface)] border border-[var(--wt-border)] rounded-lg shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--wt-border)]">
          <div className="min-w-0">
            <h2 className="font-heading text-sm sm:text-base font-bold text-[var(--wt-text)] truncate">
              Laporan Riset Strategi Kuantitatif (20 Bagian)
            </h2>
            <p className="font-mono text-[10.5px] text-[var(--wt-muted)]">
              {backtest.name} · {backtest.universe} · {backtest.startDate} s/d {backtest.endDate}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => exportQuantReportPDF(backtest, strategy)}
              className="wt-btn-primary !h-7 !px-2.5 text-[10.5px]"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() => exportQuantReportExcel(backtest, strategy)}
              className="wt-btn-secondary !h-7 !px-2.5 text-[10.5px]"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => exportQuantTradesCSV(backtest)}
              className="wt-btn-secondary !h-7 !px-2 text-[10.5px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV Trades</span>
            </button>
            <button
              type="button"
              onClick={() => exportQuantConfigJSON(backtest, strategy)}
              className="wt-btn-secondary !h-7 !px-2 text-[10.5px]"
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>JSON DSL</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal laporan riset"
              className="p-1.5 rounded border border-[var(--wt-border)] text-[var(--wt-muted)] hover:text-[var(--wt-text)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable 18 Sections */}
        <div className="p-4 overflow-y-auto space-y-3.5 text-xs">
          {sections.map((sec) => (
            <section
              key={sec.id}
              className="p-3 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] space-y-2"
            >
              <h3 className="font-heading text-[13px] font-bold text-[var(--wt-blue)]">{sec.title}</h3>
              <p className="text-[11.5px] text-[var(--wt-text)] leading-relaxed">{sec.summary}</p>

              {sec.bullets && sec.bullets.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[var(--wt-muted)]">
                  {sec.bullets.map((b, i) => (
                    <li key={i} className="text-[var(--wt-text)]">
                      {b}
                    </li>
                  ))}
                </ul>
              )}

              {sec.tableHeaders && sec.tableRows && sec.tableRows.length > 0 && (
                <div className="overflow-x-auto pt-1">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="wt-table-head">
                        {sec.tableHeaders.map((h) => (
                          <th key={h} className="px-2 py-1 text-left">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sec.tableRows.map((row, rIdx) => (
                        <tr key={rIdx} className="wt-table-row">
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-2 py-1 font-mono text-[10.5px]">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
