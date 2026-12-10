import { DataNormalizationService, formatJakartaDate } from './validation.ts';
import type { MarketDataProvider, NormalizedPriceBar, ProviderCapability, ProviderFetchResult, ProviderQuoteMeta } from './types.ts';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const YAHOO_HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'] as const;
let hostCounter = 0;

export async function yahooChartFetch(pathAndQuery: string, timeoutMs = 7000): Promise<Response> {
  const startIdx = hostCounter++ % YAHOO_HOSTS.length;
  let lastRes: Response | null = null;
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const host = YAHOO_HOSTS[(startIdx + attempt) % YAHOO_HOSTS.length];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`https://${host}${pathAndQuery}`, {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'application/json,text/plain,*/*',
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
          Referer: 'https://finance.yahoo.com/',
          Origin: 'https://finance.yahoo.com',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      lastRes = res;
      if (res.ok || (res.status !== 429 && res.status < 500)) {
        return res;
      }
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
    }
    if (attempt < 2) {
      const jitter = Math.floor(Math.random() * 200);
      await new Promise((r) => setTimeout(r, 350 * (attempt + 1) + jitter));
    }
  }

  if (lastRes) return lastRes;
  throw lastErr instanceof Error ? lastErr : new Error('Koneksi ke server data pasar tidak merespons');
}

export class YahooFinanceIDXProvider implements MarketDataProvider {
  readonly code = 'YAHOO_IDX';
  readonly name = 'Yahoo Finance IDX Feed (.JK)';
  readonly priority = 1;
  readonly capabilities: ProviderCapability[] = ['DAILY_OHLCV', 'INDICES'];

