import { session } from './_lib/pluto.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

async function probe(url: string, init: RequestInit = {}) {
  const t = Date.now();
  try {
    const res = await fetch(url, { ...init, headers: { 'user-agent': UA, ...init.headers }, signal: AbortSignal.timeout(10000) });
    const text = await res.text();
    return { status: res.status, ms: Date.now() - t, finalUrl: res.url, text };
  } catch (e) {
    return { status: 0, ms: Date.now() - t, error: (e as Error).message, text: '' };
  }
}

const count = (html: string, re: RegExp) => new Set(html.match(re) ?? []).size;
const title = (html: string) => html.match(/<title[^>]*>([^<]*)/i)?.[1]?.trim();

/**
 * Diagnóstico rodando no servidor (São Paulo): mostra como os provedores gratuitos
 * enxergam o app, para decidir quais dá para integrar. Abra /api/diag no navegador.
 */
export async function GET(): Promise<Response> {
  const [pluto, plexGeo, plexHome, plexLive] = await Promise.all([
    session('br').then(
      (s) => ({ ok: true, country: s.country }),
      (e: Error) => ({ ok: false, error: e.message }),
    ),
    probe('https://plex.tv/api/v2/geoip', { headers: { accept: 'application/json' } }),
    probe('https://watch.plex.tv/pt-BR'),
    probe('https://watch.plex.tv/pt-BR/live-tv'),
  ]);

  let geo: unknown = plexGeo.error ?? plexGeo.status;
  try {
    const g = JSON.parse(plexGeo.text) as { code?: string; country?: string; city?: string };
    geo = { code: g.code, country: g.country, city: g.city };
  } catch {
    /* mantém o status */
  }

  const page = (p: Awaited<ReturnType<typeof probe>>) => ({
    status: p.status,
    ms: p.ms,
    finalUrl: p.finalUrl,
    title: title(p.text),
    // Indícios de bloqueio por país na página.
    unavailable: /not available in your (country|region)|não (está )?disponível no seu país|unavailable in your/i.test(p.text),
    // Quantos canais e títulos a página lista (estimativa do catálogo visto do Brasil).
    liveChannels: count(p.text, /\/live-tv\/channel\/[a-z0-9-]+/gi),
    movies: count(p.text, /\/movie\/[a-z0-9-]+/gi),
    shows: count(p.text, /\/show\/[a-z0-9-]+/gi),
    error: p.error,
  });

  return Response.json(
    {
      server: { region: process.env.VERCEL_REGION ?? null, plexGeoip: geo },
      pluto,
      plex: { home: page(plexHome), liveTv: page(plexLive) },
      generatedAt: new Date().toISOString(),
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
