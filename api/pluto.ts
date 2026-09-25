import { proxyUrl } from './_lib/hls.js';
import { channelStreamUrl, channelsM3U, episodeStreamUrl, session, vodCatalog, vodSeasons } from './_lib/pluto.js';

const REGION = 'br';
const ID = /^[a-f0-9]{24}$/i;

/**
 * Pluto TV Brasil:
 *   ?playlist=br   playlist M3U dos canais ao vivo
 *   ?channel=ID    redireciona para o stream do canal (sessão sempre válida)
 *   ?episode=ID    redireciona para o stream de um filme/episódio
 *   ?catalog=br    catálogo sob demanda (filmes e séries) por categoria
 *   ?series=ID     temporadas e episódios de uma série
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const q = url.searchParams;
  try {
    if (q.has('playlist')) {
      // Links estáveis para o próprio app: o token da Pluto é gerado só na hora de tocar.
      const m3u = await channelsM3U(REGION, (id) => `${url.origin}/api/pluto?channel=${id}`);
      return new Response(m3u, {
        headers: { 'content-type': 'audio/x-mpegurl; charset=utf-8', 'cache-control': 's-maxage=1800, stale-while-revalidate=3600' },
      });
    }

    const channel = q.get('channel');
    const episode = q.get('episode');
    if (channel || episode) {
      const id = (channel ?? episode)!;
      if (!ID.test(id)) return json(400, { error: 'id inválido' });
      const s = await session(REGION);
      const target = channel ? channelStreamUrl(id, s) : episodeStreamUrl(id, s);
      // As playlists da Pluto só liberam CORS para pluto.tv: passam pelo proxy,
      // mas os segmentos (CDN com CORS aberto) vão direto para o navegador.
      return new Response(null, {
        status: 302,
        headers: { location: proxyUrl(target, { directSegments: true }), 'cache-control': 'no-store' },
      });
    }

    if (q.has('catalog')) {
      const [catalog, s] = await Promise.all([vodCatalog(REGION), session(REGION)]);
      // Informa o país detectado: fora do Brasil o catálogo vem em outro idioma.
      return json(200, { ...catalog, country: s.country }, 's-maxage=3600, stale-while-revalidate=86400');
    }

    const series = q.get('series');
    if (series) {
      if (!ID.test(series)) return json(400, { error: 'id inválido' });
      return json(200, { seasons: await vodSeasons(series, REGION) }, 's-maxage=3600, stale-while-revalidate=86400');
    }

    return json(400, { error: 'parâmetro ausente' });
  } catch (e) {
    return json(502, { error: `Pluto TV indisponível: ${(e as Error).message}` });
  }
}

function json(status: number, body: unknown, cache = 'no-store'): Response {
  return Response.json(body, { status, headers: { 'cache-control': cache } });
}
