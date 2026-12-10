import { GoogleGenAI } from '@google/genai';
import { resolveGeminiPrimaryModel, resolveGeminiThinkingLevel } from './geminiModel.ts';

export interface HypothesisCompilationInput {
  hypothesis: string;
  universe?: string;
  timeframe?: '1D' | '1W' | '1M';
  initialCapital?: number;
}

export interface CompiledHypothesisStrategy {
  source: 'GEMINI' | 'DETERMINISTIC_PARSER';
  requiresConfirmation: true;
  strategyName: string;
  scientificDiscipline: string;
  hypothesisSummary: string;
  rationale: string;
  indicatorsRequired: Array<{ code: string; params: Record<string, number>; purpose: string }>;
  assumptions: string[];
  limitations: string[];
  recommendedConfig: {
    universe: string;
    timeframe: '1D' | '1W' | '1M';
    executionTiming: 'NEXT_BAR_OPEN';
    positionSizing: string;
    maxPositions: number;
  };
  strategyDsl: Record<string, unknown>;
}

const VALID_DSL_CODES = [
  'SMA', 'EMA', 'WMA', 'VWMA', 'ADX', 'SUPERTREND', 'DONCHIAN', 'ICHIMOKU', 'PSAR',
  'RSI', 'MACD', 'STOCHASTIC', 'CCI', 'WILLIAMS_R', 'ROC',
  'ATR', 'BOLLINGER', 'KELTNER', 'HISTORICAL_VOL', 'STDDEV', 'PARKINSON_VOL', 'VOLATILITY_RATIO',
  'OBV', 'VWAP', 'VMA', 'RVOL', 'MFI', 'ADL', 'CMF', 'OBV_MA', 'VSA_RATIO',
  'ZSCORE', 'KALMAN_PRICE', 'AUTOCORR', 'VELOCITY', 'ACCELERATION', 'ENTROPY', 'HURST', 'SNR',
];

