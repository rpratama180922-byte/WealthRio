import { fetchJson, resolveApiUrl } from './apiClient.ts';

export type PythonExecutionMode = 'AUTO' | 'SERVER' | 'BROWSER_WASM';
export type BrowserPythonStatus = 'IDLE' | 'LOADING' | 'READY' | 'ERROR';

export const BROWSER_PYTHON_MODULES = [
  'quant_cli.py',
  'engine_v2.py',
  'analytics_v2.py',
  'indicators.py',
  'data_pipeline.py',
  'dsl_evaluator.py',
  'quant_intelligence.py',
  'smart_money_lab.py',
  'physics_surge_engine.py',
  'backtester.py',
] as const;

const PYODIDE_VERSION = '0.27.5';
const PYODIDE_CDN_BASE = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const PYODIDE_SCRIPT_URL = `${PYODIDE_CDN_BASE}pyodide.js`;

export interface PyodideLike {
  FS: {
    mkdirTree: (path: string) => void;
    writeFile: (path: string, data: string, opts?: { encoding?: string }) => void;
  };
  globals: {
    set: (name: string, value: unknown) => void;
    delete?: (name: string) => void;
  };
  runPythonAsync: (code: string) => Promise<unknown>;
}

declare global {
  interface Window {
    loadPyodide?: (config: { indexURL: string }) => Promise<PyodideLike>;
  }
}

export interface BrowserPythonState {
  status: BrowserPythonStatus;
  version: string | null;
  loadedModules: string[];
  error: string | null;
}

export interface BrowserPythonSnippetResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  resultRepr: string | null;
  error: string | null;
  durationMs: number;
}

interface DatasetPayload {
  pythonAssets: unknown[];
  benchmarkPrices: unknown[];
}

const state: BrowserPythonState = {
  status: 'IDLE',
  version: null,
  loadedModules: [],
  error: null,
};

let pyodideInstance: PyodideLike | null = null;
let initPromise: Promise<BrowserPythonState> | null = null;
let execQueue: Promise<unknown> = Promise.resolve();
const stateListeners = new Set<(s: BrowserPythonState) => void>();

const symbolBarsCache = new Map<string, { bars: unknown[]; fetchedAt: number }>();
const datasetCache = new Map<string, { dataset: DatasetPayload; fetchedAt: number }>();
const browserAsyncJobs = new Map<string, { runId: string; status: 'COMPLETED'; result: Record<string, unknown> }>();

function emitState() {
  const snapshot: BrowserPythonState = { ...state, loadedModules: [...state.loadedModules] };
  for (const listener of stateListeners) {
    listener(snapshot);
  }
}

export function getBrowserPythonState(): BrowserPythonState {
  return { ...state, loadedModules: [...state.loadedModules] };
}

export function subscribeBrowserPythonState(listener: (s: BrowserPythonState) => void): () => void {
  stateListeners.add(listener);
  listener(getBrowserPythonState());
  return () => {
    stateListeners.delete(listener);
  };
}

function loadPyodideScriptInBrowser(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Browser Python hanya dapat dijalankan di lingkungan browser.'));
  }
  if (typeof window.loadPyodide === 'function') {
    return Promise.resolve();
  }
  const existing = document.querySelector<HTMLScriptElement>('script[data-wt-pyodide="1"]');
  if (existing) {
    return new Promise((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Gagal mengunduh runtime Pyodide WebAssembly dari CDN.')),
        { once: true }
      );
    });
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = PYODIDE_SCRIPT_URL;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.wtPyodide = '1';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Gagal memuat skrip Pyodide WebAssembly di browser Chrome.'));
    document.head.appendChild(script);
  });
}

async function fetchModuleSources(): Promise<Record<string, string>> {
  const entries = await Promise.all(
    BROWSER_PYTHON_MODULES.map(async (fileName) => {
      const url = String(resolveApiUrl(`/python-runtime/${fileName}`));
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) {
        throw new Error(`Gagal memuat modul Python browser ${fileName} (HTTP ${res.status}).`);
      }
      const code = await res.text();
      return [fileName, code] as const;
    })
  );
  return Object.fromEntries(entries);
}

