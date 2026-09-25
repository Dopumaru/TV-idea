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

/** Arquivo de vídeo comum (não HLS), que o navegador toca sozinho. */
export function isDirectVideo(url: string): boolean {
  try {
    return /\.(mp4|m4v|webm|mov)$/i.test(new URL(url, 'http://x').pathname);
  } catch {
    return false;
  }
}

/** URLs a tentar para um stream, na ordem: direto (se possível) e via proxy. */
export function playbackUrls(s: Stream): string[] {
  // Arquivos de vídeo inteiros nunca passam pelo proxy: um filme gastaria gigas da cota da Vercel.
  if (isDirectVideo(s.url)) return [s.url];
  const proxied = proxyUrl(s.url, s);
  return needsProxy(s) ? [proxied] : [s.url, proxied];
}

/**
 * Busca um recurso direto e, se falhar (CORS, erro, demora), pelo proxy do app.
 * Cada tentativa tem limite de tempo, incluindo a leitura do corpo, para uma
 * fonte que não responde não deixar a tela carregando para sempre.
 */
export async function fetchWithFallback<T>(
  url: string,
  read: (res: Response) => Promise<T>,
  signal?: AbortSignal,
  { directMs = 10000, proxyMs = 20000 } = {},
): Promise<T> {
  try {
    return await fetchWithTimeout(url, read, signal, directMs);
  } catch (e) {
    if (signal?.aborted) throw e;
    return fetchWithTimeout(proxyUrl(url), read, signal, proxyMs);
  }
}

/** Busca com limite de tempo (inclusive a leitura do corpo). */
export async function fetchWithTimeout<T>(url: string, read: (res: Response) => Promise<T>, signal: AbortSignal | undefined, ms: number) {
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort(signal?.reason);
  signal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => ctrl.abort(new DOMException('tempo esgotado', 'TimeoutError')), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await read(res);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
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
