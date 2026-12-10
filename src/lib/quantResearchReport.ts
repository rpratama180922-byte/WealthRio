import { downloadXlsxWorkbook } from './xlsxWriter.ts';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { BacktestResultV2 } from '../context/QuantLabContext.tsx';
import type { StrategyDslDefinition } from './strategyTemplates.ts';
import { formatIDR, formatPct } from './finance.ts';
import { exportToCSV } from './exporters.ts';
import { computeBacktestOverfittingMetrics, IDX_MARKET_RULES } from './phase2Quantitative.ts';

export interface ResearchReportSection {
  number: number;
  id: string;
  title: string;
  summary: string;
  bullets?: string[];
  tableHeaders?: string[];
  tableRows?: Array<Array<string | number>>;
}

export function build20SectionResearchReport(
  bt: BacktestResultV2,
  strategy?: StrategyDslDefinition | null
): ResearchReportSection[] {
  const m = bt.metrics;
  const di = bt.decisionIntelligence;
  const ie = bt.insightEngine;
  const reg = bt.regimeAnalysis;
  const rec = bt.reconciliation;
  const sci = strategy?.scientificMeta;

  // Derive daily equity returns for statistical PSR/DSR/PBO audit
  const eq = bt.equityCurve ?? [];
  const dailyRets: number[] = [];
  for (let i = 1; i < eq.length; i++) {
    const p0 = eq[i - 1].portfolioValue;
    const p1 = eq[i].portfolioValue;
    if (p0 > 0 && p1 > 0) dailyRets.push(p1 / p0 - 1);
  }
  const overfitAudit = computeBacktestOverfittingMetrics({
    dailyReturns: dailyRets,
    trialsCount: Number((bt.parameters as Record<string, unknown> | undefined)?.trialsCount ?? 1),
    numTrades: m.numTrades,
    inSampleSharpe: bt.walkForward?.inSampleSharpe ?? null,
    outOfSampleSharpe: bt.walkForward?.outOfSampleSharpe ?? null,
  });

  const sections18 = build18SectionResearchReport(bt, strategy);
  return [
    ...sections18,
    {
      number: 19,
      id: 'sec-19-overfitting',
      title: '19. Validasi Statistik Anti-Overfitting (PSR, DSR & PBO)',
      summary: overfitAudit.explanation,
      tableHeaders: ['Metrik Statistik', 'Nilai Terukur', 'Status / Interpretasi'],
      tableRows: [
        [
          'Probabilistic Sharpe Ratio (PSR)',
          overfitAudit.probabilisticSharpeRatioPct !== null ? `${overfitAudit.probabilisticSharpeRatioPct.toFixed(1)}%` : '—',
          'Probabilitas Sharpe > 0 memperhitungkan skewness & kurtosis',
        ],
        [
          'Deflated Sharpe Ratio (DSR)',
          overfitAudit.deflatedSharpeRatioPct !== null ? `${overfitAudit.deflatedSharpeRatioPct.toFixed(1)}%` : '—',
          `Disesuaikan terhadap N=${overfitAudit.trialsCount} trial eksperimen`,
        ],
        [
          'Probability of Backtest Overfitting (PBO)',
          overfitAudit.probabilityOfBacktestOverfittingPct !== null ? `${overfitAudit.probabilityOfBacktestOverfittingPct.toFixed(1)}%` : '—',
          `Kelayakan sampel: ${overfitAudit.sampleAdequacy} (${overfitAudit.observations} bar)`,
        ],
        [
          'OOS Degradation Ratio',
          overfitAudit.oosDegradationRatio !== null ? `${overfitAudit.oosDegradationRatio.toFixed(2)}x` : '—',
          `Verdict Akhir: ${overfitAudit.overfitVerdict}`,
        ],
      ],
      bullets: overfitAudit.warnings.length > 0 ? overfitAudit.warnings : undefined,
    },
    {
      number: 20,
      id: 'sec-20-reproducibility',
      title: '20. Reproducibility Manifest, Aturan BEI & Snapshot Data',
      summary: `Konfigurasi lengkap eksperimen, sidik jari dataset, serta aturan eksekusi BEI (Effective Date ${IDX_MARKET_RULES.effectiveDate}) untuk menjamin auditabilitas penuh.`,
      bullets: [
        `Run ID: ${bt.id} · Engine Version: ${bt.engineVersion || 'py-quant-2.1.0'}`,
        `Data Snapshot / Hash: ${bt.dataSnapshotId || 'postgres-live-ohlcv'} · Timeframe: ${bt.timeframe}`,
        `Ketentuan Pasar BEI (${IDX_MARKET_RULES.source}): Lot ${IDX_MARKET_RULES.lotSize} lbr · Settlement ${IDX_MARKET_RULES.settlementCycle} · PPh Final Jual ${(IDX_MARKET_RULES.defaultSellTaxFinalPct * 100).toFixed(2)}%`,
      ],
    },
  ];
}