export async function initBrowserPython(options?: {
  loaderFn?: () => Promise<PyodideLike>;
  sourcesFn?: () => Promise<Record<string, string>>;
}): Promise<BrowserPythonState> {
  if (pyodideInstance && state.status === 'READY') {
    return getBrowserPythonState();
  }
  if (initPromise) return initPromise;

  state.status = 'LOADING';
  state.error = null;
  emitState();

  initPromise = (async () => {
    try {
      const [pyodide, sources] = await Promise.all([
        options?.loaderFn
          ? options.loaderFn()
          : (async () => {
              await loadPyodideScriptInBrowser();
              if (typeof window.loadPyodide !== 'function') {
                throw new Error('Fungsi loadPyodide tidak tersedia setelah script dimuat.');
              }
              return window.loadPyodide({ indexURL: PYODIDE_CDN_BASE });
            })(),
        options?.sourcesFn ? options.sourcesFn() : fetchModuleSources(),
      ]);

      pyodide.FS.mkdirTree('/wt_python');
      for (const [fileName, code] of Object.entries(sources)) {
        pyodide.FS.writeFile(`/wt_python/${fileName}`, code, { encoding: 'utf8' });
      }

      const versionRaw = await pyodide.runPythonAsync(`
import sys
if '/wt_python' not in sys.path:
    sys.path.insert(0, '/wt_python')
import quant_cli, engine_v2, analytics_v2, indicators, data_pipeline, dsl_evaluator, quant_intelligence, smart_money_lab, physics_surge_engine, backtester
f"Python {sys.version.split()[0]} (Pyodide WebAssembly)"
`);

      pyodideInstance = pyodide;
      state.status = 'READY';
      state.version = String(versionRaw || 'Python 3 (Pyodide WebAssembly)');
      state.loadedModules = Object.keys(sources);
      state.error = null;
      emitState();
      return getBrowserPythonState();
    } catch (err) {
      pyodideInstance = null;
      initPromise = null;
      state.status = 'ERROR';
      state.error = err instanceof Error ? err.message : String(err);
      emitState();
      throw err;
    }
  })();

  return initPromise;
}

export function resetBrowserPythonForTest() {
  pyodideInstance = null;
  initPromise = null;
  execQueue = Promise.resolve();
  state.status = 'IDLE';
  state.version = null;
  state.loadedModules = [];
  state.error = null;
  browserAsyncJobs.clear();
  symbolBarsCache.clear();
  datasetCache.clear();
}

