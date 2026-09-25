export interface UpstreamOpts {
  userAgent?: string;
  referrer?: string;
  /**
   * Só as playlists passam pelo proxy; segmentos e chaves vão direto do navegador
   * para o CDN (quando ele libera CORS), economizando tráfego do proxy.
   */
  directSegments?: boolean;
}

/** Monta a URL do proxy (relativa ao próprio app) para um recurso remoto. */
export function proxyUrl(url: string, opts: UpstreamOpts = {}): string {
  const p = new URLSearchParams({ url });
  if (opts.userAgent) p.set('ua', opts.userAgent);
  if (opts.referrer) p.set('ref', opts.referrer);
  if (opts.directSegments) p.set('seg', 'direct');
  return `/api/proxy?${p}`;
}

export function isHlsPlaylist(body: string): boolean {
  return body.trimStart().startsWith('#EXTM3U') && body.includes('#EXT-X-');
}

/**
 * Reescreve uma playlist HLS para que variantes, segmentos, chaves e legendas
 * também passem pelo proxy (links relativos são resolvidos contra `baseUrl`).
 * Com `directSegments`, numa playlist de mídia os segmentos e chaves viram
 * links absolutos diretos e só as playlists continuam no proxy.
 */
export function rewritePlaylist(body: string, baseUrl: string, opts: UpstreamOpts = {}): string {
  const isMedia = /^#EXTINF/m.test(body);
  const direct = Boolean(opts.directSegments && isMedia);
  const wrap = (ref: string) => {
    try {
      const abs = new URL(ref, baseUrl).href;
      return direct ? abs : proxyUrl(abs, opts);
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
