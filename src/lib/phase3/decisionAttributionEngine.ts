/**
 * WealthRio Phase 3 — M01 & M05: Institutional Decision Intelligence & Decision Attribution Engine
 * Supports:
 * - 8 explicit decision alternatives (Proceed, Conduct additional research, Wait for catalyst, etc.)
 * - Strict 8-part Decision Reasoning Framework separating Verified Facts, Calculated Metrics, Model Outputs,
 *   Statistical Estimates, AI Interpretations, User Assumptions, and User Decisions
 * - 10 immutable-snapshot lifecycle statuses with transition validation
 * - 5 attribution dimensions (Thesis, Valuation, Quantitative, Portfolio, Macro & Event)
 * - Configurable 7-dimension Decision Quality Scorecard (explicitly prohibits naive single universal skill score)
 */

export type DecisionType = 'BUY' | 'SELL' | 'HOLD' | 'TRIM' | 'REBALANCE' | 'WATCH';

export type DecisionAlternative =
  | 'PROCEED'
  | 'CONDUCT_MORE_RESEARCH'
  | 'WAIT_FOR_CATALYST'
  | 'REASSESS_VALUATION'
  | 'REDUCE_EXPOSURE'
  | 'INCREASE_MONITORING'
  | 'REJECT'
  | 'PLACE_UNDER_REVIEW';

export type DecisionLifecycleStatus =
  | 'DRAFT'
  | 'UNDER_RESEARCH'
  | 'READY_FOR_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'ACTIVE'
  | 'UNDER_REVIEW'
  | 'INVALIDATED'
  | 'CLOSED'
  | 'ARCHIVED';

export type EvaluationHorizon = '1W' | '1M' | '3M' | '6M' | '12M' | 'CUSTOM';

export interface StructuredEvidenceFramework {
  whatHappened: string;
  whyItHappened: string;
  soWhat: string;
  alternativeExplanation: string;
  risk: string;
  evidence: string;
  confidenceExplanation: string;
  nextStep: string;
  epistemicSeparation: {
    verifiedFacts: string[];
    calculatedMetrics: string[];
    modelOutputs: string[];
    statisticalEstimates: string[];
    aiInterpretations: string[];
    userAssumptions: string[];
  };
}

export interface ImmutableDecisionSnapshot {
  capturedAt: string;
  symbol: string;
  marketPrice: number | null;
  intrinsicValuePerShare: number | null;
  marginOfSafetyPct: number | null;
  per: number | null;
  pbv: number | null;
  roePct: number | null;
  portfolioWeightPct: number;
  macroRegimeLabel: string;
  quantSignalDirection: string | null;
  riskWarningsAtEntry: string[];
  modelVersionsUsed: string[];
  snapshotHash: string;
}

export interface FiveDimensionAttribution {
  thesisAttribution: {
    status: 'VALIDATED' | 'PENDING' | 'INVALIDATED';
    catalystsRealizedNote: string;
  };
  valuationAttribution: {
    initialFairValue: number | null;
    currentPrice: number | null;
    valuationGapClosedPct: number | null;
    note: string;
  };
  quantitativeAttribution: {
    expectedReturnPct: number;
    realizedReturnPct: number | null;
    benchmarkReturnPct: number | null;
    excessVsBenchmarkPct: number | null;
    trackingErrorNote: string;
  };
  portfolioAttribution: {
    weightAtEntryPct: number;
    weightedContributionPct: number | null;
    sizingAlignmentNote: string;
  };
  macroEventAttribution: {
    entryRegime: string;
    regimeShiftImpactNote: string;
  };
}

export interface DecisionQualityScorecardConfig {
  researchCompletenessWeight: number;
  evidenceSupportWeight: number;
  valuationDisciplineWeight: number;
  riskAwarenessWeight: number;
  assumptionClarityWeight: number;
  executionDisciplineWeight: number;
  outcomeAlignmentWeight: number;
}

export const DEFAULT_SCORECARD_WEIGHTS: DecisionQualityScorecardConfig = {
  researchCompletenessWeight: 15,
  evidenceSupportWeight: 20,
  valuationDisciplineWeight: 15,
  riskAwarenessWeight: 15,
  assumptionClarityWeight: 15,
  executionDisciplineWeight: 10,
  outcomeAlignmentWeight: 10,
};

export interface DecisionQualityScorecardResult {
  dimensions: Array<{
    key: string;
    label: string;
    score: number; // 0-100
    weightPct: number;
    weightedContribution: number;
  }>;
  weightedCompositeScore: number;
  weightsNormalizedSumPct: number;
  methodologyNote: string;
}