export function build18SectionResearchReport(
  bt: BacktestResultV2,
  strategy?: StrategyDslDefinition | null
): ResearchReportSection[] {
  const m = bt.metrics;
  const di = bt.decisionIntelligence;
  const ie = bt.insightEngine;
  const reg = bt.regimeAnalysis;
  const rec = bt.reconciliation;
  const sci = strategy?.scientificMeta;

  return [
    {
      number: 1,
      id: 'sec-1-meta',
      title: '1. Judul Riset & Identitas Eksperimen',
      summary: `Laporan riset kuantitatif untuk strategi "${bt.name}" (${bt.strategyType}) pada universe ${bt.universe} timeframe ${bt.timeframe}, periode uji ${bt.startDate} s/d ${bt.endDate}.`,
      bullets: [
        `Run ID: ${bt.id} · Engine: ${bt.engineVersion || 'v2-python-quant'}`,
        `Modal Awal: ${formatIDR(bt.initialCapital)} · Waktu Eksekusi: ${bt.executionTiming || 'NEXT_BAR_OPEN'}`,
        `Data Snapshot ID: ${bt.dataSnapshotId || 'Database OHLCV BEI Terkini'}`,
      ],
    },
    {
      number: 2,
      id: 'sec-2-exec',
      title: '2. Ringkasan Eksekutif',
      summary:
        ie?.layer2?.executiveSummary ||
        `Simulasi menghasilkan Return ${formatPct(m.totalReturnPct)} (CAGR ${formatPct(m.cagrPct)}), Sharpe Ratio ${m.sharpeRatio.toFixed(2)}, dan Max Drawdown ${formatPct(m.maxDrawdownPct)}.`,
      bullets: ie?.layer1
        ? [
            `Kondisi: ${ie.layer1.condition}`,
            `Temuan Utama: ${ie.layer1.keyFinding}`,
            `Risiko Utama: ${ie.layer1.mainRisk}`,
            `Rekomendasi: ${ie.layer1.recommendation}`,
          ]
        : undefined,
    },
    {
      number: 3,
      id: 'sec-3-hypothesis',
      title: '3. Hipotesis & Landasan Ilmiah Strategi',
      summary:
        sci?.marketHypothesis ||
        strategy?.description ||
        `Strategi ${bt.strategyType} memodelkan ketidakefisienan pergerakan harga historis dan konfirmasi kuantitatif pada emiten BEI.`,
      bullets: [
        `Disiplin / Landasan: ${sci?.scientificFoundation || bt.strategyType}`,
        `Variabel Utama: ${sci?.variablesUsed?.join(', ') || 'OHLCV, Indikator Teknikal, & Filter Likuiditas'}`,
        ...(sci?.isProxyBased
          ? ['Catatan Proxy: Indikator volume/flow yang digunakan merupakan proxy berbasis OHLCV harian.']
          : []),
      ],
    },
    {
      number: 4,
      id: 'sec-4-rules',
      title: '4. Spesifikasi Aturan Entry, Exit & Risiko',
      summary:
        sci?.entryLogicSummary ||
        `Aturan transaksi dievaluasi secara deterministik pada penutupan bar dan dieksekusi sesuai timing ${bt.executionTiming || 'NEXT_BAR_OPEN'}.`,
      bullets: [
        `Entry Logic: ${sci?.entryLogicSummary || `${strategy?.entryRules?.length ?? 1} blok logika entry`}`,
        `Exit Logic: ${sci?.exitLogicSummary || `${strategy?.exitRules?.length ?? 0} blok exit teknikal + kontrol risiko`}`,
        `Kontrol Risiko DSL: SL ${strategy?.riskRules?.stopLossPct ?? 'Off'}% · TP ${strategy?.riskRules?.takeProfitPct ?? 'Off'}% · Trailing ${strategy?.riskRules?.trailingStopPct ?? 'Off'}% · Max Hold ${strategy?.riskRules?.maxHoldingDays ?? 'Off'} hari`,
      ],
    },
    {
      number: 5,
      id: 'sec-5-methodology',
      title: '5. Metodologi Pengujian, Data & Pencegahan Bias',
      summary:
        ie?.layer2?.methodology ||
        'Mesin backtest Python menerapkan aturan ketat tanpa look-ahead bias (shift >= 0, fundamental point-in-time <= tanggal bar, MTF alignment <= tanggal bar), pembulatan 100 lembar/lot BEI, dan pembatasan partisipasi volume.',
      bullets: [
        `Eksekusi Order: ${bt.executionTiming || 'NEXT_BAR_OPEN'} (mencegah peek ke harga close yang sama)`,
        `Lot Size BEI: ${m.lotSize ?? 100} lembar/lot (order batal karena < 1 lot: ${m.lotRoundingSkippedCount ?? 0}, terpotong limit volume: ${m.liquidityCappedTrades ?? 0})`,
        `Biaya & Pajak: Total fee + pajak dibayarkan ${formatIDR(m.totalFeesPaid)}`,
      ],
    },
    {
      number: 6,
      id: 'sec-6-returns',
      title: '6. Performa Pengembalian & Benchmark Alpha',
      summary: `Total Return strategi ${formatPct(m.totalReturnPct)} dibanding Benchmark ${formatPct(m.benchmarkReturnPct)}, mencatat Excess Return ${formatPct(m.excessReturnPct)} dan Alpha tahunan ${formatPct(m.alphaAnnualPct ?? 0)}.`,
      tableHeaders: ['Metrik Return', 'Nilai Strategi', 'Benchmark / Keterangan'],
      tableRows: [
        ['Total Return (%)', formatPct(m.totalReturnPct), `Benchmark: ${formatPct(m.benchmarkReturnPct)}`],
        ['CAGR / Annualized (%)', formatPct(m.cagrPct), `Excess: ${formatPct(m.excessReturnPct)}`],
        ['Net Profit (IDR)', formatIDR(m.netProfitIdr ?? m.finalValue - m.totalContributed, true), `Final Value: ${formatIDR(m.finalValue)}`],
        ['Alpha (p.a.) & Beta', formatPct(m.alphaAnnualPct ?? 0), `Beta: ${(m.beta ?? 1).toFixed(2)}`],
        ['Information Ratio', (m.informationRatio ?? 0).toFixed(2), `Exposure Time: ${m.exposureTimePct.toFixed(1)}%`],
      ],
    },
    {
      number: 7,
      id: 'sec-7-risk',
      title: '7. Metrik Risiko, Drawdown & Tail Risk',
      summary: `Volatilitas tahunan tercatat ${m.volatilityPct.toFixed(2)}% (Downside Dev ${(m.downsideDeviationPct ?? 0).toFixed(2)}%) dengan Max Drawdown terdalam ${m.maxDrawdownPct.toFixed(2)}% berdurasi ${m.maxDrawdownDurationDays ?? 0} hari.`,
      tableHeaders: ['Metrik Risiko', 'Nilai', 'Interpretasi'],
      tableRows: [
        ['Sharpe Ratio / Sortino Ratio', `${m.sharpeRatio.toFixed(2)} / ${m.sortinoRatio.toFixed(2)}`, 'Imbal hasil per unit risiko total / downside'],
        ['Calmar Ratio / Sterling Ratio', `${m.calmarRatio.toFixed(2)} / ${(m.sterlingRatio ?? m.calmarRatio).toFixed(2)}`, 'CAGR terhadap kedalaman drawdown'],
        ['Max Drawdown / Avg Drawdown', `${m.maxDrawdownPct.toFixed(2)}% / ${(m.avgDrawdownPct ?? 0).toFixed(2)}%`, `Durasi terlama: ${m.maxDrawdownDurationDays ?? 0} hari`],
        ['VaR 95% / VaR 99% Harian', `${(m.var95Pct ?? 0).toFixed(2)}% / ${(m.var99Pct ?? 0).toFixed(2)}%`, `CVaR 95%: ${(m.cvar95Pct ?? 0).toFixed(2)}%`],
        ['Ulcer Index / Tail Ratio', `${(m.ulcerIndex ?? 0).toFixed(2)} / ${(m.tailRatio ?? 1).toFixed(2)}`, 'Kedalaman & asimetri ekor return'],
      ],
    },
    {
      number: 8,
      id: 'sec-8-consistency',
      title: '8. Konsistensi, Distribusi Return & Konsentrasi Profit',
      summary: `Win Rate tercatat ${m.winRatePct.toFixed(1)}% dari ${m.numTrades} transaksi dengan Skewness ${(m.returnSkewness ?? 0).toFixed(2)} dan Kurtosis ${(m.returnKurtosis ?? 3).toFixed(2)}.`,
      bullets: [
        `Expectancy: ${formatIDR(m.expectancyIdr, true)} / trade (95% CI: ${formatIDR(m.expectancyCiLowerIdr ?? m.expectancyIdr, true)} s/d ${formatIDR(m.expectancyCiUpperIdr ?? m.expectancyIdr, true)})`,
        `Konsentrasi Profit: Top-1 Trade ${(m.profitConcentrationTop1Pct ?? 0).toFixed(1)}% · Top-3 ${(m.profitConcentrationTop3Pct ?? 0).toFixed(1)}% · Top-10 ${(m.profitConcentrationTop10Pct ?? 0).toFixed(1)}%`,
        `Streak Ekstrem: Max Win Streak ${m.maxWinStreak} · Max Loss Streak ${m.maxLossStreak}`,
      ],
    },
    {
      number: 9,
      id: 'sec-9-execution',
      title: '9. Statistik Perdagangan & Efisiensi Eksekusi BEI',
      summary: `Tercatat ${m.numTrades} paired trades (${m.numExecutions} eksekusi beli/jual) dengan rata-rata lama tahan ${m.avgHoldingDays.toFixed(1)} hari dan turnover ${m.turnoverPct.toFixed(1)}%.`,
      bullets: [
        `Profit Factor: ${m.profitFactor.toFixed(2)} · Payoff Ratio: ${m.payoffRatio.toFixed(2)}x`,
        `Rata-rata Untung: ${formatPct(m.avgWinPct ?? 0)} (${formatIDR(m.avgWinIdr ?? 0, true)}) · Rata-rata Rugi: ${formatPct(m.avgLossPct ?? 0)} (${formatIDR(m.avgLossIdr ?? 0, true)})`,
        `Dividen Bersih Diterima: ${formatIDR(m.totalDividendsNet)} · Total Biaya & Pajak BEI: ${formatIDR(m.totalFeesPaid)}`,
      ],
    },
    {
      number: 10,
      id: 'sec-10-regime',
      title: '10. Kinerja & Atribusi per Rezim Pasar',
      summary: reg
        ? `Rezim terakhir pasar terdeteksi sebagai "${reg.currentRegime}" (keyakinan ${reg.confidencePct}%, probabilitas HMM tenang ${reg.hmmCalmProbPct}% vs stres ${reg.hmmStressProbPct}%).`
        : 'Rincian kinerja pada berbagai rezim pasar historis.',
      tableHeaders: ['Rezim Pasar', 'Jumlah Bar', '% Waktu', 'Return Rezim (%)', 'Sharpe', 'Volatilitas (%)'],
      tableRows: (bt.regimeBreakdown ?? []).map((r) => [
        r.regime,
        r.bars,
        `${Number(r.pctTime ?? 0).toFixed(1)}%`,
        `${Number(r.returnPct ?? 0) >= 0 ? '+' : ''}${Number(r.returnPct ?? 0).toFixed(2)}%`,
        Number(r.sharpeRatio ?? 0).toFixed(2),
        `${Number(r.volatilityPct ?? 0).toFixed(2)}%`,
      ]),
    },
    {
      number: 11,
      id: 'sec-11-validation',
      title: '11. Validasi Out-of-Sample (Walk-Forward) & Monte Carlo',
      summary: bt.walkForward
        ? `Walk-Forward split (${bt.walkForward.splitDate}): In-Sample Return ${formatPct(bt.walkForward.inSampleReturnPct)} (Sharpe ${bt.walkForward.inSampleSharpe.toFixed(2)}) vs Out-of-Sample Return ${formatPct(bt.walkForward.outOfSampleReturnPct)} (Sharpe ${bt.walkForward.outOfSampleSharpe.toFixed(2)}).`
        : 'Ringkasan ketahanan statistik terhadap pengacakan urutan transaksi.',
      bullets: bt.monteCarlo
        ? [
            `Monte Carlo (${bt.monteCarlo.runs} simulasi): P10 ${formatIDR(bt.monteCarlo.p10FinalValue)} · Median P50 ${formatIDR(bt.monteCarlo.p50FinalValue)} · P90 ${formatIDR(bt.monteCarlo.p90FinalValue)}`,
            `Probabilitas Kerugian Akhir Modal: ${bt.monteCarlo.probLossPct.toFixed(1)}%`,
          ]
        : undefined,
    },
    {
      number: 12,
      id: 'sec-12-attribution',
      title: '12. Atribusi Sektor & Emiten Kontributor',
      summary: `Menunjukkan sektor dan emiten penyumbang profitabilitas utama serta potensi konsentrasi risiko sektoral.`,
      tableHeaders: ['Emiten', 'Sektor', 'Net P/L (IDR)', 'Kontribusi (%)'],
      tableRows: bt.assetAttribution.slice(0, 12).map((a) => [
        a.symbol,
        a.sector,
        formatIDR(a.netPnl, true),
        `${a.contributionPct >= 0 ? '+' : ''}${a.contributionPct.toFixed(2)}%`,
      ]),
    },
    {
      number: 13,
      id: 'sec-13-audit',
      title: '13. Rekonsiliasi Akuntansi & Audit Kualitas Data',
      summary: rec
        ? `Rekonsiliasi kas + nilai pasar posisi terhadap modal awal, dividen bersih, realized/unrealized PnL, dan total biaya menunjukkan selisih Rp${rec.reconciliationDiff.toFixed(2)} (${rec.reconciled ? 'VALID SEMPURNA' : 'PERLU CEK'}).`
        : 'Audit integritas akuntansi dan kualitas OHLCV.',
      bullets: [
        ...(rec
          ? [
              `Kas Akhir: ${formatIDR(rec.finalCash)} · Nilai Pasar Posisi: ${formatIDR(rec.finalMarketValue)} · Ekuitas Akhir: ${formatIDR(rec.finalEquity)}`,
              `Realized Gross P/L: ${formatIDR(rec.realizedGrossPnl, true)} · Unrealized P/L: ${formatIDR(rec.unrealizedPnl, true)} · Net Dividen: ${formatIDR(rec.netDividends)}`,
            ]
          : []),
        `Anomali Kualitas Data OHLCV: ${bt.dataQualityIssues?.length ?? 0} catatan`,
      ],
    },
    {
      number: 14,
      id: 'sec-14-quality',
      title: '14. Penilaian Kualitas Strategi (8 Dimensi Skor)',
      summary: di
        ? `Skor Total: ${di.overallScore.toFixed(1)}/100 · Klasifikasi: ${di.classification} · Keputusan Utama: ${di.primaryRecommendation.category}.`
        : 'Evaluasi kualitas multi-dimensi.',
      tableHeaders: ['Dimensi Evaluasi', 'Bobot (%)', 'Skor (0-100)', 'Kontribusi', 'Alasan'],
      tableRows: (di?.dimensions ?? []).map((d) => [
        d.label,
        `${d.weightPct}%`,
        d.score.toFixed(1),
        d.weightedContribution.toFixed(2),
        d.rationale,
      ]),
    },
    {
      number: 15,
      id: 'sec-15-diagnostic',
      title: '15. Analisis Diagnostik (Fakta Terukur vs Hipotesis)',
      summary:
        ie?.layer2?.descriptive ||
        'Pemisahan ketat antara fakta statistik yang langsung diamati dari simulasi dan hipotesis penjelasan perilaku pasar.',
      bullets: [
        ...(ie?.layer2?.diagnostic?.verifiedFacts ?? []),
        ...(ie?.layer2?.diagnostic?.plausibleHypotheses ?? []),
      ],
    },
    {
      number: 16,
      id: 'sec-16-predictive',
      title: '16. Proyeksi Skenario Bersyarat (Bullish / Base / Bearish)',
      summary:
        ie?.layer2?.predictive?.caveat ||
        'Skenario ke depan disusun sebagai rentang probabilistik bersyarat beserta pemicu dan kondisi pembatalannya (bukan prediksi pasti).',
      tableHeaders: ['Skenario', 'Probabilitas', 'Proyeksi', 'Pemicu (Trigger)', 'Invalidasi'],
      tableRows: ie?.layer2?.predictive
        ? [
            [
              ie.layer2.predictive.bullish.label,
              `${ie.layer2.predictive.bullish.probabilityPct}%`,
              ie.layer2.predictive.bullish.projectedReturnRange,
              ie.layer2.predictive.bullish.trigger,
              ie.layer2.predictive.bullish.invalidation,
            ],
            [
              ie.layer2.predictive.base.label,
              `${ie.layer2.predictive.base.probabilityPct}%`,
              ie.layer2.predictive.base.projectedReturnRange,
              ie.layer2.predictive.base.trigger,
              ie.layer2.predictive.base.invalidation,
            ],
            [
              ie.layer2.predictive.bearish.label,
              `${ie.layer2.predictive.bearish.probabilityPct}%`,
              ie.layer2.predictive.bearish.projectedReturnRange,
              ie.layer2.predictive.bearish.trigger,
              ie.layer2.predictive.bearish.invalidation,
            ],
          ]
        : [],
    },
    {
      number: 17,
      id: 'sec-17-alternatives',
      title: '17. Alternatif Strategis & Eksperimen Berikutnya',
      summary:
        ie?.layer2?.nextBestExperiment?.hypothesis ||
        'Rekomendasi tindakan lanjutan serta alternatif konfigurasi untuk memperbaiki rasio imbal hasil terhadap risiko.',
      tableHeaders: ['Alternatif Strategi', 'Estimasi Dampak', 'Trade-Off Risiko', 'Rezim Cocok'],
      tableRows: (ie?.layer2?.strategicAlternatives ?? []).map((a) => [
        a.strategy,
        a.expectedImprovement,
        a.riskTradeOff,
        a.suitableRegime,
      ]),
      bullets: ie?.layer2?.nextBestExperiment
        ? [
            `Eksperimen Berikutnya (${ie.layer2.nextBestExperiment.method}): ${ie.layer2.nextBestExperiment.targetParameterOrRule} -> Target: ${ie.layer2.nextBestExperiment.expectedOutcome}`,
          ]
        : undefined,
    },
    {
      number: 18,
      id: 'sec-18-limitations',
      title: '18. Keterbatasan Model & Pengungkapan Riset',
      summary:
        bt.disclaimer ||
        'Hasil backtesting bersifat simulasi riset historis untuk keperluan evaluasi kuantitatif, bukan saran investasi personal ataupun jaminan kinerja masa depan.',
      bullets: [
        ...(ie?.layer2?.modelLimitations ?? [
          'Simulasi mengandalkan data OHLCV historis tanpa akses ke buku order level-2 atau broker summary aktual.',
        ]),
        ...(sci?.knownLimitations ? [`Keterbatasan Blueprint Strategi: ${sci.knownLimitations}`] : []),
      ],
    },
  ];
}

