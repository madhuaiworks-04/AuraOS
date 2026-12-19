export interface DedupFetchResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T | null;
}

const inFlightGets = new Map<string, Promise<DedupFetchResult<unknown>>>();
const shortBurstCache = new Map<string, { expiresAt: number; result: DedupFetchResult<unknown> }>();

const DEFAULT_TIMEOUT_MS = 15_000;
const BURST_TTL_MS = 2_000;

export function invalidateFetchCache(urlPrefix?: string): void {
  if (!urlPrefix) {
    shortBurstCache.clear();
    return;
  }
  for (const key of shortBurstCache.keys()) {
    if (key.startsWith(urlPrefix)) {
      shortBurstCache.delete(key);
    }
  }
}

export async function fetchJsonDedup<T = unknown>(
  url: string,
  options?: { timeoutMs?: number; bypassCache?: boolean }
): Promise<DedupFetchResult<T>> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const bypassCache = options?.bypassCache ?? false;

  const cacheKey = url;

  if (!bypassCache) {
    const cached = shortBurstCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result as DedupFetchResult<T>;
    }
    const existing = inFlightGets.get(cacheKey);
    if (existing) {
      return existing as Promise<DedupFetchResult<T>>;
    }
  }

  const promise = (async (): Promise<DedupFetchResult<T>> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller.signal,
      });
      const data = res.ok ? ((await res.json().catch(() => null)) as T | null) : null;
      const result: DedupFetchResult<T> = { ok: res.ok, status: res.status, data };
      if (res.ok && !controller.signal.aborted) {
        shortBurstCache.set(cacheKey, {
          expiresAt: Date.now() + BURST_TTL_MS,
          result,
        });
      }
      return result;
    } catch {
      return { ok: false, status: 0, data: null };
    } finally {
      clearTimeout(timer);
      if (!bypassCache) {
        inFlightGets.delete(cacheKey);
      }
    }
  })();

  if (!bypassCache) {
    inFlightGets.set(cacheKey, promise as Promise<DedupFetchResult<unknown>>);
  }
  return promise;
}