  async checkHealth(): Promise<{ healthy: boolean; latencyMs: number; message: string }> {
    const start = Date.now();
    try {
      const res = await yahooChartFetch('/v8/finance/chart/%5EJKSE?range=5d&interval=1d', 6000);
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        return { healthy: false, latencyMs, message: `HTTP ${res.status} dari Yahoo Finance` };
      }
      return { healthy: true, latencyMs, message: 'Terhubung ke Yahoo Finance Chart API' };
    } catch (err: unknown) {
      return {
        healthy: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : 'Gagal terhubung ke Yahoo Finance',
      };
    }
  }

  async fetchDailyPrices(
    symbol: string,
    yahooSymbol: string,
    range = '2y'
  ): Promise<ProviderFetchResult<NormalizedPriceBar>> {
    const fetchedAt = new Date().toISOString();
    try {
      const path = `/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=${encodeURIComponent(range)}&interval=1d`;
      const res = await yahooChartFetch(path, 10000);

      if (!res.ok) {
        return {
          ok: false,
          providerCode: this.code,
          data: [],
          fetchedAt,
          error: `Provider HTTP ${res.status} untuk ${yahooSymbol}`,
        };
      }

      const json = (await res.json()) as {
        chart?: {
          result?: Array<{
            meta?: {
              regularMarketPrice?: number;
              previousClose?: number;
              chartPreviousClose?: number;
              regularMarketTime?: number;
              regularMarketDayHigh?: number;
              regularMarketDayLow?: number;
              regularMarketVolume?: number;
            };
            timestamp?: number[];
            indicators?: {
              quote?: Array<{
                open?: Array<number | null>;
                high?: Array<number | null>;
                low?: Array<number | null>;
                close?: Array<number | null>;
                volume?: Array<number | null>;
              }>;
              adjclose?: Array<{ adjclose?: Array<number | null> }>;
            };
          }>;
          error?: { description?: string } | null;
        };
      };

      const chartResult = json.chart?.result?.[0];
      if (!chartResult || !chartResult.timestamp || !chartResult.indicators?.quote?.[0]) {
        return {
          ok: false,
          providerCode: this.code,
          data: [],
          fetchedAt,
          error: json.chart?.error?.description || `Payload kosong untuk ${yahooSymbol}`,
        };
      }

      const ts = chartResult.timestamp;
      const q = chartResult.indicators.quote[0];
      const adj = chartResult.indicators.adjclose?.[0]?.adjclose ?? [];
      const rawBars: NormalizedPriceBar[] = [];

      for (let i = 0; i < ts.length; i++) {
        const bar = DataNormalizationService.normalizeBar({
          symbol,
          timestampSec: ts[i],
          open: q.open?.[i] ?? null,
          high: q.high?.[i] ?? null,
          low: q.low?.[i] ?? null,
          close: q.close?.[i] ?? null,
          adjClose: adj[i] ?? q.close?.[i] ?? null,
          volume: q.volume?.[i] ?? 0,
          sourceProvider: this.code,
        });
        if (bar) rawBars.push(bar);
      }

      const rawMeta = chartResult.meta;
      const meta: ProviderQuoteMeta | undefined = rawMeta
        ? {
            regularMarketPrice: rawMeta.regularMarketPrice,
            previousClose: rawMeta.previousClose ?? rawMeta.chartPreviousClose,
            regularMarketTime: rawMeta.regularMarketTime,
            regularMarketDayHigh: rawMeta.regularMarketDayHigh,
            regularMarketDayLow: rawMeta.regularMarketDayLow,
            regularMarketVolume: rawMeta.regularMarketVolume,
          }
        : undefined;

      // Deduplicate by priceDate before applying live regularMarketPrice metadata (keep latest occurrence per date)
      const byDate = new Map<string, NormalizedPriceBar>();
      for (const b of rawBars) byDate.set(b.priceDate, b);
      const bars = DataNormalizationService.applyRealtimeMetaToBars(
        Array.from(byDate.values()).sort((a, b) => a.priceDate.localeCompare(b.priceDate)),
        symbol,
        meta,
        this.code
      );

      return { ok: true, providerCode: this.code, data: bars, fetchedAt, meta };
    } catch (err: unknown) {
      return {
        ok: false,
        providerCode: this.code,
        data: [],
        fetchedAt,
        error: err instanceof Error ? err.message : 'Timeout atau kesalahan jaringan',
      };
    }
  }

  async fetchAnnualFinancialStatements(
    symbol: string,
    yahooSymbol: string,
    fxUsdIdr = 15850
  ): Promise<{
    ok: boolean;
    providerCode: string;
    reportedCurrency: string;
    periods: Array<{
      fiscalYear: number;
      asOfDate: string;
      publicationDate: string;
      revenue: number;
      grossProfit: number | null;
      operatingIncome: number | null;
      pretaxIncome: number | null;
      netIncome: number;
      totalAssets: number;
      totalLiabilities: number;
      totalEquity: number;
      totalDebt: number;
      cash: number;
      cfo: number | null;
      capex: number | null;
      fcf: number | null;
      cashDividendsPaid: number | null;
      basicEps: number | null;
      dilutedShares: number | null;
    }>;
    error?: string;
  }> {
    const types = [
      'annualTotalRevenue',
      'annualOperatingRevenue',
      'annualGrossProfit',
      'annualOperatingIncome',
      'annualPretaxIncome',
      'annualNetIncome',
      'annualNetIncomeCommonStockholders',
      'annualTotalAssets',
      'annualTotalLiabilitiesNetMinorityInterest',
      'annualStockholdersEquity',
      'annualTotalEquityGrossMinorityInterest',
      'annualTotalDebt',
      'annualCashAndCashEquivalents',
      'annualCashCashEquivalentsAndShortTermInvestments',
      'annualOperatingCashFlow',
      'annualCapitalExpenditure',
      'annualFreeCashFlow',
      'annualCashDividendsPaid',
      'annualBasicEPS',
      'annualDilutedAverageShares',
    ].join(',');

    try {
      const p1 = Math.floor(new Date('2020-01-01T00:00:00Z').getTime() / 1000);
      const p2 = Math.floor(Date.now() / 1000);
      const path = `/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(
        yahooSymbol
      )}?type=${types}&period1=${p1}&period2=${p2}`;
      const res = await yahooChartFetch(path, 10000);
      if (!res.ok) {
        return {
          ok: false,
          providerCode: 'YAHOO_FUNDAMENTALS',
          reportedCurrency: 'IDR',
          periods: [],
          error: `HTTP ${res.status} dari Yahoo Fundamentals API untuk ${yahooSymbol}`,
        };
      }

      const json = (await res.json()) as {
        timeseries?: {
          result?: Array<
            {
              meta?: { symbol?: string[]; type?: string[] };
            } & Record<string, unknown>
          >;
          error?: { description?: string } | null;
        };
      };

      const seriesList = json.timeseries?.result ?? [];
      if (seriesList.length === 0) {
        return {
          ok: false,
          providerCode: 'YAHOO_FUNDAMENTALS',
          reportedCurrency: 'IDR',
          periods: [],
          error: json.timeseries?.error?.description || `Data laporan keuangan kosong untuk ${symbol}`,
        };
      }

      const byDate = new Map<
        string,
        {
          asOfDate: string;
          currency: string;
          values: Record<string, number>;
        }
      >();

      let detectedCurrency = 'IDR';
      for (const series of seriesList) {
        const key = series.meta?.type?.[0];
        if (!key) continue;
        const points = series[key];
        if (!Array.isArray(points)) continue;
        for (const pt of points) {
          if (!pt || typeof pt !== 'object') continue;
          const p = pt as {
            asOfDate?: string;
            currencyCode?: string;
            reportedValue?: { raw?: number };
          };
          const rawVal = p.reportedValue?.raw;
          if (!p.asOfDate || typeof rawVal !== 'number' || !Number.isFinite(rawVal)) continue;
          const ccy = p.currencyCode || 'IDR';
          if (ccy && ccy !== 'IDR') detectedCurrency = ccy;
          let rec = byDate.get(p.asOfDate);
          if (!rec) {
            rec = { asOfDate: p.asOfDate, currency: ccy, values: {} };
            byDate.set(p.asOfDate, rec);
          }
          rec.values[key] = rawVal;
        }
      }

      const periods = Array.from(byDate.values())
        .sort((a, b) => a.asOfDate.localeCompare(b.asOfDate))
        .slice(-4)
        .map((rec) => {
          const v = rec.values;
          const year = Number(rec.asOfDate.slice(0, 4));
          const mul = rec.currency === 'USD' ? fxUsdIdr : 1;
          const scale = (val: number | undefined): number | null =>
            typeof val === 'number' && Number.isFinite(val) ? Math.round(val * mul) : null;

          const revenue = scale(v.annualTotalRevenue ?? v.annualOperatingRevenue) ?? 0;
          const netIncome = scale(v.annualNetIncome ?? v.annualNetIncomeCommonStockholders) ?? 0;
          const totalAssets = scale(v.annualTotalAssets) ?? 0;
          const totalEquity =
            scale(v.annualStockholdersEquity ?? v.annualTotalEquityGrossMinorityInterest) ?? 0;
          const totalLiabilities =
            scale(v.annualTotalLiabilitiesNetMinorityInterest) ??
            Math.max(0, totalAssets - totalEquity);
          const totalDebt = scale(v.annualTotalDebt) ?? 0;
          const cash =
            scale(v.annualCashAndCashEquivalents ?? v.annualCashCashEquivalentsAndShortTermInvestments) ?? 0;

          const capexRaw = scale(v.annualCapitalExpenditure);
          const capexAbs = capexRaw !== null ? Math.abs(capexRaw) : null;
          let cfo = scale(v.annualOperatingCashFlow);
          let fcf = scale(v.annualFreeCashFlow);
          if (cfo === null && fcf !== null && capexAbs !== null) {
            cfo = fcf + capexAbs;
          }
          if (fcf === null && cfo !== null && capexAbs !== null) {
            fcf = cfo - capexAbs;
          }

          const grossProfit = scale(v.annualGrossProfit);
          const pretaxIncome = scale(v.annualPretaxIncome);
          const operatingIncome = scale(v.annualOperatingIncome) ?? pretaxIncome;
          const cashDividendsPaid = scale(v.annualCashDividendsPaid);
          const rawEps = v.annualBasicEPS;
          const basicEps =
            typeof rawEps === 'number' && Number.isFinite(rawEps)
              ? Number((rawEps * mul).toFixed(4))
              : null;
          const dilutedShares =
            typeof v.annualDilutedAverageShares === 'number' && Number.isFinite(v.annualDilutedAverageShares)
              ? Math.round(v.annualDilutedAverageShares)
              : null;

          return {
            fiscalYear: year,
            asOfDate: rec.asOfDate,
            publicationDate: `${year + 1}-03-28`,
            revenue,
            grossProfit,
            operatingIncome,
            pretaxIncome,
            netIncome,
            totalAssets,
            totalLiabilities,
            totalEquity,
            totalDebt,
            cash,
            cfo,
            capex: capexAbs,
            fcf,
            cashDividendsPaid: cashDividendsPaid !== null ? Math.abs(cashDividendsPaid) : null,
            basicEps,
            dilutedShares,
          };
        })
        .filter((p) => p.fiscalYear >= 2020 && (p.revenue > 0 || p.totalAssets > 0 || p.netIncome !== 0));

      if (periods.length === 0) {
        return {
          ok: false,
          providerCode: 'YAHOO_FUNDAMENTALS',
          reportedCurrency: detectedCurrency,
          periods: [],
          error: `Tidak ada laporan tahunan valid untuk ${yahooSymbol}`,
        };
      }

      return {
        ok: true,
        providerCode: 'YAHOO_FUNDAMENTALS',
        reportedCurrency: detectedCurrency,
        periods,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        providerCode: 'YAHOO_FUNDAMENTALS',
        reportedCurrency: 'IDR',
        periods: [],
        error: err instanceof Error ? err.message : 'Gagal mengambil laporan keuangan dari web',
      };
    }
  }
}

