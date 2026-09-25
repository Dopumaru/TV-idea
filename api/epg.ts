import { gzipSync } from 'node:zlib';

/**
 * Guia de programação (epg.json da branch epg-data), servido pelo próprio app.
 * Com o repositório privado, o GitHub só entrega o arquivo com um token: configure
 * GITHUB_TOKEN na Vercel (token com leitura de "Contents" deste repositório).
 */
export async function GET(): Promise<Response> {
  const owner = process.env.VERCEL_GIT_REPO_OWNER || 'Dopumaru';
  const repo = process.env.VERCEL_GIT_REPO_SLUG || 'TV-idea';
  const token = process.env.GITHUB_TOKEN;
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/epg-data/epg.json`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const hint =
        res.status === 404 || res.status === 401
          ? token
            ? ' (o GITHUB_TOKEN não tem acesso a este repositório)'
            : ' (repositório privado? configure GITHUB_TOKEN na Vercel)'
          : '';
      return Response.json({ error: `GitHub respondeu ${res.status}${hint}` }, { status: 502, headers: { 'cache-control': 'no-store' } });
    }
    // Comprimido: o guia tem alguns MB e a Vercel limita o tamanho das respostas.
    const body = gzipSync(Buffer.from(await res.arrayBuffer()));
    return new Response(body, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-encoding': 'gzip',
        'cache-control': 's-maxage=3600, stale-while-revalidate=21600',
      },
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502, headers: { 'cache-control': 'no-store' } });
  }
}
