import type { UpstreamOpts } from './hls.js';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

/** Aceita só http(s) e, em produção, bloqueia endereços internos. */
export function parseTarget(raw: string | null): URL | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (process.env.VERCEL && isPrivateHost(u.hostname)) return null;
  return u;
}

export function isPrivateHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
  );
}

export function fetchUpstream(
  url: URL | string,
  opts: UpstreamOpts & { timeoutMs: number; range?: string | null; method?: string },
): Promise<Response> {
  const headers: Record<string, string> = { 'user-agent': opts.userAgent || BROWSER_UA, accept: '*/*' };
  if (opts.referrer) {
    headers.referer = opts.referrer;
    try {
      headers.origin = new URL(opts.referrer).origin;
    } catch {
      /* referrer inválido: envia só o referer */
    }
  }
  if (opts.range) headers.range = opts.range;
  return fetch(url, {
    method: opts.method ?? 'GET',
    headers,
    redirect: 'follow',
    signal: AbortSignal.timeout(opts.timeoutMs),
  });
}
