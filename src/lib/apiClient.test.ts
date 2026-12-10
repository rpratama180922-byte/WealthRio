import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchJson, isTransientProxyError, resolveApiUrl, resolveWsUrl } from './apiClient.ts';

test('fetchJson retries transient HTML proxy error responses and resolves valid JSON', async () => {
  let calls = 0;
  const mockFetch = (async () => {
    calls++;
    if (calls === 1) {
      return new Response('<!doctype html><html><body>502 Bad Gateway</body></html>', {
        status: 502,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    return new Response(JSON.stringify({ ok: true, count: 42 }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  const data = await fetchJson<{ ok: boolean; count: number }>(
    '/api/market/overview',
    {},
    { retries: 2, retryDelayMs: 5, fetchFn: mockFetch }
  );
  assert.equal(calls, 2);
  assert.deepEqual(data, { ok: true, count: 42 });
});

test('fetchJson throws clear non-SyntaxError message when HTML persists across retries', async () => {
  let calls = 0;
  const mockFetch = (async () => {
    calls++;
    return new Response('<!doctype html><html><body>Unavailable</body></html>', {
      status: 503,
      headers: { 'content-type': 'text/html' },
    });
  }) as typeof fetch;

  await assert.rejects(
    () =>
      fetchJson('/api/market/stocks', {}, { retries: 1, retryDelayMs: 5, fetchFn: mockFetch }),
    (err: Error) => {
      assert.equal(calls, 2);
      assert.equal(err.name, 'Error');
      assert.match(err.message, /HTTP 503/);
      return true;
    }
  );
});

test('fetchJson surfaces structured JSON API errors immediately on non-transient 400', async () => {
  let calls = 0;
  const mockFetch = (async () => {
    calls++;
    return new Response(JSON.stringify({ error: 'VALIDATION_ERROR', message: 'Simbol tidak valid' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  await assert.rejects(
    () => fetchJson('/api/portfolios', { method: 'POST' }, { retries: 2, retryDelayMs: 5, fetchFn: mockFetch }),
    (err: Error) => {
      assert.equal(calls, 1);
      assert.equal(err.message, 'Simbol tidak valid');
      return true;
    }
  );
});

test('fetchJson retries HTTP 200 HTML proxy page with cache-busting and recovers JSON', async () => {
  const seenUrls: string[] = [];
  const mockFetch = (async (input: RequestInfo | URL) => {
    seenUrls.push(String(input));
    if (seenUrls.length === 1) {
      return new Response('<!doctype html><html><body>Loading...</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    return new Response(JSON.stringify({ status: 'ok' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  const data = await fetchJson<{ status: string }>(
    '/api/health',
    {},
    { retries: 2, retryDelayMs: 5, fetchFn: mockFetch }
  );
  assert.equal(seenUrls.length, 2);
  assert.equal(seenUrls[0], '/api/health');
  assert.match(seenUrls[1], /\/api\/health\?_cb=/);
  assert.deepEqual(data, { status: 'ok' });
});

test('isTransientProxyError distinguishes transient HTML/network warm-up errors from API validation errors', async () => {
  const htmlFetch = (async () =>
    new Response('<!doctype html><html><body>Starting...</body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    })) as typeof fetch;

  await assert.rejects(
    () => fetchJson('/api/market/overview', {}, { retries: 0, fetchFn: htmlFetch }),
    (err: unknown) => {
      assert.equal(isTransientProxyError(err), true);
      return true;
    }
  );

  assert.equal(isTransientProxyError(new TypeError('Failed to fetch')), true);
  assert.equal(isTransientProxyError(new Error('Simbol tidak valid')), false);
});

test('resolveApiUrl and resolveWsUrl support same-origin relative paths and configured API base URLs', () => {
  assert.equal(resolveApiUrl('/api/runtime/health', ''), '/api/runtime/health');
  assert.equal(
    resolveApiUrl('/api/runtime/health', 'https://wealthrio.example.com/'),
    'https://wealthrio.example.com/api/runtime/health'
  );
  assert.equal(
    resolveWsUrl('/ws/notifications', 'https://wealthrio.example.com/'),
    'wss://wealthrio.example.com/ws/notifications'
  );
  assert.equal(
    resolveWsUrl('/ws/notifications', 'http://127.0.0.1:8080/'),
    'ws://127.0.0.1:8080/ws/notifications'
  );
  assert.equal(resolveApiUrl('/api/market/overview', '111111'), '/api/market/overview');
  assert.equal(resolveWsUrl('/ws/notifications', '111111'), '/ws/notifications');
});

test('fetchJson enforces per-attempt timeoutMs and retries idempotent GET before failing cleanly', async () => {
  let calls = 0;
  const hangingFetch = ((_input: RequestInfo | URL, init?: RequestInit) => {
    calls++;
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
        once: true,
      });
    });
  }) as typeof fetch;

  await assert.rejects(
    () =>
      fetchJson(
        '/api/market/overview',
        {},
        { retries: 1, retryDelayMs: 5, timeoutMs: 25, fetchFn: hangingFetch }
      ),
    (err: Error) => {
      assert.equal(calls, 2);
      assert.match(err.message, /batas waktu/i);
      return true;
    }
  );
});
