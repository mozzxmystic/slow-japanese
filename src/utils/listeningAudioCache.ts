import { useEffect, useState } from 'react';
import { LISTENING_BANK, type ListeningQuestion } from '../data/jlptListeningBank';
import { LISTENING_N3_BANK } from '../data/jlptListeningN3';
import { LISTENING_N2_BANK } from '../data/jlptListeningN2';
import { LISTENING_N1_BANK } from '../data/jlptListeningN1';
import { loadCustomListeningQuestions } from './listeningImport';
import { buildListeningSegments, segmentToTtsRequest, type TtsRequestSpec } from './listeningSegments';

const DB_NAME = 'nihongoflash_listening_audio_v1';
const STORE_NAME = 'wav_clips';
const DB_VERSION = 1;
const CACHE_EVENT = 'nihongoflash-listening-cache-update';

export interface ListeningCacheStats {
  cachedCount: number;
  totalTarget: number;
  isPrefetching: boolean;
  rateLimited: boolean;
  done: boolean;
}

const memoryUrlMap = new Map<string, string>();
const inFlightMap = new Map<string, Promise<string>>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let prefetchStarted = false;

let statsState: ListeningCacheStats = {
  cachedCount: 0,
  totalTarget: 0,
  isPrefetching: false,
  rateLimited: false,
  done: false,
};

function emitStats() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ListeningCacheStats>(CACHE_EVENT, { detail: { ...statsState } }));
}

export function makeTtsCacheKey(endpoint: '/api/tts/line' | '/api/tts/dialogue', body: Record<string, unknown>): string {
  return `${endpoint}:${JSON.stringify(body)}`;
}

function openAudioDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGetBlob(key: string): Promise<Blob | null> {
  const db = await openAudioDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val instanceof Blob ? val : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutBlob(key: string, blob: Blob): Promise<void> {
  const db = await openAudioDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(blob, key);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbGetAllKeys(): Promise<Set<string>> {
  const db = await openAudioDb();
  if (!db) return new Set();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result.map((k) => String(k)) : [];
        resolve(new Set(keys));
      };
      req.onerror = () => resolve(new Set());
    } catch {
      resolve(new Set());
    }
  });
}

export async function getCachedTtsUrl(cacheKey: string): Promise<string | null> {
  const mem = memoryUrlMap.get(cacheKey);
  if (mem) return mem;

  const blob = await idbGetBlob(cacheKey);
  if (!blob) return null;

  const url = URL.createObjectURL(blob);
  memoryUrlMap.set(cacheKey, url);
  return url;
}

export function hasMemoryCachedTts(cacheKey: string): boolean {
  return memoryUrlMap.has(cacheKey);
}

export async function fetchAndCacheTtsUrl(
  endpoint: '/api/tts/line' | '/api/tts/dialogue',
  body: Record<string, unknown>,
  signal?: AbortSignal,
  timeoutMs = 10000
): Promise<{ url: string; fromCache: boolean; elapsedMs: number }> {
  const cacheKey = makeTtsCacheKey(endpoint, body);

  // 1) Instant in-memory Object URL hit
  const memHit = memoryUrlMap.get(cacheKey);
  if (memHit) {
    return { url: memHit, fromCache: true, elapsedMs: 0 };
  }

  // 2) Persistent IndexedDB hit on user device
  const idbBlob = await idbGetBlob(cacheKey);
  if (idbBlob) {
    const url = URL.createObjectURL(idbBlob);
    memoryUrlMap.set(cacheKey, url);
    return { url, fromCache: true, elapsedMs: 1 };
  }

  // 3) Deduplicate concurrent identical fetches (e.g. prefetcher + player)
  const existing = inFlightMap.get(cacheKey);
  if (existing && !signal) {
    const t0 = performance.now();
    const url = await existing;
    return { url, fromCache: false, elapsedMs: performance.now() - t0 };
  }

  const startedAt = performance.now();
  const runFetch = async (): Promise<string> => {
    const reqController = new AbortController();
    const onOuterAbort = () => reqController.abort();
    if (signal) signal.addEventListener('abort', onOuterAbort, { once: true });
    const timer = window.setTimeout(() => reqController.abort(), timeoutMs);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: reqController.signal,
      });
      if (!res.ok) {
        let errText = `HTTP ${res.status}`;
        try {
          const j = (await res.json()) as { error?: string };
          if (j?.error) errText = j.error;
        } catch {
          // ignore
        }
        throw new Error(errText);
      }
      const blob = await res.blob();
      await idbPutBlob(cacheKey, blob);
      const url = URL.createObjectURL(blob);
      memoryUrlMap.set(cacheKey, url);
      return url;
    } finally {
      window.clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onOuterAbort);
    }
  };

  if (!signal) {
    const promise = runFetch().finally(() => {
      inFlightMap.delete(cacheKey);
    });
    inFlightMap.set(cacheKey, promise);
    const url = await promise;
    return { url, fromCache: false, elapsedMs: performance.now() - startedAt };
  }

  const url = await runFetch();
  return { url, fromCache: false, elapsedMs: performance.now() - startedAt };
}