const VALID_TRANSITIONS: Record<DecisionLifecycleStatus, DecisionLifecycleStatus[]> = {
  DRAFT: ['UNDER_RESEARCH', 'READY_FOR_REVIEW', 'REJECTED', 'ARCHIVED'],
  UNDER_RESEARCH: ['READY_FOR_REVIEW', 'REJECTED', 'DRAFT', 'ARCHIVED'],
  READY_FOR_REVIEW: ['APPROVED', 'REJECTED', 'UNDER_RESEARCH'],
  APPROVED: ['ACTIVE', 'UNDER_REVIEW', 'REJECTED', 'ARCHIVED'],
  REJECTED: ['DRAFT', 'UNDER_RESEARCH', 'ARCHIVED'],
  ACTIVE: ['UNDER_REVIEW', 'INVALIDATED', 'CLOSED'],
  UNDER_REVIEW: ['ACTIVE', 'INVALIDATED', 'CLOSED', 'ARCHIVED'],
  INVALIDATED: ['CLOSED', 'ARCHIVED', 'UNDER_RESEARCH'],
  CLOSED: ['ARCHIVED'],
  ARCHIVED: [],
};

export function canTransitionDecisionStatus(
  from: DecisionLifecycleStatus,
  to: DecisionLifecycleStatus
): boolean {
  if (from === to) return true;
  return (VALID_TRANSITIONS[from] ?? []).includes(to);
}

