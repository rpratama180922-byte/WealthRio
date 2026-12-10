import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BROWSER_PYTHON_MODULES,
  dispatchQuantEndpointInBrowser,
  initBrowserPython,
  parseIndicatorsQueryToRequests,
  resetBrowserPythonForTest,
  runBrowserPythonQuantCli,
  runBrowserPythonSnippet,
  type PyodideLike,
} from './browserPythonRuntime.ts';

test('parseIndicatorsQueryToRequests parses multi-param technical indicator tokens accurately', () => {
  const parsed = parseIndicatorsQueryToRequests('SMA:20,MACD:12:26:9,SUPERTREND:10:3,OBV,BOLLINGER:20:2.5');
  assert.deepEqual(parsed, [
    { code: 'SMA', params: { period: 20 } },
    { code: 'MACD', params: { fast: 12, slow: 26, signal: 9 } },
    { code: 'SUPERTREND', params: { period: 10, multiplier: 3 } },
    { code: 'OBV', params: {} },
    { code: 'BOLLINGER', params: { period: 20, stdDev: 2.5 } },
  ]);
});

test('initBrowserPython mounts all 10 Quant modules and executes CLI/snippet requests cleanly', async () => {
  resetBrowserPythonForTest();
  const writtenFiles = new Map<string, string>();
  const globals = new Map<string, unknown>();

  const mockPyodide: PyodideLike = {
    FS: {
      mkdirTree: () => {},
      writeFile: (p, data) => {
        writtenFiles.set(p, data);
      },
    },
    globals: {
      set: (k, v) => globals.set(k, v),
      delete: (k) => globals.delete(k),
    },
    runPythonAsync: async (code) => {
      if (code.includes('sys.version.split()')) {
        return 'Python 3.12.7 (Pyodide WebAssembly)';
      }
      if (code.includes('quant_cli.dispatch')) {
        const req = JSON.parse(String(globals.get('_wt_req_json'))) as { action: string };
        return JSON.stringify({ action: req.action, indicators: [{ code: 'SMA' }] });
      }
      if (code.includes('_wt_user_code')) {
        return JSON.stringify({
          ok: true,
          stdout: `ran:${String(globals.get('_wt_user_code'))}`,
          stderr: '',
          resultRepr: '42',
          error: null,
        });
      }
      return '';
    },
  };

  const fakeSources = Object.fromEntries(BROWSER_PYTHON_MODULES.map((m) => [m, `# ${m}`]));
  const st = await initBrowserPython({
    loaderFn: async () => mockPyodide,
    sourcesFn: async () => fakeSources,
  });

  assert.equal(st.status, 'READY');
  assert.equal(st.loadedModules.length, BROWSER_PYTHON_MODULES.length);
  assert.equal(writtenFiles.get('/wt_python/quant_cli.py'), '# quant_cli.py');

  const catalog = await dispatchQuantEndpointInBrowser<{ indicators: Array<{ code: string }> }>(
    '/indicators/catalog'
  );
  assert.equal(catalog.handled, true);
  if (catalog.handled) {
    assert.equal(catalog.data.indicators[0].code, 'SMA');
  }

  const snippet = await runBrowserPythonSnippet('print(1+1)');
  assert.equal(snippet.ok, true);
  assert.equal(snippet.stdout, 'ran:print(1+1)');
  assert.equal(snippet.resultRepr, '42');

  const cliOut = await runBrowserPythonQuantCli<{ action: string }>('validate_dsl', {});
  assert.equal(cliOut.action, 'validate_dsl');

  resetBrowserPythonForTest();
});