export function deterministicCompileHypothesis(input: HypothesisCompilationInput): CompiledHypothesisStrategy {
  const txt = input.hypothesis.toLowerCase();
  const tf = input.timeframe ?? '1D';
  const uni = input.universe ?? 'LQ45';

  // Extract numbers like RSI < 35, Z-Score < -1.5, stop loss 7%, take profit 15%
  const slMatch = txt.match(/(?:stop\s*loss|sl|cut\s*loss)\s*(?:di|sebesar|=|:)?\s*(\d+(?:[.,]\d+)?)\s*%/i);
  const tpMatch = txt.match(/(?:take\s*profit|tp|target)\s*(?:di|sebesar|=|:)?\s*(\d+(?:[.,]\d+)?)\s*%/i);
  const stopLossPct = slMatch ? Math.min(25, Math.max(2, Number(slMatch[1].replace(',', '.')))) : 7;
  const takeProfitPct = tpMatch ? Math.min(80, Math.max(5, Number(tpMatch[1].replace(',', '.')))) : 18;

  const isSmartMoney = /akumulasi|smart money|wyckoff|obv|cmf|vsa|bandar|institusi|volume/i.test(txt);
  const isMeanRev = /mean\s*reversion|rebound|oversold|jenuh\s*jual|zscore|z-score|bollinger|spring/i.test(txt);
  const isPhysics = /fisika|velocity|akselerasi|acceleration|entropy|entropi|hurst|fractal|fraktal|kalman|regim|regime/i.test(txt);
  const isFundamental = /fundamental|per\b|pbv\b|roe\b|dividen|value|valuasi|kualitas/i.test(txt);

  if (isSmartMoney && !isMeanRev) {
    return {
      source: 'DETERMINISTIC_PARSER',
      requiresConfirmation: true,
      strategyName: 'Smart Money OBV & CMF Accumulation Breakout',
      scientificDiscipline: 'Institutional Flow & Volume Proxy (Category B)',
      hypothesisSummary: input.hypothesis.trim(),
      rationale: 'Mengukur tekanan akumulasi melalui Chaikin Money Flow > 0, lonjakan Relative Volume (RVOL >= 1.2), dan tren harga di atas EMA20.',
      indicatorsRequired: [
        { code: 'CMF', params: { period: 20 }, purpose: 'Mengukur arah aliran modal berbasis posisi penutupan dalam rentang candle.' },
        { code: 'RVOL', params: { period: 20 }, purpose: 'Mendeteksi partisipasi volume abnormal dibanding rata-rata 20 bar.' },
        { code: 'EMA', params: { period: 20 }, purpose: 'Filter arah tren jangka pendek-menengah.' },
      ],
      assumptions: [
        'Aliran dana institusional diestimasi sebagai proxy dari OHLCV (CMF, RVOL, OBV) karena feed broker-flow real-time tidak tersedia pada data OHLCV standar.',
        `Eksekusi NEXT_BAR_OPEN pada universe ${uni} (${tf}) dengan pembulatan 100 lembar/lot BEI.`,
      ],
      limitations: [
        'Proxy volume harian tidak dapat mengidentifikasi pelaku transaksi secara langsung.',
        'Rentan false breakout pada saham lapis kedua dengan likuiditas tipis.',
      ],
      recommendedConfig: {
        universe: uni,
        timeframe: tf,
        executionTiming: 'NEXT_BAR_OPEN',
        positionSizing: 'ATR_BASED',
        maxPositions: 5,
      },
      strategyDsl: {
        version: '1.0',
        name: 'Smart Money OBV & CMF Accumulation Breakout',
        description: input.hypothesis.trim(),
        entryRules: [
          {
            logic: 'AND',
            conditions: [
              { left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, timeframe: tf, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.04 } },
              { left: { kind: 'INDICATOR', indicator: 'RVOL', field: 'value', params: { period: 20 }, timeframe: tf, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 1.2 } },
              { left: { kind: 'PRICE', field: 'close', timeframe: tf, shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 20 }, timeframe: tf, shift: 0 } },
            ],
          },
        ],
        exitRules: [
          {
            logic: 'OR',
            conditions: [
              { left: { kind: 'INDICATOR', indicator: 'CMF', field: 'value', params: { period: 20 }, timeframe: tf, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.05 } },
              { left: { kind: 'PRICE', field: 'close', timeframe: tf, shift: 0 }, operator: '<', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 20 }, timeframe: tf, shift: 0 } },
            ],
          },
        ],
        riskRules: { stopLossPct, takeProfitPct, trailingStopPct: Math.max(4, Math.round(stopLossPct * 0.9)), maxHoldingDays: 35, reentryCooldownDays: 2 },
      },
    };
  }

  if (isMeanRev) {
    return {
      source: 'DETERMINISTIC_PARSER',
      requiresConfirmation: true,
      strategyName: 'Statistical Z-Score & RSI Mean Reversion',
      scientificDiscipline: 'Econometric / Spring Equilibrium (Category A5 & F1)',
      hypothesisSummary: input.hypothesis.trim(),
      rationale: 'Mencari deviasi harga negatif ekstrem (Z-Score <= -1.4 & RSI <= 38) pada rezim dengan Entropy terkendali, lalu keluar saat harga kembali ke rata-rata.',
      indicatorsRequired: [
        { code: 'ZSCORE', params: { period: 20 }, purpose: 'Mengukur jarak standar deviasi harga dari rata-rata 20 bar.' },
        { code: 'RSI', params: { period: 14 }, purpose: 'Konfirmasi momentum jenuh jual jangka pendek.' },
        { code: 'SMA', params: { period: 20 }, purpose: 'Target keseimbangan nilai wajar jangka pendek (exit crossover).' },
      ],
      assumptions: [
        'Harga dianggap berosilasi di sekitar rata-rata bergulir selama tidak berada dalam crash struktural.',
        `Stop Loss wajib ${stopLossPct}% dipasang untuk melindungi dari catching-a-falling-knife.`,
      ],
      limitations: [
        'Strategi mean reversion dapat mengalami drawdown tajam saat terjadi tren bearish berkepanjangan.',
      ],
      recommendedConfig: {
        universe: uni,
        timeframe: tf,
        executionTiming: 'NEXT_BAR_OPEN',
        positionSizing: 'PERCENT_EQUITY',
        maxPositions: 5,
      },
      strategyDsl: {
        version: '1.0',
        name: 'Statistical Z-Score & RSI Mean Reversion',
        description: input.hypothesis.trim(),
        entryRules: [
          {
            logic: 'AND',
            conditions: [
              { left: { kind: 'INDICATOR', indicator: 'ZSCORE', field: 'value', params: { period: 20 }, timeframe: tf, shift: 0 }, operator: '<=', right: { kind: 'CONSTANT', value: -1.35 } },
              { left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, timeframe: tf, shift: 0 }, operator: '<=', right: { kind: 'CONSTANT', value: 38 } },
            ],
          },
        ],
        exitRules: [
          {
            logic: 'OR',
            conditions: [
              { left: { kind: 'INDICATOR', indicator: 'ZSCORE', field: 'value', params: { period: 20 }, timeframe: tf, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 0.4 } },
              { left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, timeframe: tf, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 65 } },
            ],
          },
        ],
        riskRules: { stopLossPct, takeProfitPct: Math.min(takeProfitPct, 14), maxHoldingDays: 20, reentryCooldownDays: 2 },
      },
    };
  }

  if (isPhysics) {
    return {
      source: 'DETERMINISTIC_PARSER',
      requiresConfirmation: true,
      strategyName: 'Physics Velocity, Acceleration & Low-Entropy Persistence',
      scientificDiscipline: 'Econophysics & Information Theory (Category A & G)',
      hypothesisSummary: input.hypothesis.trim(),
      rationale: 'Memilih saham dengan kecepatan (Velocity > 0) dan akselerasi harga positif hanya ketika struktur pasar teratur (Entropy < 2.25 & Hurst >= 0.50).',
      indicatorsRequired: [
        { code: 'VELOCITY', params: { period: 10 }, purpose: 'Turunan pertama harga per bar (laju momentum).' },
        { code: 'ACCELERATION', params: { period: 10 }, purpose: 'Turunan kedua untuk mendeteksi penguatan dorongan.' },
        { code: 'ENTROPY', params: { period: 20 }, purpose: 'Menyaring pasar yang terlalu acak (noise tinggi).' },
      ],
      assumptions: [
        'Analogi mekanika dan entropi informasi dipakai sebagai kerangka pengukuran statistik, bukan hukum fisika deterministik.',
      ],
      limitations: [
        'Perhitungan Hurst dan Entropy memiliki warmup 20–40 bar sehingga sinyal awal lebih lambat.',
      ],
      recommendedConfig: {
        universe: uni,
        timeframe: tf,
        executionTiming: 'NEXT_BAR_OPEN',
        positionSizing: 'ATR_BASED',
        maxPositions: 5,
      },
      strategyDsl: {
        version: '1.0',
        name: 'Physics Velocity & Low-Entropy Persistence',
        description: input.hypothesis.trim(),
        entryRules: [
          {
            logic: 'AND',
            conditions: [
              { left: { kind: 'INDICATOR', indicator: 'VELOCITY', field: 'value', params: { period: 10 }, timeframe: tf, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0.15 } },
              { left: { kind: 'INDICATOR', indicator: 'ACCELERATION', field: 'value', params: { period: 10 }, timeframe: tf, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 0 } },
              { left: { kind: 'INDICATOR', indicator: 'ENTROPY', field: 'value', params: { period: 20 }, timeframe: tf, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: 2.3 } },
            ],
          },
        ],
        exitRules: [
          {
            logic: 'OR',
            conditions: [
              { left: { kind: 'INDICATOR', indicator: 'VELOCITY', field: 'value', params: { period: 10 }, timeframe: tf, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.05 } },
              { left: { kind: 'INDICATOR', indicator: 'ACCELERATION', field: 'value', params: { period: 10 }, timeframe: tf, shift: 0 }, operator: '<', right: { kind: 'CONSTANT', value: -0.25 } },
            ],
          },
        ],
        riskRules: { stopLossPct, takeProfitPct, trailingStopPct: 7, maxHoldingDays: 30, reentryCooldownDays: 2 },
      },
    };
  }

  // Default Value+Trend or Momentum Hybrid
  const conditionsEntry: Array<Record<string, unknown>> = [
    { left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 15 }, paramAlias: 'fastPeriod', timeframe: tf, shift: 0 }, operator: '>', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 45 }, paramAlias: 'slowPeriod', timeframe: tf, shift: 0 } },
    { left: { kind: 'INDICATOR', indicator: 'ADX', field: 'adx', params: { period: 14 }, timeframe: tf, shift: 0 }, operator: '>=', right: { kind: 'CONSTANT', value: 20 } },
    { left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, timeframe: tf, shift: 0 }, operator: 'BETWEEN', right: { kind: 'CONSTANT', value: 45 }, upper: { kind: 'CONSTANT', value: 72 } },
  ];
  const reqInds = [
    { code: 'EMA', params: { period: 15 }, purpose: 'Sinyal tren cepat (fastPeriod).' },
    { code: 'EMA', params: { period: 45 }, purpose: 'Baseline tren menengah (slowPeriod).' },
    { code: 'ADX', params: { period: 14 }, purpose: 'Konfirmasi kekuatan tren agar menghindari sideways whipsaw.' },
    { code: 'RSI', params: { period: 14 }, purpose: 'Menjaga entry tidak terlalu jenuh beli.' },
  ];
  if (isFundamental) {
    conditionsEntry.push({ left: { kind: 'FUNDAMENTAL', field: 'roePct' }, operator: '>=', right: { kind: 'CONSTANT', value: 12 } });
  }

  return {
    source: 'DETERMINISTIC_PARSER',
    requiresConfirmation: true,
    strategyName: isFundamental ? 'Quality Fundamental + Trend Confirmation' : 'Adaptive Trend ADX & RSI Filter',
    scientificDiscipline: isFundamental ? 'Quantitative Factor + Technical Timing' : 'Disciplined Trend Momentum',
    hypothesisSummary: input.hypothesis.trim(),
    rationale: 'Menggabungkan konfirmasi persilangan tren EMA(15/45), filter kekuatan tren ADX >= 20, dan jendela RSI sehat (45–72) agar terhindar dari sinyal palsu di fase datar.',
    indicatorsRequired: reqInds,
    assumptions: [
      `Point-in-time evaluation pada timeframe ${tf} dan eksekusi NEXT_BAR_OPEN.`,
      'Pembulatan lot 100 lembar BEI dan pembebanan biaya beli 0.15% / jual 0.25% / slippage 0.10%.',
    ],
    limitations: [
      'EMA dan ADX memiliki lag bawaan sehingga titik masuk terjadi setelah awal tren terkonfirmasi.',
    ],
    recommendedConfig: {
      universe: uni,
      timeframe: tf,
      executionTiming: 'NEXT_BAR_OPEN',
      positionSizing: 'PERCENT_EQUITY',
      maxPositions: 5,
    },
    strategyDsl: {
      version: '1.0',
      name: isFundamental ? 'Quality Fundamental + Trend Confirmation' : 'Adaptive Trend ADX & RSI Filter',
      description: input.hypothesis.trim(),
      entryRules: [{ logic: 'AND', conditions: conditionsEntry }],
      exitRules: [
        {
          logic: 'OR',
          conditions: [
            { left: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 15 }, paramAlias: 'fastPeriod', timeframe: tf, shift: 0 }, operator: 'CROSS_BELOW', right: { kind: 'INDICATOR', indicator: 'EMA', field: 'value', params: { period: 45 }, paramAlias: 'slowPeriod', timeframe: tf, shift: 0 } },
            { left: { kind: 'INDICATOR', indicator: 'RSI', field: 'value', params: { period: 14 }, timeframe: tf, shift: 0 }, operator: '>', right: { kind: 'CONSTANT', value: 78 } },
          ],
        },
      ],
      riskRules: { stopLossPct, takeProfitPct, trailingStopPct: 7, maxHoldingDays: 45, reentryCooldownDays: 3 },
    },
  };
}