function collectAllUniqueRequests(): { key: string; spec: TtsRequestSpec }[] {
  const questions: ListeningQuestion[] = [
    ...LISTENING_BANK,
    ...LISTENING_N3_BANK,
    ...LISTENING_N2_BANK,
    ...LISTENING_N1_BANK,
    ...loadCustomListeningQuestions(),
  ];

  const byKey = new Map<string, TtsRequestSpec>();
  for (const q of questions) {
    const segments = buildListeningSegments(q, false);
    for (const seg of segments) {
      const spec = segmentToTtsRequest(seg);
      const key = makeTtsCacheKey(spec.endpoint, spec.body);
      if (!byKey.has(key)) {
        byKey.set(key, spec);
      }
    }
  }

  return Array.from(byKey.entries()).map(([key, spec]) => ({ key, spec }));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function preloadQuestionAudio(
  q: ListeningQuestion,
  readPrintedChoices = false
): Promise<void> {
  if (typeof window === 'undefined' || !navigator.onLine) return;
  const segments = buildListeningSegments(q, readPrintedChoices);
  for (const seg of segments) {
    const spec = segmentToTtsRequest(seg);
    const key = makeTtsCacheKey(spec.endpoint, spec.body);
    if (memoryUrlMap.has(key)) continue;
    try {
      const res = await fetchAndCacheTtsUrl(spec.endpoint, spec.body, undefined, 12000);
      if (!res.fromCache) {
        statsState = { ...statsState, cachedCount: statsState.cachedCount + 1 };
        emitStats();
      }
    } catch {
      // Stop silently on rate limit / transient error so active question plays normally
      break;
    }
  }
}

export function startSilentListeningPrefetch(initialDelayMs = 3500): void {
  if (typeof window === 'undefined' || prefetchStarted) return;
  prefetchStarted = true;

  void (async () => {
    await sleep(initialDelayMs);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      prefetchStarted = false;
      return;
    }

    const queue = collectAllUniqueRequests();
    const existingKeys = await idbGetAllKeys();
    const missing = queue.filter((item) => !existingKeys.has(item.key));

    statsState = {
      cachedCount: queue.length - missing.length,
      totalTarget: queue.length,
      isPrefetching: missing.length > 0,
      rateLimited: false,
      done: missing.length === 0,
    };
    emitStats();

    if (missing.length === 0) return;

    let consecutive429 = 0;
    let consecutiveErrors = 0;

    for (const item of missing) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        break;
      }
      if (memoryUrlMap.has(item.key)) {
        statsState = { ...statsState, cachedCount: Math.min(statsState.totalTarget, statsState.cachedCount + 1) };
        continue;
      }

      try {
        const result = await fetchAndCacheTtsUrl(item.spec.endpoint, item.spec.body, undefined, 15000);
        consecutive429 = 0;
        consecutiveErrors = 0;
        statsState = {
          ...statsState,
          cachedCount: Math.min(statsState.totalTarget, statsState.cachedCount + 1),
          rateLimited: false,
        };
        emitStats();

        // Fast spacing when served from server WAV cache; gentle spacing when newly generated
        const delayMs = result.fromCache ? 20 : result.elapsedMs < 400 ? 120 : 950;
        await sleep(delayMs);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (/429|resource_exhausted|quota|rate limit/i.test(msg)) {
          consecutive429 += 1;
          statsState = { ...statsState, rateLimited: true };
          emitStats();
          if (consecutive429 >= 3) break;
          await sleep(46000);
        } else {
          consecutiveErrors += 1;
          if (consecutiveErrors >= 5) break;
          await sleep(2500);
        }
      }
    }

    statsState = {
      ...statsState,
      isPrefetching: false,
      done: statsState.cachedCount >= statsState.totalTarget,
    };
    emitStats();
  })();
}

export function useListeningCacheStats(): ListeningCacheStats {
  const [stats, setStats] = useState<ListeningCacheStats>(() => ({ ...statsState }));

  useEffect(() => {
    const handler = (ev: Event) => {
      const customEv = ev as CustomEvent<ListeningCacheStats>;
      if (customEv.detail) setStats(customEv.detail);
    };
    window.addEventListener(CACHE_EVENT, handler);
    setStats({ ...statsState });
    return () => window.removeEventListener(CACHE_EVENT, handler);
  }, []);

  return stats;
}
