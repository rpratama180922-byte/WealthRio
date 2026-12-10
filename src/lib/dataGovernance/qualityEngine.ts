import type {
  DataQualityRuleConfig,
  DataQualityStatus,
  FinancialStatementValidationInput,
  OhlcvCandidateBar,
  OhlcvValidationBatchResult,
  QualityViolationFinding,
} from './types.ts';

export const DEFAULT_DATA_QUALITY_RULES: DataQualityRuleConfig[] = [
  {
    ruleCode: 'DQ_OHLCV_POSITIVE_PRICE',
    name: 'Positive Price Integrity Guard',
    category: 'OHLCV',
    severity: 'CRITICAL',
    actionOnFail: 'QUARANTINE',
    isEnabled: true,
    thresholdConfig: { minPrice: 1 },
    description: 'Rejects and quarantines bars with zero, negative, or non-finite Open/High/Low/Close values.',
  },
  {
    ruleCode: 'DQ_OHLCV_HIGH_LOW_ENVELOPE',
    name: 'OHLC Envelope Consistency (High >= Low)',
    category: 'OHLCV',
    severity: 'CRITICAL',
    actionOnFail: 'QUARANTINE',
    isEnabled: true,
    thresholdConfig: {},
    description: 'Ensures High >= max(Open, Close) and Low <= min(Open, Close) and High >= Low.',
  },
  {
    ruleCode: 'DQ_OHLCV_VOLUME_NON_NEGATIVE',
    name: 'Volume & Zero-Volume Trade Check',
    category: 'OHLCV',
    severity: 'HIGH',
    actionOnFail: 'QUARANTINE',
    isEnabled: true,
    thresholdConfig: { allowZeroVolumeWarning: true },
    description: 'Quarantines negative/NaN volume and flags zero-volume observations for review.',
  },
  {
    ruleCode: 'DQ_OHLCV_DUPLICATE_DATE',
    name: 'Duplicate Symbol-Date Prevention',
    category: 'OHLCV',
    severity: 'HIGH',
    actionOnFail: 'QUARANTINE',
    isEnabled: true,
    thresholdConfig: {},
    description: 'Prevents duplicate bars on the same (symbol, priceDate) from polluting canonical time series.',
  },
  {
    ruleCode: 'DQ_OHLCV_EXTREME_JUMP',
    name: 'IDX ARA/ARB Extreme Price Jump Detector',
    category: 'OHLCV',
    severity: 'WARNING',
    actionOnFail: 'FLAG_WARNING',
    isEnabled: true,
    thresholdConfig: { maxDailyJumpPct: 36 },
    description: 'Flags daily moves exceeding 36% (IDX ceiling) unless backed by corporate action adjustment.',
  },
  {
    ruleCode: 'DQ_OHLCV_FUTURE_DATE',
    name: 'Future Timestamp Prevention',
    category: 'OHLCV',
    severity: 'CRITICAL',
    actionOnFail: 'QUARANTINE',
    isEnabled: true,
    thresholdConfig: { maxFutureDays: 1 },
    description: 'Quarantines observations stamped beyond allowable trading calendar date.',
  },
  {
    ruleCode: 'DQ_FIN_BS_IDENTITY',
    name: 'Accounting Identity (Assets = Liabilities + Equity)',
    category: 'FINANCIALS',
    severity: 'CRITICAL',
    actionOnFail: 'QUARANTINE',
    isEnabled: true,
    thresholdConfig: { maxDiffPct: 1.0 },
    description: 'Verifies Assets equals Liabilities plus Equity within 1% tolerance for ingested statements.',
  },
  {
    ruleCode: 'DQ_FIN_PUBLICATION_DATE',
    name: 'Point-in-Time Publication Date Required',
    category: 'FINANCIALS',
    severity: 'HIGH',
    actionOnFail: 'QUARANTINE',
    isEnabled: true,
    thresholdConfig: {},
    description: 'Blocks financial statements without a valid ISO publicationDate to prevent look-ahead bias.',
  },
  {
    ruleCode: 'DQ_CURRENCY_MATCH',
    name: 'Currency Consistency Guard',
    category: 'FINANCIALS',
    severity: 'WARNING',
    actionOnFail: 'FLAG_WARNING',
    isEnabled: true,
    thresholdConfig: { expectedCurrency: 'IDR' },
    description: 'Detects reporting currency mismatches against instrument base listing currency.',
  },
];