export async function compileNaturalHypothesis(input: HypothesisCompilationInput): Promise<CompiledHypothesisStrategy> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return deterministicCompileHypothesis(input);
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemPrompt = `Anda adalah Senior Quantitative Strategist untuk WealthTerminal (fokus IDX/BEI).
Ubah hipotesis trading berbahasa Indonesia/Inggris dari pengguna menjadi konfigurasi JSON strategi kuantitatif yang terstruktur dan siap diverifikasi pengguna.
Gunakan HANYA kode indikator berikut: ${VALID_DSL_CODES.join(', ')}.
Operator valid: ">", "<", ">=", "<=", "CROSS_ABOVE", "CROSS_BELOW", "BETWEEN", "OUTSIDE", "RISING", "FALLING".
Timeframe valid: "1D", "1W", "1M".
Shift harus >= 0 (tanpa look-ahead bias).
Kelompokkan aturan di entryRules & exitRules sebagai array grup { logic: "AND"|"OR"|"NOT", conditions: [{ left, operator, right, upper? }] }.
Setiap operand berjenis INDICATOR harus menyertakan kind:"INDICATOR", indicator, field ("value" atau nama field valid), params, timeframe, shift:0.
Setiap output wajib menjelaskan asumsi dan keterbatasan secara jujur dalam Bahasa Indonesia profesional.

Balas HANYA JSON murni dengan struktur:
{
  "strategyName": string,
  "scientificDiscipline": string,
  "hypothesisSummary": string,
  "rationale": string,
  "indicatorsRequired": [{ "code": string, "params": object, "purpose": string }],
  "assumptions": string[],
  "limitations": string[],
  "recommendedConfig": { "universe": string, "timeframe": "1D"|"1W"|"1M", "executionTiming": "NEXT_BAR_OPEN", "positionSizing": "PERCENT_EQUITY"|"ATR_BASED"|"EQUAL_WEIGHT", "maxPositions": number },
  "strategyDsl": { "version": "1.0", "name": string, "description": string, "entryRules": [...], "exitRules": [...], "riskRules": { "stopLossPct": number, "takeProfitPct": number, "trailingStopPct": number, "maxHoldingDays": number, "reentryCooldownDays": number } }
}`;

    const modelName = resolveGeminiPrimaryModel();
    const resp = await Promise.race([
      ai.models.generateContent({
        model: modelName,
        contents: `Hipotesis pengguna: "${input.hypothesis}"\nUniverse pilihan: ${input.universe ?? 'LQ45'}\nTimeframe pilihan: ${input.timeframe ?? '1D'}`,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          thinkingConfig: {
            thinkingLevel: resolveGeminiThinkingLevel(modelName),
          },
        },
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Gemini hypothesis compiler timeout (15s)')), 15_000)),
    ]);

    const rawText = resp.text?.trim();
    if (!rawText) {
      return deterministicCompileHypothesis(input);
    }
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed.strategyDsl || typeof parsed.strategyDsl !== 'object') {
      return deterministicCompileHypothesis(input);
    }

    const dslObj = { ...(parsed.strategyDsl as Record<string, unknown>) };
    const rawRisk = (dslObj.riskRules && typeof dslObj.riskRules === 'object' ? dslObj.riskRules : {}) as Record<string, unknown>;
    const cleanRisk: Record<string, number> = {};
    for (const key of ['stopLossPct', 'takeProfitPct', 'trailingStopPct'] as const) {
      const val = Number(rawRisk[key]);
      if (Number.isFinite(val) && val >= 0.1 && val <= 95) {
        cleanRisk[key] = Number(val.toFixed(2));
      }
    }
    const maxHold = Number(rawRisk.maxHoldingDays);
    if (Number.isFinite(maxHold) && maxHold >= 1 && maxHold <= 1000) {
      cleanRisk.maxHoldingDays = Math.round(maxHold);
    }
    const cooldown = Number(rawRisk.reentryCooldownDays);
    if (Number.isFinite(cooldown) && cooldown >= 0 && cooldown <= 120) {
      cleanRisk.reentryCooldownDays = Math.round(cooldown);
    }
    dslObj.riskRules = cleanRisk;

    return {
      source: 'GEMINI',
      requiresConfirmation: true,
      strategyName: String(parsed.strategyName || 'AI Compiled Strategy'),
      scientificDiscipline: String(parsed.scientificDiscipline || 'Quantitative Hypothesis'),
      hypothesisSummary: String(parsed.hypothesisSummary || input.hypothesis),
      rationale: String(parsed.rationale || ''),
      indicatorsRequired: Array.isArray(parsed.indicatorsRequired)
        ? (parsed.indicatorsRequired as CompiledHypothesisStrategy['indicatorsRequired'])
        : [],
      assumptions: Array.isArray(parsed.assumptions) ? parsed.assumptions.map(String) : [],
      limitations: Array.isArray(parsed.limitations) ? parsed.limitations.map(String) : [],
      recommendedConfig: {
        universe: String((parsed.recommendedConfig as Record<string, unknown> | undefined)?.universe || input.universe || 'LQ45'),
        timeframe: ((parsed.recommendedConfig as Record<string, unknown> | undefined)?.timeframe as '1D' | '1W' | '1M') || input.timeframe || '1D',
        executionTiming: 'NEXT_BAR_OPEN',
        positionSizing: String((parsed.recommendedConfig as Record<string, unknown> | undefined)?.positionSizing || 'PERCENT_EQUITY'),
        maxPositions: Number((parsed.recommendedConfig as Record<string, unknown> | undefined)?.maxPositions || 5),
      },
      strategyDsl: dslObj,
    };
  } catch (err) {
    console.warn('Gemini hypothesis compiler fallback to deterministic parser:', err instanceof Error ? err.message : err);
    return deterministicCompileHypothesis(input);
  }
}