export class IDXOfficialReferenceProvider implements MarketDataProvider {
  readonly code = 'IDX_REFERENCE';
  readonly name = 'IDX/BEI Master Reference & Fundamental Registry';
  readonly priority = 2;
  readonly capabilities: ProviderCapability[] = [
    'UNIVERSE',
    'INDICES',
    'DIVIDENDS',
    'CORPORATE_ACTIONS',
    'FUNDAMENTALS',
    'PROFILES',
  ];

  async checkHealth(): Promise<{ healthy: boolean; latencyMs: number; message: string }> {
    return { healthy: true, latencyMs: 4, message: 'Katalog master emiten BEI tersedia secara lokal' };
  }

  async fetchDailyPrices(symbol: string): Promise<ProviderFetchResult<NormalizedPriceBar>> {
    return {
      ok: false,
      providerCode: this.code,
      data: [],
      fetchedAt: new Date().toISOString(),
      error: `IDX_REFERENCE hanya menyediakan master data & fundamental untuk ${symbol}; gunakan YAHOO_IDX untuk harga OHLCV harian.`,
    };
  }
}

export class FundamentalDataProvider {
  readonly code = 'IDX_DISCLOSURE_FEED';
  readonly name = 'BEI Keterbukaan Informasi & Laporan Keuangan';
  readonly capabilities: ProviderCapability[] = ['FUNDAMENTALS', 'DIVIDENDS', 'CORPORATE_ACTIONS', 'PROFILES'];
}

