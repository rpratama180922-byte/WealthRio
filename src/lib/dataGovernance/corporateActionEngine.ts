import type { AdjustedOhlcvBar, CorporateActionEventInput } from './types.ts';

export interface ComputedAdjustmentStep {
  symbol: string;
  actionType: CorporateActionEventInput['actionType'];
  effectiveDate: string;
  exDate: string;
  ratioFactor: number;
  singleEventFactor: number;
  formulaNotes: string;
}

/**
 * Computes the single-event backward price adjustment multiplier applied to bars strictly BEFORE exDate/effectiveDate.
 * Volume adjustment multiplier is the inverse (1 / priceFactor) for split/bonus share count dilution events.
 */
export function computeCorporateActionFactor(event: CorporateActionEventInput): ComputedAdjustmentStep {
  const sym = event.symbol.trim().toUpperCase().replace(/\.JK$/i, '');
  const exDate = event.exDate || event.effectiveDate;
  const num = Number(event.ratioNumerator ?? 1);
  const den = Number(event.ratioDenominator ?? 1);

  if (event.actionType === 'STOCK_SPLIT') {
    const safeNew = num > 0 ? num : 1;
    const safeOld = den > 0 ? den : 1;
    const factor = Number((safeOld / safeNew).toFixed(8));
    return {
      symbol: sym,
      actionType: event.actionType,
      effectiveDate: event.effectiveDate,
      exDate,
      ratioFactor: Number((safeNew / safeOld).toFixed(8)),
      singleEventFactor: factor,
      formulaNotes: `Stock Split ${safeOld}:${safeNew} -> historical price factor = ${safeOld}/${safeNew} = ${factor.toFixed(6)}`,
    };
  }

  if (event.actionType === 'REVERSE_SPLIT') {
    const safeNew = num > 0 ? num : 1;
    const safeOld = den > 0 ? den : 1;
    const factor = Number((safeOld / safeNew).toFixed(8));
    return {
      symbol: sym,
      actionType: event.actionType,
      effectiveDate: event.effectiveDate,
      exDate,
      ratioFactor: Number((safeNew / safeOld).toFixed(8)),
      singleEventFactor: factor,
      formulaNotes: `Reverse Split ${safeOld}:${safeNew} -> historical price factor = ${safeOld}/${safeNew} = ${factor.toFixed(6)}`,
    };
  }

  if (event.actionType === 'STOCK_DIVIDEND' || event.actionType === 'BONUS_SHARES') {
    const bonus = Math.max(0, num);
    const base = den > 0 ? den : 1;
    const factor = Number((base / (base + bonus)).toFixed(8));
    return {
      symbol: sym,
      actionType: event.actionType,
      effectiveDate: event.effectiveDate,
      exDate,
      ratioFactor: Number(((base + bonus) / base).toFixed(8)),
      singleEventFactor: factor,
      formulaNotes: `${event.actionType} ${bonus} per ${base} shares -> factor = ${base}/(${base}+${bonus}) = ${factor.toFixed(6)}`,
    };
  }

  if (event.actionType === 'CASH_DIVIDEND') {
    const dps = Math.max(0, Number(event.cashAmountPerShare ?? 0));
    const refClose = Number(event.referenceClosePrice ?? 0);
    const factor =
      refClose > 0 && dps > 0 && dps < refClose
        ? Number(((refClose - dps) / refClose).toFixed(8))
        : 1;
    return {
      symbol: sym,
      actionType: event.actionType,
      effectiveDate: event.effectiveDate,
      exDate,
      ratioFactor: dps,
      singleEventFactor: factor,
      formulaNotes:
        refClose > 0
          ? `Cash Dividend IDR ${dps} vs cum close IDR ${refClose} -> total-return factor = (${refClose}-${dps})/${refClose} = ${factor.toFixed(6)}`
          : `Cash Dividend IDR ${dps} (missing cum close reference -> factor 1.000000)`,
    };
  }

  // RIGHTS_ISSUE (TERP formula)
  const oldShares = den > 0 ? den : 1;
  const newRights = Math.max(0, num);
  const cumPrice = Number(event.referenceClosePrice ?? 0);
  const exPrice = Number(event.exercisePrice ?? cumPrice);
  if (cumPrice > 0 && oldShares + newRights > 0) {
    const terp = (oldShares * cumPrice + newRights * exPrice) / (oldShares + newRights);
    const factor = Number(Math.min(1, terp / cumPrice).toFixed(8));
    return {
      symbol: sym,
      actionType: event.actionType,
      effectiveDate: event.effectiveDate,
      exDate,
      ratioFactor: Number((newRights / oldShares).toFixed(8)),
      singleEventFactor: factor,
      formulaNotes: `Rights Issue ${oldShares}:${newRights} @ ${exPrice}, TERP=${terp.toFixed(2)} -> factor = TERP/${cumPrice} = ${factor.toFixed(6)}`,
    };
  }

  return {
    symbol: sym,
    actionType: event.actionType,
    effectiveDate: event.effectiveDate,
    exDate,
    ratioFactor: 1,
    singleEventFactor: 1,
    formulaNotes: 'Insufficient price context for Rights Issue factor; preserved raw series (1.000000)',
  };
}