function enqueuePython<T>(fn: () => Promise<T>): Promise<T> {
  const next = execQueue.then(fn, fn);
  execQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export async function runBrowserPythonQuantCli<T = Record<string, unknown>>(
  action: string,
  payload: unknown
): Promise<T> {
  await initBrowserPython();
  return enqueuePython(async () => {
    if (!pyodideInstance) {
      throw new Error('Runtime Python WebAssembly belum siap.');
    }
    pyodideInstance.globals.set('_wt_req_json', JSON.stringify({ action, payload }));
    const rawOut = await pyodideInstance.runPythonAsync(`
import json, quant_cli
_req = json.loads(_wt_req_json)
json.dumps(quant_cli.dispatch(_req.get('action', ''), _req.get('payload') or {}))
`);
    if (pyodideInstance.globals.delete) {
      try {
        pyodideInstance.globals.delete('_wt_req_json');
      } catch {
        // ignore
      }
    }
    return JSON.parse(String(rawOut)) as T;
  });
}

export async function runBrowserPythonSnippet(code: string): Promise<BrowserPythonSnippetResult> {
  const started = performance.now();
  try {
    await initBrowserPython();
    return await enqueuePython(async () => {
      if (!pyodideInstance) {
        throw new Error('Runtime Python WebAssembly belum siap.');
      }
      pyodideInstance.globals.set('_wt_user_code', code);
      const rawJson = await pyodideInstance.runPythonAsync(`
import io, json, sys, traceback
_stdout_buf = io.StringIO()
_stderr_buf = io.StringIO()
_old_out, _old_err = sys.stdout, sys.stderr
_ok = True
_err_msg = None
_result_repr = None
try:
    sys.stdout = _stdout_buf
    sys.stderr = _stderr_buf
    _ns = {"__name__": "__main__"}
    exec(compile(_wt_user_code, "<chrome-python>", "exec"), _ns)
    if "result" in _ns:
        _result_repr = repr(_ns["result"])
except Exception:
    _ok = False
    _err_msg = traceback.format_exc()
finally:
    sys.stdout = _old_out
    sys.stderr = _old_err
json.dumps({
    "ok": _ok,
    "stdout": _stdout_buf.getvalue(),
    "stderr": _stderr_buf.getvalue(),
    "resultRepr": _result_repr,
    "error": _err_msg,
})
`);
      const parsed = JSON.parse(String(rawJson)) as Omit<BrowserPythonSnippetResult, 'durationMs'>;
      return {
        ...parsed,
        durationMs: Math.max(1, Math.round(performance.now() - started)),
      };
    });
  } catch (err) {
    return {
      ok: false,
      stdout: '',
      stderr: '',
      resultRepr: null,
      error: err instanceof Error ? err.message : String(err),
      durationMs: Math.max(1, Math.round(performance.now() - started)),
    };
  }
}

export function parseIndicatorsQueryToRequests(
  codesRaw: string
): Array<{ code: string; params: Record<string, number> }> {
  return codesRaw
    .split(',')
    .filter((t) => t.trim().length > 0)
    .map((token) => {
      const parts = token.trim().split(':');
      const code = parts[0].toUpperCase();
      const params: Record<string, number> = {};
      if (code === 'MACD' && parts.length >= 4) {
        params.fast = Number(parts[1]);
        params.slow = Number(parts[2]);
        params.signal = Number(parts[3]);
      } else if (code === 'BOLLINGER' && parts.length >= 3) {
        params.period = Number(parts[1]);
        params.stdDev = Number(parts[2]);
      } else if (code === 'SUPERTREND' && parts.length >= 3) {
        params.period = Number(parts[1]);
        params.multiplier = Number(parts[2]);
      } else if (code === 'KELTNER' && parts.length >= 3) {
        params.period = Number(parts[1]);
        params.multiplier = Number(parts[2]);
      } else if (code === 'ICHIMOKU' && parts.length >= 4) {
        params.tenkan = Number(parts[1]);
        params.kijun = Number(parts[2]);
        params.senkou_b = Number(parts[3]);
      } else if (code === 'PSAR' && parts.length >= 3) {
        params.step = Number(parts[1]);
        params.max_step = Number(parts[2]);
      } else if (code === 'STOCHASTIC' && parts.length >= 3) {
        params.kPeriod = Number(parts[1]);
        params.dPeriod = Number(parts[2]);
      } else if (parts.length >= 2 && Number.isFinite(Number(parts[1]))) {
        params.period = Number(parts[1]);
      }
      return { code, params };
    });
}

async function getSymbolBars(symbol: string): Promise<unknown[]> {
  const cleanSym = symbol.toUpperCase().replace(/\.JK$/i, '');
  const cached = symbolBarsCache.get(cleanSym);
  if (cached && Date.now() - cached.fetchedAt < 5 * 60_000) {
    return cached.bars;
  }
  const res = await fetchJson<{ bars?: unknown[] }>(
    `/api/v1/market-data/${encodeURIComponent(cleanSym)}?timeframe=1D`,
    {},
    { retries: 2 }
  );
  const bars = Array.isArray(res.bars) ? res.bars : [];
  symbolBarsCache.set(cleanSym, { bars, fetchedAt: Date.now() });
  return bars;
}

async function getDatasetBundle(params: {
  universe?: string;
  customSymbols?: string[];
  sectorCode?: string;
}): Promise<DatasetPayload> {
  const uni = String(params.universe || 'LQ45').toUpperCase();
  const syms = Array.isArray(params.customSymbols)
    ? params.customSymbols.map((s) => s.toUpperCase().replace(/\.JK$/i, '')).sort()
    : [];
  const sec = params.sectorCode ? String(params.sectorCode) : '';
  const key = `${uni}:${syms.join(',')}:${sec}`;
  const cached = datasetCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < 5 * 60_000) {
    return cached.dataset;
  }
  const qs = new URLSearchParams({ universe: uni });
  if (syms.length > 0) qs.set('symbols', syms.join(','));
  if (sec) qs.set('sectorCode', sec);
  const dataset = await fetchJson<DatasetPayload>(`/api/v1/market-data/dataset?${qs.toString()}`, {}, { retries: 2 });
  datasetCache.set(key, { dataset, fetchedAt: Date.now() });
  return dataset;
}

