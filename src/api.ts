import { proxyUrl } from '../api/_lib/hls';
import type { Stream } from './m3u';

export interface CheckResult {
  ok: boolean;
  reason?: string;
}

/**
 * O navegador não consegue tocar direto quando o link é http num site https
 * (mixed content) ou quando o servidor exige User-Agent/Referer próprios.
 */
export function needsProxy(s: Stream): boolean {
  const mixed = location.protocol === 'https:' && s.url.startsWith('http:');
  return mixed || Boolean(s.userAgent || s.referrer);
}

/** URLs a tentar para um stream, na ordem: direto (se possível) e via proxy. */
export function playbackUrls(s: Stream): string[] {
  const proxied = proxyUrl(s.url, s);
  return needsProxy(s) ? [proxied] : [s.url, proxied];
}

export function fetchViaProxy(url: string, init?: RequestInit): Promise<Response> {
  return fetch(proxyUrl(url), init);
}

export class ApiUnavailable extends Error {}

export async function checkStreams(streams: Stream[], signal?: AbortSignal): Promise<Record<string, CheckResult>> {
  const res = await fetch('/api/check', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ streams }),
    signal,
  });
  if (res.status === 404 || res.status === 405) throw new ApiUnavailable();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return ((await res.json()) as { results: Record<string, CheckResult> }).results;
}