/**
 * Applies a set of corporate action events deterministically to raw daily OHLCV bars,
 * preserving raw values and outputting split/dividend adjusted OHLCV + cumulative adjustment factor.
 */
export function applyCorporateActionAdjustments(
  rawBars: Array<{
    symbol: string;
    priceDate: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  }>,
  events: CorporateActionEventInput[]
): {
  adjustedBars: AdjustedOhlcvBar[];
  computedSteps: ComputedAdjustmentStep[];
} {
  const sortedBars = [...rawBars].sort((a, b) => a.priceDate.localeCompare(b.priceDate));
  const sortedEvents = [...events].sort((a, b) =>
    (a.exDate || a.effectiveDate).localeCompare(b.exDate || b.effectiveDate)
  );

  // Fill referenceClosePrice from last bar strictly before event exDate if omitted
  const computedSteps = sortedEvents.map((ev) => {
    const exDate = ev.exDate || ev.effectiveDate;
    let refClose = ev.referenceClosePrice;
    if (!refClose || refClose <= 0) {
      const priorBars = sortedBars.filter((b) => b.priceDate < exDate);
      refClose = priorBars.length > 0 ? priorBars[priorBars.length - 1].close : undefined;
    }
    return computeCorporateActionFactor({ ...ev, referenceClosePrice: refClose });
  });

  const adjustedBars: AdjustedOhlcvBar[] = sortedBars.map((bar) => {
    let cumFactor = 1;
    let volFactor = 1;
    const appliedEvents: string[] = [];

    for (const step of computedSteps) {
      if (bar.priceDate < step.exDate) {
        cumFactor *= step.singleEventFactor;
        if (
          step.actionType === 'STOCK_SPLIT' ||
          step.actionType === 'REVERSE_SPLIT' ||
          step.actionType === 'STOCK_DIVIDEND' ||
          step.actionType === 'BONUS_SHARES'
        ) {
          if (step.singleEventFactor > 0) {
            volFactor *= 1 / step.singleEventFactor;
          }
        }
        appliedEvents.push(`${step.actionType}@${step.exDate}`);
      }
    }

    const roundedFactor = Number(cumFactor.toFixed(8));
    return {
      symbol: bar.symbol.trim().toUpperCase().replace(/\.JK$/i, ''),
      priceDate: bar.priceDate,
      rawOpen: Number(bar.open.toFixed(4)),
      rawHigh: Number(bar.high.toFixed(4)),
      rawLow: Number(bar.low.toFixed(4)),
      rawClose: Number(bar.close.toFixed(4)),
      rawVolume: Math.round(bar.volume),
      adjustedOpen: Number((bar.open * roundedFactor).toFixed(4)),
      adjustedHigh: Number((bar.high * roundedFactor).toFixed(4)),
      adjustedLow: Number((bar.low * roundedFactor).toFixed(4)),
      adjustedClose: Number((bar.close * roundedFactor).toFixed(4)),
      adjustedVolume: Math.round(bar.volume * volFactor),
      cumulativeFactor: roundedFactor,
      appliedEvents,
    };
  });

  return { adjustedBars, computedSteps };
}
