import { isHlsPlaylist, rewritePlaylist } from './_lib/hls.js';
import { fetchUpstream, parseTarget } from './_lib/upstream.js';

const CORS = { 'access-control-allow-origin': '*' };

/**
 * Proxy de streams: resolve CORS, "mixed content" (links http em site https) e
 * cabeçalhos exigidos pelo servidor. Playlists HLS são reescritas para que os
 * segmentos também passem por aqui.
 */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const target = parseTarget(params.get('url'));
  if (!target) return text(400, 'URL inválida');
  const opts = {
    userAgent: params.get('ua') ?? undefined,
    referrer: params.get('ref') ?? undefined,
    directSegments: params.get('seg') === 'direct',
  };

  let upstream: Response;
  try {
    upstream = await fetchUpstream(target, { ...opts, timeoutMs: 15000, range: request.headers.get('range') });
  } catch (e) {
    return text(504, `Falha ao acessar a origem: ${(e as Error).name}`);
  }

  const type = upstream.headers.get('content-type') ?? '';
  if (type.includes('html')) return text(415, 'Conteúdo não suportado');

  const looksLikePlaylist = /mpegurl|text\/plain/i.test(type) || /\.m3u8?$/i.test(target.pathname);
  if (looksLikePlaylist && upstream.ok) {
    const body = await upstream.text();
    if (isHlsPlaylist(body)) {
      return new Response(rewritePlaylist(body, upstream.url || target.href, opts), {
        status: 200,
        headers: { ...CORS, 'content-type': 'application/vnd.apple.mpegurl', 'cache-control': 'no-store' },
      });
    }
    return new Response(body, {
      status: upstream.status,
      headers: { ...CORS, 'content-type': type || 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  const headers = new Headers(CORS);
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  headers.set('cache-control', upstream.ok ? 'public, max-age=30' : 'no-store');
  return new Response(upstream.body, { status: upstream.status, headers });
}

function text(status: number, msg: string): Response {
  return new Response(msg, { status, headers: { ...CORS, 'content-type': 'text/plain; charset=utf-8' } });
}