export function exportQuantReportPDF(bt: BacktestResultV2, strategy?: StrategyDslDefinition | null) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const sections = build20SectionResearchReport(bt, strategy);

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setTextColor(241, 245, 249);
  doc.setFontSize(14);
  doc.text('WEALTHTERMINAL — LAPORAN RISET STRATEGI KUANTITATIF (20 BAGIAN)', 12, 13);
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Strategi: ${bt.name} · Universe: ${bt.universe} · Periode: ${bt.startDate} s/d ${bt.endDate} · Skor: ${
      bt.decisionIntelligence?.overallScore?.toFixed(1) ?? '-'
    }/100 (${bt.decisionIntelligence?.classification ?? '-'})`,
    12,
    22
  );

  let y = 38;
  for (const sec of sections) {
    if (y > 255) {
      doc.addPage();
      y = 18;
    }
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sec.title, 12, y);
    y += 5;

    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const wrapped = doc.splitTextToSize(sec.summary, 186);
    doc.text(wrapped, 12, y);
    y += wrapped.length * 4 + 2;

    if (sec.bullets && sec.bullets.length > 0) {
      for (const b of sec.bullets) {
        if (y > 272) {
          doc.addPage();
          y = 18;
        }
        const bLines = doc.splitTextToSize(`• ${b}`, 182);
        doc.text(bLines, 15, y);
        y += bLines.length * 3.8 + 1;
      }
    }

    if (sec.tableHeaders && sec.tableRows && sec.tableRows.length > 0) {
      if (y > 235) {
        doc.addPage();
        y = 18;
      }
      autoTable(doc, {
        startY: y,
        head: [sec.tableHeaders],
        body: sec.tableRows.map((row) => row.map((cell) => String(cell))),
        theme: 'grid',
        margin: { left: 12, right: 12 },
        headStyles: { fillColor: [15, 23, 42], textColor: [241, 245, 249], fontSize: 7.5 },
        bodyStyles: { fontSize: 7.5 },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 20) + 6;
    } else {
      y += 4;
    }
  }

  doc.save(`WealthTerminal_QuantResearch_${bt.id.slice(0, 12)}.pdf`);
}

export function exportQuantReportExcel(bt: BacktestResultV2, strategy?: StrategyDslDefinition | null) {
  const sections = build20SectionResearchReport(bt, strategy);
  const m = bt.metrics;

  const summaryRows = [
    { Metrik: 'Nama Strategi', Nilai: bt.name },
    { Metrik: 'Universe & Timeframe', Nilai: `${bt.universe} (${bt.timeframe})` },
    { Metrik: 'Periode Uji', Nilai: `${bt.startDate} s/d ${bt.endDate}` },
    { Metrik: 'Eksekusi Order', Nilai: bt.executionTiming || 'NEXT_BAR_OPEN' },
    { Metrik: 'Total Return (%)', Nilai: m.totalReturnPct },
    { Metrik: 'CAGR (%)', Nilai: m.cagrPct },
    { Metrik: 'Benchmark Return (%)', Nilai: m.benchmarkReturnPct },
    { Metrik: 'Excess Return (%)', Nilai: m.excessReturnPct },
    { Metrik: 'Sharpe Ratio', Nilai: m.sharpeRatio },
    { Metrik: 'Sortino Ratio', Nilai: m.sortinoRatio },
    { Metrik: 'Calmar Ratio', Nilai: m.calmarRatio },
    { Metrik: 'Max Drawdown (%)', Nilai: m.maxDrawdownPct },
    { Metrik: 'Max DD Duration (Hari)', Nilai: m.maxDrawdownDurationDays ?? 0 },
    { Metrik: 'Beta vs Benchmark', Nilai: m.beta ?? 1 },
    { Metrik: 'Alpha Tahunan (%)', Nilai: m.alphaAnnualPct ?? 0 },
    { Metrik: 'Win Rate (%)', Nilai: m.winRatePct },
    { Metrik: 'Profit Factor', Nilai: m.profitFactor },
    { Metrik: 'Payoff Ratio', Nilai: m.payoffRatio },
    { Metrik: 'Expectancy (IDR)', Nilai: m.expectancyIdr },
    { Metrik: 'Total Trades', Nilai: m.numTrades },
    { Metrik: 'Total Biaya & Pajak (IDR)', Nilai: m.totalFeesPaid },
    { Metrik: 'Skor Kualitas (0-100)', Nilai: bt.decisionIntelligence?.overallScore ?? null },
    { Metrik: 'Klasifikasi Kualitas', Nilai: bt.decisionIntelligence?.classification ?? '-' },
  ];

  const dimRows = (bt.decisionIntelligence?.dimensions ?? []).map((d) => ({
    Dimensi: d.label,
    'Bobot (%)': d.weightPct,
    'Skor (0-100)': d.score,
    Kontribusi: d.weightedContribution,
    Alasan: d.rationale,
  }));

  const narrativeRows = sections.map((s) => ({
    Bagian: s.title,
    Ringkasan: s.summary,
    Poin_Detail: (s.bullets ?? []).join(' | '),
  }));

  const regRows = (bt.regimeBreakdown ?? []).map((r) => ({
    Rezim: r.regime,
    Bar: r.bars,
    'Waktu (%)': Number(r.pctTime ?? 0),
    'Return (%)': Number(r.returnPct ?? 0),
    Sharpe: Number(r.sharpeRatio ?? 0),
    'Volatilitas (%)': Number(r.volatilityPct ?? 0),
  }));

  const eqRows = bt.equityCurve.map((pt) => ({
    Tanggal: pt.date,
    'Nilai Portofolio (IDR)': pt.portfolioValue,
    'Benchmark (IDR)': pt.benchmarkValue,
    'Drawdown (%)': pt.drawdownPct,
  }));

  const trRows = bt.pairedTrades.map((t) => ({
    TradeID: t.tradeId,
    Emiten: t.symbol,
    EntryDate: t.entryDate,
    ExitDate: t.exitDate,
    EntryPrice: t.entryPrice,
    ExitPrice: t.exitPrice,
    Shares: t.shares,
    NetPnlIDR: t.netPnl,
    'Return (%)': t.returnPct,
    HoldingDays: t.holdingDays,
    ExitReason: t.exitReason,
  }));

  downloadXlsxWorkbook(
    [
      { name: '1_Metrik_Utama', rows: summaryRows },
      { name: '2_Skor_Kualitas', rows: dimRows },
      { name: '3_Laporan_20_Bagian', rows: narrativeRows },
      { name: '4_Rezim_Pasar', rows: regRows },
      { name: '5_Kurva_Ekuitas', rows: eqRows },
      { name: '6_Paired_Trades', rows: trRows },
    ],
    `WealthTerminal_QuantReport_${bt.id.slice(0, 12)}.xlsx`
  );
}

export function exportQuantTradesCSV(bt: BacktestResultV2) {
  exportToCSV(
    `WealthTerminal_Trades_${bt.id.slice(0, 12)}.csv`,
    ['TradeID', 'Symbol', 'EntryDate', 'ExitDate', 'EntryPrice', 'ExitPrice', 'Shares', 'FeesIDR', 'NetPnlIDR', 'ReturnPct', 'HoldingDays', 'ExitReason'],
    bt.pairedTrades.map((t) => [
      t.tradeId,
      t.symbol,
      t.entryDate,
      t.exitDate,
      t.entryPrice,
      t.exitPrice,
      t.shares,
      t.fees,
      t.netPnl,
      t.returnPct,
      t.holdingDays,
      t.exitReason,
    ])
  );
}

export function exportQuantConfigJSON(bt: BacktestResultV2, strategy?: StrategyDslDefinition | null) {
  const payload = {
    exportedAt: new Date().toISOString(),
    runId: bt.id,
    backtestName: bt.name,
    universe: bt.universe,
    timeframe: bt.timeframe,
    startDate: bt.startDate,
    endDate: bt.endDate,
    executionTiming: bt.executionTiming,
    strategyDsl: strategy ?? bt.parameters?.strategyDsl ?? null,
    metrics: bt.metrics,
    decisionIntelligence: bt.decisionIntelligence ?? null,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `WealthTerminal_StrategyConfig_${bt.id.slice(0, 12)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