export class EconomicDataProvider {
  readonly code = 'BI_MACRO_FEED';
  readonly name = 'Bank Indonesia Kurs & Indikator Makro';
  readonly capabilities: ProviderCapability[] = ['MACRO_FX'];

  async fetchUsdIdrRate(): Promise<{ ok: boolean; rate: number | null; date: string; source: string; error?: string }> {
    const errors: string[] = [];

    // 1. Primary: Yahoo Finance USDIDR=X
    try {
      const res = await yahooChartFetch('/v8/finance/chart/USDIDR=X?range=5d&interval=1d', 6000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        chart?: {
          result?: Array<{
            meta?: { regularMarketPrice?: number; regularMarketTime?: number };
            timestamp?: number[];
            indicators?: { quote?: Array<{ close?: Array<number | null> }> };
          }>;
        };
      };
      const result = json.chart?.result?.[0];
      const metaPrice = result?.meta?.regularMarketPrice;
      const metaTime = result?.meta?.regularMarketTime;
      const closes = result?.indicators?.quote?.[0]?.close ?? [];
      const valid = closes.filter((v): v is number => v !== null && Number.isFinite(v));
      const latestClose = metaPrice && Number.isFinite(metaPrice) && metaPrice > 0 ? metaPrice : valid[valid.length - 1];
      if (!latestClose || !Number.isFinite(latestClose)) throw new Error('Data kurs kosong');

      const ts = result?.timestamp ?? [];
      const dateSec = metaTime && Number.isFinite(metaTime) ? metaTime : ts[ts.length - 1];
      const rateDate = dateSec ? formatJakartaDate(new Date(dateSec * 1000)) : formatJakartaDate(new Date());

      return {
        ok: true,
        rate: Number(latestClose.toFixed(2)),
        date: rateDate,
        source: 'YAHOO_FX',
      };
    } catch (err: unknown) {
      errors.push(err instanceof Error ? err.message : 'Yahoo FX timeout');
    }

    // 2. Failover A: Frankfurter (ECB Official FX API)
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5500);
      const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=IDR', {
        headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as { date?: string; rates?: { IDR?: number } };
        const rate = json.rates?.IDR;
        if (typeof rate === 'number' && Number.isFinite(rate) && rate > 1000) {
          return {
            ok: true,
            rate: Number(rate.toFixed(2)),
            date: json.date || formatJakartaDate(new Date()),
            source: 'FRANKFURTER_FX',
          };
        }
      }
    } catch (err: unknown) {
      errors.push(err instanceof Error ? err.message : 'Frankfurter FX timeout');
    }

    // 3. Failover B: Open Exchange Rates Free Endpoint
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5500);
      const res = await fetch('https://open.er-api.com/v6/latest/USD', {
        headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as { rates?: { IDR?: number } };
        const rate = json.rates?.IDR;
        if (typeof rate === 'number' && Number.isFinite(rate) && rate > 1000) {
          return {
            ok: true,
            rate: Number(rate.toFixed(2)),
            date: formatJakartaDate(new Date()),
            source: 'OPEN_ER_FX',
          };
        }
      }
    } catch (err: unknown) {
      errors.push(err instanceof Error ? err.message : 'Open ER FX timeout');
    }

    return {
      ok: false,
      rate: null,
      date: formatJakartaDate(new Date()),
      source: 'BI_MACRO_FEED',
      error: errors.join(' | ') || 'Gagal mengambil kurs USD/IDR',
    };
  }
}
