import { useEffect, useState } from 'react';
import { LISTENING_BANK, type ListeningQuestion } from '../data/jlptListeningBank';
import { LISTENING_N4_BANK } from '../data/jlptListeningN4';
import { LISTENING_N3_BANK } from '../data/jlptListeningN3';
import { LISTENING_N3_EXTRA } from '../data/jlptListeningN3Extra';
import { LISTENING_N2_BANK } from '../data/jlptListeningN2';
import { LISTENING_N2_EXTRA } from '../data/jlptListeningN2Extra';
import { LISTENING_N1_BANK } from '../data/jlptListeningN1';
import { LISTENING_N1_EXTRA } from '../data/jlptListeningN1Extra';
import { loadCustomListeningQuestions } from './listeningImport';
import { buildListeningSegments, segmentToTtsRequest, type TtsRequestSpec } from './listeningSegments';
import type { JlptLevel } from '../types/lms';

const DB_NAME = 'nihongoflash_listening_audio_v3';
const LEGACY_DB_NAMES = ['nihongoflash_listening_audio_v1', 'nihongoflash_listening_audio_v2'];
const STORE_NAME = 'audio_clips';
const DB_VERSION = 1;
const CACHE_EVENT = 'nihongoflash-listening-cache-update';
const COOLDOWN_STORAGE_KEY = 'nihongoflash_tts_cooldowns_v1';

export interface ListeningCacheStats {
  cachedCount: number;
  totalTarget: number;
  isPrefetching: boolean;
  rateLimited: boolean;
  done: boolean;
}

interface QueuedTtsItem {
  key: string;
  spec: TtsRequestSpec;
  level: JlptLevel;
}

export class TtsQuotaExhaustedError extends Error {
  model: string;
  scope: 'daily' | 'minute';
  retryAfterMs: number;
  constructor(model: string, scope: 'daily' | 'minute', retryAfterMs: number, message: string) {
    super(message);
    this.name = 'TtsQuotaExhaustedError';
    this.model = model;
    this.scope = scope;
    this.retryAfterMs = retryAfterMs;
  }
}

const memoryUrlMap = new Map<string, string>();
const inFlightMap = new Map<string, Promise<string | null>>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let prefetchStarted = false;
let prefetchRunning = false;
let priorityLevel: JlptLevel | 'ALL' = 'ALL';
let cooldownsHydrated = false;
let activeForegroundCount = 0;
let lastForegroundAt = 0;
const modelCooldownUntil = new Map<string, { until: number; scope: 'daily' | 'minute' }>();

function modelForEndpoint(endpoint: '/api/tts/line' | '/api/tts/dialogue'): string {
  return endpoint === '/api/tts/line' ? 'gemini-3.8-flash-lite-tts' : 'gemini-3.8-flash-tts';
}