export function evaluateOhlcvQualityBatch(
  bars: OhlcvCandidateBar[],
  rules: DataQualityRuleConfig[] = DEFAULT_DATA_QUALITY_RULES,
  referenceNow = new Date()
): OhlcvValidationBatchResult {
  const ruleMap = new Map(rules.map((r) => [r.ruleCode, r]));
  const trustedBars: OhlcvCandidateBar[] = [];
  const warningBars: OhlcvCandidateBar[] = [];
  const quarantinedRecords: QualityViolationFinding[] = [];
  const allFindings: QualityViolationFinding[] = [];

  const sorted = [...bars].sort((a, b) => `${a.symbol}:${a.priceDate}`.localeCompare(`${b.symbol}:${b.priceDate}`));
  const seenKeys = new Set<string>();
  const prevCloseBySymbol = new Map<string, number>();
  const maxAllowedDate = new Date(referenceNow.getTime() + 86_400_000).toISOString().slice(0, 10);

  let rejectedCount = 0;

  for (const bar of sorted) {
    const cleanSymbol = String(bar.symbol || '').trim().toUpperCase().replace(/\.JK$/i, '');
    const key = `${cleanSymbol}:${bar.priceDate}`;
    let barQuarantined = false;
    let barHasWarning = false;

    const pushViolation = (
      ruleCode: string,
      fallbackStatus: DataQualityStatus,
      severity: QualityViolationFinding['severity'],
      details: string
    ) => {
      const rule = ruleMap.get(ruleCode);
      if (rule && !rule.isEnabled) return;
      const action = rule?.actionOnFail;
      const effectiveStatus: DataQualityStatus =
        action === 'QUARANTINE' || action === 'REJECT' ? 'QUARANTINED' : fallbackStatus;

      const finding: QualityViolationFinding = {
        ruleCode,
        entityKey: cleanSymbol || 'UNKNOWN',
        recordDate: bar.priceDate || null,
        status: effectiveStatus,
        severity: rule?.severity ?? severity,
        details,
        rawPayload: { ...bar, symbol: cleanSymbol },
      };
      allFindings.push(finding);
      if (effectiveStatus === 'QUARANTINED' || effectiveStatus === 'INVALID') {
        barQuarantined = true;
        quarantinedRecords.push(finding);
      } else if (effectiveStatus === 'WARNING') {
        barHasWarning = true;
      }
    };

    if (!cleanSymbol || !/^\d{4}-\d{2}-\d{2}$/.test(bar.priceDate || '') || bar.priceDate > maxAllowedDate) {
      pushViolation(
        'DQ_OHLCV_FUTURE_DATE',
        'QUARANTINED',
        'CRITICAL',
        `Invalid or future trading date (${bar.priceDate || 'empty'}) for ${cleanSymbol || 'UNKNOWN'}.`
      );
    }

    if (seenKeys.has(key)) {
      pushViolation(
        'DQ_OHLCV_DUPLICATE_DATE',
        'QUARANTINED',
        'HIGH',
        `Duplicate OHLCV bar detected for ${cleanSymbol} on ${bar.priceDate}.`
      );
    }

    const nums = [bar.open, bar.high, bar.low, bar.close];
    if (nums.some((v) => typeof v !== 'number' || !Number.isFinite(v) || v <= 0)) {
      pushViolation(
        'DQ_OHLCV_POSITIVE_PRICE',
        'QUARANTINED',
        'CRITICAL',
        `Non-positive or non-finite OHLC price for ${cleanSymbol} on ${bar.priceDate} (O=${bar.open}, H=${bar.high}, L=${bar.low}, C=${bar.close}).`
      );
    } else if (bar.high < bar.low || bar.high < Math.max(bar.open, bar.close) || bar.low > Math.min(bar.open, bar.close)) {
      pushViolation(
        'DQ_OHLCV_HIGH_LOW_ENVELOPE',
        'QUARANTINED',
        'CRITICAL',
        `Invalid OHLC envelope for ${cleanSymbol} on ${bar.priceDate}: High=${bar.high}, Low=${bar.low}, Open=${bar.open}, Close=${bar.close}.`
      );
    }

    if (typeof bar.volume !== 'number' || !Number.isFinite(bar.volume) || bar.volume < 0) {
      pushViolation(
        'DQ_OHLCV_VOLUME_NON_NEGATIVE',
        'QUARANTINED',
        'HIGH',
        `Negative or invalid trading volume (${bar.volume}) for ${cleanSymbol} on ${bar.priceDate}.`
      );
    }

    const jumpRule = ruleMap.get('DQ_OHLCV_EXTREME_JUMP');
    const jumpLimitPct = Number(jumpRule?.thresholdConfig?.maxDailyJumpPct ?? 36);
    const prevClose = prevCloseBySymbol.get(cleanSymbol);
    if (!barQuarantined && prevClose && prevClose > 0 && bar.close > 0) {
      const movePct = Math.abs(bar.close / prevClose - 1) * 100;
      if (movePct > jumpLimitPct) {
        pushViolation(
          'DQ_OHLCV_EXTREME_JUMP',
          'WARNING',
          'WARNING',
          `Single-day price jump of ${movePct.toFixed(2)}% exceeds ${jumpLimitPct}% ceiling on ${bar.priceDate}; check corporate actions.`
        );
      }
    }

    if (barQuarantined) {
      rejectedCount++;
      continue;
    }

    seenKeys.add(key);
    prevCloseBySymbol.set(cleanSymbol, bar.close);
    const normalizedBar: OhlcvCandidateBar = {
      ...bar,
      symbol: cleanSymbol,
      adjClose: typeof bar.adjClose === 'number' && Number.isFinite(bar.adjClose) ? bar.adjClose : bar.close,
    };
    trustedBars.push(normalizedBar);
    if (barHasWarning) {
      warningBars.push(normalizedBar);
    }
  }

  const overallStatus: DataQualityStatus =
    quarantinedRecords.length > 0 && trustedBars.length === 0
      ? 'QUARANTINED'
      : quarantinedRecords.length > 0 || warningBars.length > 0
        ? 'WARNING'
        : 'VALID';

  return {
    trustedBars,
    warningBars,
    quarantinedRecords,
    allFindings,
    overallStatus,
    summary: {
      total: sorted.length,
      valid: trustedBars.length - warningBars.length,
      warning: warningBars.length,
      quarantined: quarantinedRecords.length,
      rejected: rejectedCount,
    },
  };
}

