export interface FetchJsonOptions {
  retries?: number;
  retryDelayMs?: number;
  fetchFn?: typeof fetch;
}

const TRANSIENT_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function isHtmlPayload(contentType: string, bodyText: string): boolean {
  if (contentType.toLowerCase().includes('text/html')) return true;
  const trimmed = bodyText.trimStart().toLowerCase();
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html') || trimmed.startsWith('<');
}

export function isTransientProxyError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const flagged = (err as Error & { isTransientHtml?: boolean }).isTransientHtml === true;
  if (flagged) return true;
  const msg = err.message.toLowerCase();
  return (
    err.name === 'TypeError' ||
    msg.includes('halaman html') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('load failed')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withCacheBust(input: RequestInfo | URL, attempt: number): RequestInfo | URL {
  if (attempt <= 0 || typeof input !== 'string') return input;
  const sep = input.includes('?') ? '&' : '?';
  return `${input}${sep}_cb=${Date.now()}_${attempt}`;
}

export async function fetchJson<T = unknown>(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: FetchJsonOptions = {}
): Promise<T> {
  const retries = options.retries ?? 7;
  const retryDelayMs = options.retryDelayMs ?? 800;
  const doFetch = options.fetchFn ?? fetch;
  const method = (init.method ?? 'GET').toUpperCase();
  const isIdempotent = method === 'GET' || method === 'HEAD';

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const headers = new Headers(init.headers);
      if (!headers.has('Accept')) {
        headers.set('Accept', 'application/json');
      }
      if (attempt > 0 && isIdempotent) {
        headers.set('Cache-Control', 'no-cache, no-store');
        headers.set('Pragma', 'no-cache');
      }
      const target = isIdempotent ? withCacheBust(input, attempt) : input;
      const res = await doFetch(target, {
        ...init,
        headers,
        cache: attempt > 0 ? 'no-store' : init.cache ?? 'no-store',
      });
      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text();
      const htmlResponse = isHtmlPayload(contentType, rawText);

      // Reverse proxies / dev server restarts occasionally return an HTML 200/502/503/504 splash page.
      // Retry cleanly on transient HTML responses or idempotent 5xx/429 responses.
      const shouldRetry =
        attempt < retries &&
        (htmlResponse || (isIdempotent && TRANSIENT_STATUSES.has(res.status)));

      if (shouldRetry) {
        await sleep(Math.min(3000, retryDelayMs * (attempt + 1)));
        continue;
      }

      if (htmlResponse) {
        const htmlErr = new Error(
          `Server sementara mengembalikan halaman HTML (HTTP ${res.status}) alih-alih data JSON.`
        ) as Error & { isTransientHtml?: boolean };
        htmlErr.isTransientHtml = true;
        throw htmlErr;
      }

      let parsed: unknown = {};
      if (rawText.trim().length > 0) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          if (attempt < retries && isIdempotent) {
            await sleep(Math.min(3000, retryDelayMs * (attempt + 1)));
            continue;
          }
          throw new Error(`Respons API bukan JSON valid (HTTP ${res.status}).`);
        }
      }

      if (!res.ok) {
        const msg =
          parsed && typeof parsed === 'object' && 'message' in parsed && typeof (parsed as { message?: unknown }).message === 'string'
            ? (parsed as { message: string }).message
            : `HTTP ${res.status}`;
        throw new Error(msg);
      }

      return parsed as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const isNetworkError =
        lastError.name === 'TypeError' ||
        lastError.message.toLowerCase().includes('fetch') ||
        lastError.message.toLowerCase().includes('network');
      if (attempt < retries && isIdempotent && isNetworkError) {
        await sleep(Math.min(3000, retryDelayMs * (attempt + 1)));
        continue;
      }
      throw lastError;
    }
  }

  throw lastError ?? new Error('Gagal memuat data API.');
}