function hydrateCooldowns(): void {
  if (cooldownsHydrated || typeof window === 'undefined') return;
  cooldownsHydrated = true;
  try {
    const raw = window.localStorage.getItem(COOLDOWN_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, number>;
    const now = Date.now();
    for (const [model, until] of Object.entries(parsed)) {
      // Only restore daily cooldowns from localStorage; temporary minute limits expire on reload
      if (typeof until === 'number' && until > now && until - now > 5 * 60_000) {
        modelCooldownUntil.set(model, { until, scope: 'daily' });
      }
    }
  } catch {
    // ignore
  }
}

function persistCooldowns(): void {
  if (typeof window === 'undefined') return;
  try {
    const now = Date.now();
    const out: Record<string, number> = {};
    for (const [model, info] of modelCooldownUntil.entries()) {
      if (info.scope === 'daily' && info.until > now) out[model] = info.until;
    }
    window.localStorage.setItem(COOLDOWN_STORAGE_KEY, JSON.stringify(out));
  } catch {
    // ignore
  }
}

export function setTtsModelCooldown(
  model: string,
  retryAfterMs: number,
  scope: 'daily' | 'minute' = retryAfterMs > 5 * 60_000 ? 'daily' : 'minute'
): void {
  hydrateCooldowns();
  const clampedMs =
    scope === 'minute' ? Math.min(Math.max(4_000, retryAfterMs), 20_000) : Math.max(5_000, retryAfterMs);
  modelCooldownUntil.set(model, { until: Date.now() + clampedMs, scope });
  persistCooldowns();
}

function getTtsModelCooldownInfo(
  endpoint: '/api/tts/line' | '/api/tts/dialogue'
): { scope: 'daily' | 'minute'; remainingMs: number } | null {
  hydrateCooldowns();
  const model = modelForEndpoint(endpoint);
  const info = modelCooldownUntil.get(model);
  if (!info) return null;
  const remainingMs = info.until - Date.now();
  if (remainingMs <= 0) {
    modelCooldownUntil.delete(model);
    persistCooldowns();
    return null;
  }
  return { scope: info.scope, remainingMs };
}

export function isTtsModelCoolingDown(endpoint: '/api/tts/line' | '/api/tts/dialogue'): boolean {
  return Boolean(getTtsModelCooldownInfo(endpoint));
}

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

  // Purge legacy v1/v2 device caches so only verified Gemini AI clips remain stored
  for (const legacyName of LEGACY_DB_NAMES) {
    try {
      window.indexedDB.deleteDatabase(legacyName);
    } catch {
      // ignore
    }
  }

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
  timeoutMs = 12000,
  options?: { cacheOnly?: boolean; background?: boolean }
): Promise<{ url: string; fromCache: boolean; elapsedMs: number; serverCacheHit?: boolean }> {
  hydrateCooldowns();
  const cacheKey = makeTtsCacheKey(endpoint, body);

  // 1) Instant in-memory Object URL hit
  const memHit = memoryUrlMap.get(cacheKey);
  if (memHit) {
    return { url: memHit, fromCache: true, elapsedMs: 0, serverCacheHit: true };
  }

  // 2) Persistent IndexedDB hit on user device
  const idbBlob = await idbGetBlob(cacheKey);
  if (idbBlob) {
    const url = URL.createObjectURL(idbBlob);
    memoryUrlMap.set(cacheKey, url);
    return { url, fromCache: true, elapsedMs: 1, serverCacheHit: true };
  }

  // If this specific model is cooling down (e.g. daily Free Tier limit reached),
  // still check the server disk cache once via cacheOnly so cached MP3s always play.
  const modelCooling = isTtsModelCoolingDown(endpoint);
  const effectiveCacheOnly = Boolean(options?.cacheOnly || modelCooling);
  const isForegroundLive = !effectiveCacheOnly && !options?.background;

  const inFlightKey = effectiveCacheOnly ? `cache:${cacheKey}` : cacheKey;
  const existing = inFlightMap.get(inFlightKey);
  if (existing && !signal) {
    const t0 = performance.now();
    const url = await existing;
    if (!url) {
      const info = modelCooldownUntil.get(modelForEndpoint(endpoint));
      throw new TtsQuotaExhaustedError(
        modelForEndpoint(endpoint),
        info?.scope || 'minute',
        Math.max(0, (info?.until || 0) - Date.now()),
        'Audio not cached locally yet.'
      );
    }
    return { url, fromCache: false, elapsedMs: performance.now() - t0 };
  }

  const startedAt = performance.now();
  let serverCacheHit = false;
  const runFetch = async (): Promise<string | null> => {
    if (isForegroundLive) {
      activeForegroundCount += 1;
      lastForegroundAt = Date.now();
    }
    const reqController = new AbortController();
    const onOuterAbort = () => reqController.abort();
    if (signal) signal.addEventListener('abort', onOuterAbort, { once: true });
    const timer = window.setTimeout(() => reqController.abort(), timeoutMs);

    try {
      const payload = effectiveCacheOnly ? { ...body, cacheOnly: true } : body;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveCacheOnly ? { 'X-TTS-Cache-Only': '1' } : {}),
        },
        body: JSON.stringify(payload),
        signal: reqController.signal,
      });
      if (res.status === 204) {
        return null;
      }
      if (!res.ok) {
        let errText = `HTTP ${res.status}`;
        let quotaModel = modelForEndpoint(endpoint);
        let quotaScope: 'daily' | 'minute' = 'minute';
        let retryAfterMs = 15_000;
        let quotaExhausted = res.status === 429;
        try {
          const j = (await res.json()) as {
            error?: string;
            quotaExhausted?: boolean;
            model?: string;
            scope?: 'daily' | 'minute';
            retryAfterMs?: number;
          };
          if (j?.error) errText = j.error;
          if (typeof j?.quotaExhausted === 'boolean') quotaExhausted = j.quotaExhausted;
          if (j?.model) quotaModel = j.model;
          if (j?.scope) quotaScope = j.scope;
          if (typeof j?.retryAfterMs === 'number' && j.retryAfterMs > 0) retryAfterMs = j.retryAfterMs;
        } catch {
          // ignore
        }
        if (quotaExhausted || /429|resource_exhausted|quota|rate limit/i.test(errText)) {
          const inferredScope: 'daily' | 'minute' =
            /per\s+day|rpd|requests?\s+per\s+day/i.test(errText) ? 'daily' : quotaScope;
          const inferredRetry =
            inferredScope === 'daily' ? Math.max(retryAfterMs, 30 * 60_000) : Math.min(retryAfterMs, 20_000);
          setTtsModelCooldown(quotaModel, inferredRetry, inferredScope);
          throw new TtsQuotaExhaustedError(quotaModel, inferredScope, inferredRetry, errText);
        }
        throw new Error(errText);
      }
      serverCacheHit = res.headers.get('X-TTS-Cache') === 'HIT';
      const source = res.headers.get('X-TTS-Source');
      const contentType = (res.headers.get('Content-Type') || '').toLowerCase();
      const blob = await res.blob();
      // Only ever persist verified Gemini AI-rendered audio blobs (> 1 KB) in device cache
      if (source !== 'gemini' || !contentType.startsWith('audio/') || blob.size <= 1024) {
        throw new Error('Rejected non-AI or invalid audio clip from cache.');
      }
      await idbPutBlob(cacheKey, blob);
      const url = URL.createObjectURL(blob);
      memoryUrlMap.set(cacheKey, url);
      return url;
    } finally {
      window.clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onOuterAbort);
      if (isForegroundLive) {
        activeForegroundCount = Math.max(0, activeForegroundCount - 1);
        lastForegroundAt = Date.now();
      }
    }
  };

  if (!signal) {
    const promise = runFetch().finally(() => {
      inFlightMap.delete(inFlightKey);
    });
    inFlightMap.set(inFlightKey, promise);
    const url = await promise;
    if (!url) {
      const info = modelCooldownUntil.get(modelForEndpoint(endpoint));
      throw new TtsQuotaExhaustedError(
        modelForEndpoint(endpoint),
        info?.scope || 'minute',
        Math.max(0, (info?.until || 0) - Date.now()),
        'Audio not cached on server yet.'
      );
    }
    return { url, fromCache: false, elapsedMs: performance.now() - startedAt, serverCacheHit };
  }

  const url = await runFetch();
  if (!url) {
    const info = modelCooldownUntil.get(modelForEndpoint(endpoint));
    throw new TtsQuotaExhaustedError(
      modelForEndpoint(endpoint),
      info?.scope || 'minute',
      Math.max(0, (info?.until || 0) - Date.now()),
      'Audio not cached on server yet.'
    );
  }
  return { url, fromCache: false, elapsedMs: performance.now() - startedAt, serverCacheHit };
}