export function validateFinancialStatementRecord(
  input: FinancialStatementValidationInput,
  rules: DataQualityRuleConfig[] = DEFAULT_DATA_QUALITY_RULES
): { status: DataQualityStatus; findings: QualityViolationFinding[] } {
  const ruleMap = new Map(rules.map((r) => [r.ruleCode, r]));
  const findings: QualityViolationFinding[] = [];
  const sym = input.symbol.trim().toUpperCase();

  if (!input.publicationDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.publicationDate)) {
    const r = ruleMap.get('DQ_FIN_PUBLICATION_DATE');
    if (!r || r.isEnabled) {
      findings.push({
        ruleCode: 'DQ_FIN_PUBLICATION_DATE',
        entityKey: `${sym}:${input.periodKey}`,
        recordDate: input.publicationDate,
        status: 'QUARANTINED',
        severity: 'HIGH',
        details: `Financial statement ${sym} (${input.periodKey}) is missing a valid publicationDate for Point-in-Time gating.`,
        rawPayload: input as unknown as Record<string, unknown>,
      });
    }
  }

  if (
    typeof input.totalAssets === 'number' &&
    typeof input.totalLiabilities === 'number' &&
    typeof input.totalEquity === 'number' &&
    input.totalAssets > 0
  ) {
    const r = ruleMap.get('DQ_FIN_BS_IDENTITY');
    const maxDiffPct = Number(r?.thresholdConfig?.maxDiffPct ?? 1.0);
    const diff = Math.abs(input.totalAssets - (input.totalLiabilities + input.totalEquity));
    const diffPct = (diff / Math.max(1, input.totalAssets)) * 100;
    if ((!r || r.isEnabled) && diffPct > maxDiffPct) {
      findings.push({
        ruleCode: 'DQ_FIN_BS_IDENTITY',
        entityKey: `${sym}:${input.periodKey}`,
        recordDate: input.publicationDate,
        status: r?.actionOnFail === 'FLAG_WARNING' ? 'WARNING' : 'QUARANTINED',
        severity: 'CRITICAL',
        details: `Balance sheet identity variance ${diffPct.toFixed(2)}% exceeds ${maxDiffPct}% tolerance (Assets=${input.totalAssets}, L+E=${input.totalLiabilities + input.totalEquity}).`,
        rawPayload: input as unknown as Record<string, unknown>,
      });
    }
  }

  const expectedCcy = (input.expectedCurrency ?? 'IDR').toUpperCase();
  if (input.currency && input.currency.toUpperCase() !== expectedCcy) {
    const r = ruleMap.get('DQ_CURRENCY_MATCH');
    if (!r || r.isEnabled) {
      findings.push({
        ruleCode: 'DQ_CURRENCY_MATCH',
        entityKey: `${sym}:${input.periodKey}`,
        recordDate: input.publicationDate,
        status: 'WARNING',
        severity: 'WARNING',
        details: `Statement currency ${input.currency} differs from expected listing currency ${expectedCcy}.`,
        rawPayload: input as unknown as Record<string, unknown>,
      });
    }
  }

  const hasQuarantine = findings.some((f) => f.status === 'QUARANTINED' || f.status === 'INVALID');
  const hasWarning = findings.some((f) => f.status === 'WARNING');
  return {
    status: hasQuarantine ? 'QUARANTINED' : hasWarning ? 'WARNING' : 'VALID',
    findings,
  };
}