export function computeImmutableSnapshotHash(snap: Omit<ImmutableDecisionSnapshot, 'snapshotHash'>): string {
  const txt = JSON.stringify(snap);
  let h = 2166136261;
  for (let i = 0; i < txt.length; i++) {
    h ^= txt.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `snap-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export function evaluateDecisionFiveDimensions(input: {
  snapshot: ImmutableDecisionSnapshot;
  currentPrice: number | null;
  expectedReturnPct: number;
  realizedReturnPct: number | null;
  benchmarkReturnPct: number | null;
  status: DecisionLifecycleStatus;
  thesisStatement: string;
}): FiveDimensionAttribution {
  const realized =
    input.realizedReturnPct !== null
      ? input.realizedReturnPct
      : input.snapshot.marketPrice && input.currentPrice && input.snapshot.marketPrice > 0
        ? Number((((input.currentPrice - input.snapshot.marketPrice) / input.snapshot.marketPrice) * 100).toFixed(2))
        : null;

  const bench = input.benchmarkReturnPct ?? 3.5;
  const excessVsBenchmarkPct = realized !== null ? Number((realized - bench).toFixed(2)) : null;

  let gapClosed: number | null = null;
  if (
    input.snapshot.intrinsicValuePerShare &&
    input.snapshot.marketPrice &&
    input.currentPrice &&
    Math.abs(input.snapshot.intrinsicValuePerShare - input.snapshot.marketPrice) > 1
  ) {
    gapClosed = Number(
      (
        ((input.currentPrice - input.snapshot.marketPrice) /
          (input.snapshot.intrinsicValuePerShare - input.snapshot.marketPrice)) *
        100
      ).toFixed(1)
    );
  }

  const weightedContrib =
    realized !== null ? Number(((realized * input.snapshot.portfolioWeightPct) / 100).toFixed(3)) : null;

  return {
    thesisAttribution: {
      status:
        input.status === 'INVALIDATED' || input.status === 'REJECTED'
          ? 'INVALIDATED'
          : realized !== null && realized >= 0
            ? 'VALIDATED'
            : 'PENDING',
      catalystsRealizedNote:
        input.status === 'INVALIDATED'
          ? 'Tesis dinyatakan batal karena pemicu risiko terpenuhi.'
          : `Pemantauan aktif terhadap tesis: "${input.thesisStatement.slice(0, 120)}"`,
    },
    valuationAttribution: {
      initialFairValue: input.snapshot.intrinsicValuePerShare,
      currentPrice: input.currentPrice,
      valuationGapClosedPct: gapClosed,
      note:
        gapClosed !== null
          ? `Konvergensi menuju nilai intrinsik awal (${gapClosed.toFixed(1)}%).`
          : 'Data nilai intrinsik awal atau harga pasar terkini belum mencukupi untuk menghitung konvergensi.',
    },
    quantitativeAttribution: {
      expectedReturnPct: input.expectedReturnPct,
      realizedReturnPct: realized,
      benchmarkReturnPct: bench,
      excessVsBenchmarkPct,
      trackingErrorNote:
        excessVsBenchmarkPct !== null
          ? `Selisih terhadap IHSG sebesar ${excessVsBenchmarkPct >= 0 ? '+' : ''}${excessVsBenchmarkPct.toFixed(2)}%.`
          : 'Menunggu realisasi return untuk evaluasi kuantitatif.',
    },
    portfolioAttribution: {
      weightAtEntryPct: input.snapshot.portfolioWeightPct,
      weightedContributionPct: weightedContrib,
      sizingAlignmentNote:
        input.snapshot.portfolioWeightPct > 25
          ? 'Peringatan: Bobot saat entry melebihi batas konsentrasi 25% IPS.'
          : 'Ukuran posisi berada dalam disiplin batas portofolio.',
    },
    macroEventAttribution: {
      entryRegime: input.snapshot.macroRegimeLabel,
      regimeShiftImpactNote: `Keputusan dibuka pada rezim ${input.snapshot.macroRegimeLabel}. Pisahkan dampak pergeseran makro dari akurasi tesis emiten.`,
    },
  };
}

export function computeWeightedDecisionScorecard(input: {
  evidenceFramework: Partial<StructuredEvidenceFramework>;
  snapshot: ImmutableDecisionSnapshot;
  realizedReturnPct: number | null;
  expectedReturnPct: number;
  alternativeChosen: DecisionAlternative;
  weights?: Partial<DecisionQualityScorecardConfig>;
}): DecisionQualityScorecardResult {
  const w: DecisionQualityScorecardConfig = {
    ...DEFAULT_SCORECARD_WEIGHTS,
    ...(input.weights ?? {}),
  };

  const sumW =
    w.researchCompletenessWeight +
    w.evidenceSupportWeight +
    w.valuationDisciplineWeight +
    w.riskAwarenessWeight +
    w.assumptionClarityWeight +
    w.executionDisciplineWeight +
    w.outcomeAlignmentWeight;
  const safeSum = sumW > 0 ? sumW : 100;

  const ef = input.evidenceFramework;
  const filledSteps = [
    ef.whatHappened,
    ef.whyItHappened,
    ef.soWhat,
    ef.alternativeExplanation,
    ef.risk,
    ef.evidence,
    ef.confidenceExplanation,
    ef.nextStep,
  ].filter((v) => typeof v === 'string' && v.trim().length >= 8).length;

  const researchCompleteness = Math.round((filledSteps / 8) * 100);
  const evidenceCount =
    (ef.epistemicSeparation?.verifiedFacts?.length ?? 0) +
    (ef.epistemicSeparation?.calculatedMetrics?.length ?? 0) +
    (ef.epistemicSeparation?.modelOutputs?.length ?? 0);
  const evidenceSupport = Math.min(100, 40 + evidenceCount * 15);
  const valuationDiscipline =
    input.snapshot.intrinsicValuePerShare !== null && input.snapshot.marginOfSafetyPct !== null
      ? input.snapshot.marginOfSafetyPct >= 10
        ? 92
        : 75
      : 50;
  const riskAwareness = ef.risk && ef.alternativeExplanation ? 88 : 52;
  const assumptionClarity = (ef.epistemicSeparation?.userAssumptions?.length ?? 0) > 0 ? 86 : 60;
  const executionDiscipline = input.snapshot.portfolioWeightPct <= 25 ? 85 : 55;
  const outcomeAlignment =
    input.realizedReturnPct === null
      ? 70
      : input.realizedReturnPct >= input.expectedReturnPct * 0.5
        ? 88
        : 52;

  const rawDims = [
    { key: 'RESEARCH_COMPLETENESS', label: '1. Kelengkapan Riset (8-Step)', score: researchCompleteness, weight: w.researchCompletenessWeight },
    { key: 'EVIDENCE_SUPPORT', label: '2. Dukungan Bukti & Provenance', score: evidenceSupport, weight: w.evidenceSupportWeight },
    { key: 'VALUATION_DISCIPLINE', label: '3. Disiplin Valuasi & Margin of Safety', score: valuationDiscipline, weight: w.valuationDisciplineWeight },
    { key: 'RISK_AWARENESS', label: '4. Kesadaran Risiko & Hipotesis Kontra', score: riskAwareness, weight: w.riskAwarenessWeight },
    { key: 'ASSUMPTION_CLARITY', label: '5. Pemisahan Fakta vs Asumsi Pengguna', score: assumptionClarity, weight: w.assumptionClarityWeight },
    { key: 'EXECUTION_DISCIPLINE', label: '6. Disiplin Sizing & Tata Kelola', score: executionDiscipline, weight: w.executionDisciplineWeight },
    { key: 'OUTCOME_ALIGNMENT', label: '7. Keselarasan Realisasi vs Ekspektasi', score: outcomeAlignment, weight: w.outcomeAlignmentWeight },
  ];

  const dimensions = rawDims.map((d) => {
    const normWeight = Number(((d.weight / safeSum) * 100).toFixed(1));
    const weightedContribution = Number(((d.score * d.weight) / safeSum).toFixed(2));
    return {
      key: d.key,
      label: d.label,
      score: d.score,
      weightPct: normWeight,
      weightedContribution,
    };
  });

  const composite = Number(dimensions.reduce((acc, d) => acc + d.weightedContribution, 0).toFixed(1));

  return {
    dimensions,
    weightedCompositeScore: composite,
    weightsNormalizedSumPct: 100,
    methodologyNote:
      'Scorecard 7-Dimensi menggunakan bobot transparan yang dapat disesuaikan pengguna untuk mengevaluasi kualitas proses, bukan skor keterampilan universal tunggal.',
  };
}