export async function dispatchQuantEndpointInBrowser<T = unknown>(
  pathWithQuery: string,
  init: RequestInit = {}
): Promise<{ handled: true; data: T } | { handled: false }> {
  const method = (init.method ?? 'GET').toUpperCase();
  const [rawPath, queryStr = ''] = pathWithQuery.split('?');
  const search = new URLSearchParams(queryStr);
  const bodyObj =
    typeof init.body === 'string' && init.body.trim().length > 0
      ? (JSON.parse(init.body) as Record<string, unknown>)
      : {};

  if (method === 'GET' && rawPath === '/indicators/catalog') {
    const data = await runBrowserPythonQuantCli<T>('indicators_catalog', {});
    return { handled: true, data };
  }

  if (method === 'GET' && rawPath.startsWith('/indicators/')) {
    const sym = decodeURIComponent(rawPath.slice('/indicators/'.length));
    const timeframe = (search.get('timeframe') || '1D').toUpperCase();
    const indicatorsRaw = search.get('indicators') || 'SMA:20,RSI:14,MACD:12:26:9';
    const bars = await getSymbolBars(sym);
    const data = await runBrowserPythonQuantCli<T>('compute_indicators', {
      symbol: sym.toUpperCase().replace(/\.JK$/i, ''),
      timeframe,
      bars,
      indicators: parseIndicatorsQueryToRequests(indicatorsRaw),
    });
    return { handled: true, data };
  }

  if (method === 'POST' && rawPath === '/strategies/validate') {
    const data = await runBrowserPythonQuantCli<T>('validate_dsl', bodyObj);
    return { handled: true, data };
  }

  if (method === 'POST' && rawPath === '/market-data/import') {
    const sym = String(bodyObj.symbol || 'BBCA').toUpperCase().replace(/\.JK$/i, '');
    const parsedOut = await runBrowserPythonQuantCli<Record<string, unknown>>('parse_csv', {
      symbol: sym,
      timeframe: String(bodyObj.timeframe || '1D'),
      csv: String(bodyObj.csv || ''),
    });
    const data = {
      importId: `wasm-${Date.now()}`,
      symbol: sym,
      timeframe: String(bodyObj.timeframe || '1D'),
      ...parsedOut,
    } as T;
    return { handled: true, data };
  }

  if (method === 'POST' && rawPath === '/monte-carlo/run') {
    const data = await runBrowserPythonQuantCli<T>('monte_carlo', bodyObj);
    return { handled: true, data };
  }

  if (method === 'POST' && rawPath === '/market-regime') {
    const cleanSym = String(bodyObj.symbol || '^JKSE').toUpperCase();
    const dataset = await getDatasetBundle({
      universe: cleanSym === '^JKSE' || cleanSym === 'BENCHMARK' ? 'LQ45' : 'CUSTOM',
      customSymbols: cleanSym === '^JKSE' || cleanSym === 'BENCHMARK' ? undefined : [cleanSym],
    });
    const data = await runBrowserPythonQuantCli<T>('market_regime', {
      ...bodyObj,
      symbol: cleanSym,
      assets: dataset.pythonAssets,
      benchmarkPrices: dataset.benchmarkPrices,
    });
    return { handled: true, data };
  }

  if (method === 'POST' && rawPath === '/backtest/run') {
    const dataset = await getDatasetBundle({
      universe: bodyObj.universe as string | undefined,
      customSymbols: bodyObj.customSymbols as string[] | undefined,
      sectorCode: bodyObj.sectorCode as string | undefined,
    });
    const resultRaw = await runBrowserPythonQuantCli<Record<string, unknown>>('backtest_v2', {
      ...bodyObj,
      assets: dataset.pythonAssets,
      benchmarkPrices: dataset.benchmarkPrices,
    });
    const runId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `wasm-${Date.now()}`;
    const fullResult: Record<string, unknown> = {
      id: runId,
      persisted: false,
      name: bodyObj.name ?? 'Simulasi Browser Python (WASM)',
      mode: bodyObj.mode ?? 'MULTI_ASSET',
      strategyType: bodyObj.strategyType ?? 'TREND',
      universe: bodyObj.universe ?? 'LQ45',
      timeframe: bodyObj.timeframe ?? '1D',
      startDate: bodyObj.startDate ?? '2024-06-03',
      endDate: bodyObj.endDate ?? '2026-11-24',
      initialCapital: Number(bodyObj.initialCapital ?? 100_000_000),
      engineVersion: 'py-quant-wasm',
      parameters: bodyObj,
      ...resultRaw,
    };
    if (bodyObj.async) {
      browserAsyncJobs.set(runId, { runId, status: 'COMPLETED', result: fullResult });
      return { handled: true, data: { runId, status: 'COMPLETED', result: fullResult } as T };
    }
    return { handled: true, data: fullResult as T };
  }

  if (method === 'GET' && rawPath.startsWith('/backtest/') && rawPath !== '/backtest/stress-test') {
    const runId = decodeURIComponent(rawPath.slice('/backtest/'.length));
    const localJob = browserAsyncJobs.get(runId);
    if (localJob) {
      return { handled: true, data: localJob as unknown as T };
    }
    return { handled: false };
  }

  if (method === 'POST' && rawPath === '/backtest/stress-test') {
    const dataset = await getDatasetBundle({
      universe: bodyObj.universe as string | undefined,
      customSymbols: bodyObj.customSymbols as string[] | undefined,
      sectorCode: bodyObj.sectorCode as string | undefined,
    });
    const data = await runBrowserPythonQuantCli<T>('stress_test', {
      backtestPayload: {
        ...bodyObj,
        assets: dataset.pythonAssets,
        benchmarkPrices: dataset.benchmarkPrices,
      },
    });
    return { handled: true, data };
  }

  if (method === 'POST' && rawPath === '/optimization/run') {
    const dataset = await getDatasetBundle({
      universe: bodyObj.universe as string | undefined,
      customSymbols: bodyObj.customSymbols as string[] | undefined,
    });
    const data = await runBrowserPythonQuantCli<T>('optimize', {
      method: bodyObj.method ?? 'GRID',
      objectiveMetric: bodyObj.objectiveMetric ?? 'SHARPE_RATIO',
      maxCombinations: bodyObj.maxCombinations ?? 48,
      paramGrid: bodyObj.paramGrid ?? {},
      seed: bodyObj.seed ?? 42,
      backtestPayload: {
        name: bodyObj.name ?? 'Optimasi Browser WASM',
        strategyType: bodyObj.strategyType ?? 'MA_CROSSOVER',
        strategyDsl: bodyObj.strategyDsl,
        universe: bodyObj.universe ?? 'LQ45',
        customSymbols: bodyObj.customSymbols,
        startDate: bodyObj.startDate ?? '2024-06-03',
        endDate: bodyObj.endDate ?? '2026-11-24',
        initialCapital: bodyObj.initialCapital ?? 100_000_000,
        executionTiming: bodyObj.executionTiming ?? 'NEXT_BAR_OPEN',
        assets: dataset.pythonAssets,
        benchmarkPrices: dataset.benchmarkPrices,
      },
    });
    return { handled: true, data };
  }

  if (method === 'POST' && rawPath === '/walk-forward/run') {
    const dataset = await getDatasetBundle({
      universe: bodyObj.universe as string | undefined,
      customSymbols: bodyObj.customSymbols as string[] | undefined,
    });
    const data = await runBrowserPythonQuantCli<T>('walk_forward', {
      windowMode: bodyObj.windowMode ?? 'ROLLING',
      foldsCount: bodyObj.foldsCount ?? 4,
      objectiveMetric: bodyObj.objectiveMetric ?? 'SHARPE_RATIO',
      paramGrid: bodyObj.paramGrid ?? {},
      backtestPayload: {
        name: bodyObj.name ?? 'Walk-Forward Browser WASM',
        strategyType: bodyObj.strategyType ?? 'MA_CROSSOVER',
        strategyDsl: bodyObj.strategyDsl,
        universe: bodyObj.universe ?? 'LQ45',
        customSymbols: bodyObj.customSymbols,
        startDate: bodyObj.startDate ?? '2024-06-03',
        endDate: bodyObj.endDate ?? '2026-11-24',
        initialCapital: bodyObj.initialCapital ?? 100_000_000,
        assets: dataset.pythonAssets,
        benchmarkPrices: dataset.benchmarkPrices,
      },
    });
    return { handled: true, data };
  }

  if (method === 'POST' && rawPath === '/experiments/compare') {
    const dataset = await getDatasetBundle({
      universe: bodyObj.universe as string | undefined,
      customSymbols: bodyObj.customSymbols as string[] | undefined,
      sectorCode: bodyObj.sectorCode as string | undefined,
    });
    const data = await runBrowserPythonQuantCli<T>('compare_strategies', {
      ...bodyObj,
      assets: dataset.pythonAssets,
      benchmarkPrices: dataset.benchmarkPrices,
    });
    return { handled: true, data };
  }

  return { handled: false };
}
