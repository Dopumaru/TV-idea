export interface UpstreamOpts {
  userAgent?: string;
  referrer?: string;
}

/** Monta a URL do proxy (relativa ao próprio app) para um recurso remoto. */
export function proxyUrl(url: string, opts: UpstreamOpts = {}): string {
  const p = new URLSearchParams({ url });
  if (opts.userAgent) p.set('ua', opts.userAgent);
  if (opts.referrer) p.set('ref', opts.referrer);
  return `/api/proxy?${p}`;
}

export function isHlsPlaylist(body: string): boolean {
  return body.trimStart().startsWith('#EXTM3U') && body.includes('#EXT-X-');
}

/**
 * Reescreve uma playlist HLS para que variantes, segmentos, chaves e legendas
 * também passem pelo proxy (links relativos são resolvidos contra `baseUrl`).
 */
export function rewritePlaylist(body: string, baseUrl: string, opts: UpstreamOpts = {}): string {
  const wrap = (ref: string) => {
    try {
      return proxyUrl(new URL(ref, baseUrl).href, opts);
    } catch {
      return ref;
    }
  };
  return body
    .split(/\r?\n/)
    .map((line) => {
      const t = line.trim();
      if (!t) return line;
      if (t.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (_m, uri: string) => `URI="${wrap(uri)}"`);
      return wrap(t);
    })
    .join('\n');
}
