import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiUnavailable, checkStreams, type CheckResult } from './api';
import type { Channel, Stream } from './m3u';
import { load, save } from './storage';

export type ChannelStatus = 'online' | 'offline' | 'unknown';

interface Cached extends CheckResult {
  t: number;
}

const KEY = 'stream-status';
const TTL = 3 * 60 * 60 * 1000;
const BATCH = 20;
const PARALLEL = 3;

/** Canais da Pluto TV (gerados pelo próprio app) transmitem 24h: não precisam de verificação. */
export const isPlutoStream = (url: string) => url.includes('/api/pluto?channel=');

function loadCache(): Record<string, Cached> {
  const now = Date.now();
  return Object.fromEntries(Object.entries(load<Record<string, Cached>>(KEY, {})).filter(([, v]) => now - v.t < TTL));
}

/** Verifica em segundo plano os streams dos canais exibidos e guarda o resultado por 3h. */
export function useStreamStatus(channels: Channel[]) {
  const [cache, setCache] = useState<Record<string, Cached>>(loadCache);
  const [checking, setChecking] = useState(false);
  const [apiAvailable, setApiAvailable] = useState(true);
  const cacheRef = useRef(cache);
  cacheRef.current = cache;

  const record = useCallback((results: Record<string, CheckResult>) => {
    const t = Date.now();
    setCache((prev) => {
      const next = { ...prev };
      for (const [url, r] of Object.entries(results)) next[url] = { ...r, t };
      save(KEY, next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!apiAvailable) return;
    const pending: Stream[] = channels.flatMap((c) => c.streams).filter((s) => !cacheRef.current[s.url] && !isPlutoStream(s.url));
    if (!pending.length) return;

    const ctrl = new AbortController();
    const batches: Stream[][] = [];
    for (let i = 0; i < pending.length; i += BATCH) batches.push(pending.slice(i, i + BATCH));

    setChecking(true);
    const worker = async () => {
      for (let b = batches.shift(); b && !ctrl.signal.aborted; b = batches.shift()) {
        try {
          record(await checkStreams(b, ctrl.signal));
        } catch (e) {
          if (e instanceof ApiUnavailable) {
            setApiAvailable(false);
            ctrl.abort();
          }
          // Outras falhas (rede, timeout): tenta de novo na próxima vez que a lista mudar.
        }
      }
    };
    // Espera o usuário parar de digitar/filtrar antes de disparar as verificações.
    const timer = setTimeout(() => {
      Promise.all(Array.from({ length: PARALLEL }, worker)).finally(() => {
        if (!ctrl.signal.aborted) setChecking(false);
      });
    }, 400);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
      setChecking(false);
    };
  }, [channels, apiAvailable, record]);

  const statusOf = useCallback(
    (c: Channel): ChannelStatus => {
      if (c.streams.some((s) => isPlutoStream(s.url))) return 'online';
      const results = c.streams.map((s) => cache[s.url]);
      if (results.some((r) => r?.ok)) return 'online';
      if (results.every((r) => r && !r.ok)) return 'offline';
      return 'unknown';
    },
    [cache],
  );

  const reasonOf = useCallback(
    (c: Channel) => c.streams.map((s) => cache[s.url]?.reason).find(Boolean),
    [cache],
  );

  return { statusOf, reasonOf, record, checking, apiAvailable };
}