function collectAllUniqueRequests(preferredLevel: JlptLevel | 'ALL' = 'ALL'): QueuedTtsItem[] {
  const questions: ListeningQuestion[] = [
    ...LISTENING_BANK,
    ...LISTENING_N4_BANK,
    ...LISTENING_N3_BANK,
    ...LISTENING_N3_EXTRA,
    ...LISTENING_N2_BANK,
    ...LISTENING_N2_EXTRA,
    ...LISTENING_N1_BANK,
    ...LISTENING_N1_EXTRA,
    ...loadCustomListeningQuestions(),
  ];

  const byKey = new Map<string, QueuedTtsItem>();
  for (const q of questions) {
    const segments = buildListeningSegments(q, false);
    for (const seg of segments) {
      const spec = segmentToTtsRequest(seg);
      const key = makeTtsCacheKey(spec.endpoint, spec.body);
      if (!byKey.has(key)) {
        byKey.set(key, { key, spec, level: q.level });
      }
    }
  }

  const all = Array.from(byKey.values());
  // Prioritize matching level AND multi-speaker expressive dialogues first
  return all.sort((a, b) => {
    const aLevel = preferredLevel === 'ALL' ? 0 : a.level === preferredLevel ? 0 : 1;
    const bLevel = preferredLevel === 'ALL' ? 0 : b.level === preferredLevel ? 0 : 1;
    if (aLevel !== bLevel) return aLevel - bLevel;
    const aDlg = a.spec.endpoint === '/api/tts/dialogue' ? 0 : 1;
    const bDlg = b.spec.endpoint === '/api/tts/dialogue' ? 0 : 1;
    return aDlg - bDlg;
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function prioritizeListeningLevel(level: JlptLevel | 'ALL'): void {
  priorityLevel = level;
  if (typeof window === 'undefined') return;
  if (!prefetchStarted && !prefetchRunning && !statsState.done) {
    startSilentListeningPrefetch(400, level);
  }
}

export async function preloadQuestionAudio(
  q: ListeningQuestion,
  readPrintedChoices = false
): Promise<void> {
  if (typeof window === 'undefined' || !navigator.onLine) return;

  const segments = buildListeningSegments(q, readPrintedChoices);
  const targets = segments
    .map((seg) => {
      const spec = segmentToTtsRequest(seg);
      return { spec, key: makeTtsCacheKey(spec.endpoint, spec.body) };
    })
    .filter((item) => !memoryUrlMap.has(item.key));

  if (targets.length === 0) return;

  // Cache-only preload: pulls already-synthesized MP3s from the server instantly without burning daily Free Tier quota
  const results = await Promise.allSettled(
    targets.map((item) =>
      fetchAndCacheTtsUrl(item.spec.endpoint, item.spec.body, undefined, 10000, { cacheOnly: true })
    )
  );

  let newlyAdded = 0;
  for (const r of results) {
    if (r.status === 'fulfilled' && !r.value.fromCache) {
      newlyAdded += 1;
    }
  }
  if (newlyAdded > 0) {
    statsState = {
      ...statsState,
      cachedCount: Math.min(
        statsState.totalTarget || statsState.cachedCount + newlyAdded,
        statsState.cachedCount + newlyAdded
      ),
    };
    emitStats();
  }
}

export function startSilentListeningPrefetch(
  initialDelayMs = 2000,
  preferredLevel?: JlptLevel | 'ALL'
): void {
  if (preferredLevel) priorityLevel = preferredLevel;
  if (typeof window === 'undefined' || prefetchStarted || prefetchRunning) return;
  prefetchStarted = true;
  prefetchRunning = true;

  void (async () => {
    try {
      await sleep(initialDelayMs);
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        prefetchStarted = false;
        return;
      }

      // Sync any active server-side per-model quota cooldowns silently
      try {
        const qRes = await fetch('/api/tts/quota');
        if (qRes.ok) {
          const data = (await qRes.json()) as {
            cooldowns?: Record<string, { retryAfterMs?: number }>;
          };
          if (data?.cooldowns) {
            for (const [model, info] of Object.entries(data.cooldowns)) {
              if (typeof info?.retryAfterMs === 'number' && info.retryAfterMs > 0) {
                setTtsModelCooldown(model, info.retryAfterMs);
              }
            }
          }
        }
      } catch {
        // ignore
      }

      const initialQueue = collectAllUniqueRequests(priorityLevel);
      const existingKeys = await idbGetAllKeys();
      const missingMap = new Map<string, QueuedTtsItem>();
      for (const item of initialQueue) {
        if (!existingKeys.has(item.key)) {
          missingMap.set(item.key, item);
        }
      }

      statsState = {
        cachedCount: initialQueue.length - missingMap.size,
        totalTarget: initialQueue.length,
        isPrefetching: missingMap.size > 0,
        rateLimited:
          isTtsModelCoolingDown('/api/tts/line') || isTtsModelCoolingDown('/api/tts/dialogue'),
        done: missingMap.size === 0,
      };
      emitStats();

      if (missingMap.size === 0) return;

      // Pass 1 (instant, zero quota): download every clip already compressed & cached on the server disk
      const uncachedQueue: QueuedTtsItem[] = [];
      while (missingMap.size > 0) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          break;
        }

        let nextItem: QueuedTtsItem | undefined;
        if (priorityLevel !== 'ALL') {
          for (const candidate of missingMap.values()) {
            if (candidate.level === priorityLevel) {
              nextItem = candidate;
              break;
            }
          }
        }
        if (!nextItem) {
          nextItem = missingMap.values().next().value;
        }
        if (!nextItem) break;
        missingMap.delete(nextItem.key);

        if (memoryUrlMap.has(nextItem.key)) {
          statsState = {
            ...statsState,
            cachedCount: Math.min(statsState.totalTarget, statsState.cachedCount + 1),
          };
          continue;
        }

        try {
          await fetchAndCacheTtsUrl(nextItem.spec.endpoint, nextItem.spec.body, undefined, 8000, {
            cacheOnly: true,
          });
          statsState = {
            ...statsState,
            cachedCount: Math.min(statsState.totalTarget, statsState.cachedCount + 1),
          };
          emitStats();
          await sleep(15);
        } catch {
          // Cache miss (204) — queue for silent background Gemini AI trickle-generation
          uncachedQueue.push(nextItem);
        }
      }

      // Pass 2 (silent background trickle-generation): render uncached Gemini AI audio gently
      // without requiring the user to open JLPT questions. Expressive multi-speaker dialogues first!
      const dailyExhaustedModels = new Set<string>();
      const retriesByKey = new Map<string, number>();

      const pickNextBackgroundItem = (): QueuedTtsItem | null => {
        const eligible: { item: QueuedTtsItem; index: number }[] = [];
        for (let i = 0; i < uncachedQueue.length; i++) {
          const item = uncachedQueue[i];
          const model = modelForEndpoint(item.spec.endpoint);
          if (dailyExhaustedModels.has(model)) continue;
          const cd = getTtsModelCooldownInfo(item.spec.endpoint);
          if (cd?.scope === 'daily') {
            dailyExhaustedModels.add(model);
            continue;
          }
          eligible.push({ item, index: i });
        }
        if (eligible.length === 0) return null;

        eligible.sort((a, b) => {
          const aCooling = isTtsModelCoolingDown(a.item.spec.endpoint) ? 1 : 0;
          const bCooling = isTtsModelCoolingDown(b.item.spec.endpoint) ? 1 : 0;
          if (aCooling !== bCooling) return aCooling - bCooling;

          const aDlg = a.item.spec.endpoint === '/api/tts/dialogue' ? 0 : 1;
          const bDlg = b.item.spec.endpoint === '/api/tts/dialogue' ? 0 : 1;
          if (aDlg !== bDlg) return aDlg - bDlg;

          const aLvl = priorityLevel === 'ALL' ? 0 : a.item.level === priorityLevel ? 0 : 1;
          const bLvl = priorityLevel === 'ALL' ? 0 : b.item.level === priorityLevel ? 0 : 1;
          return aLvl - bLvl;
        });

        const chosen = eligible[0];
        uncachedQueue.splice(chosen.index, 1);
        return chosen.item;
      };

      let consecutiveMinuteWaits = 0;
      while (uncachedQueue.length > 0) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) break;

        // Always yield immediately if the user is actively loading/playing a question
        while (activeForegroundCount > 0 || Date.now() - lastForegroundAt < 5000) {
          await sleep(1500);
          if (typeof navigator !== 'undefined' && !navigator.onLine) break;
        }
        if (typeof navigator !== 'undefined' && !navigator.onLine) break;

        const nextBg = pickNextBackgroundItem();
        if (!nextBg) break;

        // Skip silently if user or another call already cached it in memory/IDB
        if (memoryUrlMap.has(nextBg.key)) {
          statsState = {
            ...statsState,
            cachedCount: Math.min(statsState.totalTarget, statsState.cachedCount + 1),
          };
          emitStats();
          continue;
        }

        const cd = getTtsModelCooldownInfo(nextBg.spec.endpoint);
        if (cd?.scope === 'minute') {
          if (consecutiveMinuteWaits >= 3) break;
          consecutiveMinuteWaits += 1;
          uncachedQueue.push(nextBg);
          await sleep(Math.min(cd.remainingMs + 1500, 22_000));
          continue;
        }
        consecutiveMinuteWaits = 0;

        const timeout = nextBg.spec.endpoint === '/api/tts/dialogue' ? 35000 : 20000;
        try {
          await fetchAndCacheTtsUrl(nextBg.spec.endpoint, nextBg.spec.body, undefined, timeout, {
            background: true,
          });
          statsState = {
            ...statsState,
            cachedCount: Math.min(statsState.totalTarget, statsState.cachedCount + 1),
          };
          emitStats();
          // Gentle spacing between live Gemini TTS calls to stay under Free Tier RPM
          await sleep(nextBg.spec.endpoint === '/api/tts/dialogue' ? 10_000 : 12_000);
        } catch (err) {
          if (err instanceof TtsQuotaExhaustedError) {
            if (err.scope === 'daily') {
              dailyExhaustedModels.add(err.model);
              statsState = {
                ...statsState,
                rateLimited: true,
              };
              emitStats();
            } else {
              const retries = (retriesByKey.get(nextBg.key) || 0) + 1;
              if (retries <= 2) {
                retriesByKey.set(nextBg.key, retries);
                uncachedQueue.push(nextBg);
              }
              await sleep(Math.min(err.retryAfterMs + 1500, 22_000));
            }
          } else {
            // Brief pause on transient timeout/network blip, skip this item silently for now
            await sleep(4_000);
          }
        }
      }

      statsState = {
        ...statsState,
        isPrefetching: false,
        rateLimited:
          isTtsModelCoolingDown('/api/tts/line') || isTtsModelCoolingDown('/api/tts/dialogue'),
        done: statsState.cachedCount >= statsState.totalTarget,
      };
      emitStats();
    } finally {
      prefetchRunning = false;
    }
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
