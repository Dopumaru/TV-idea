import { gunzipSync } from 'node:zlib';

// Integração com a Pluto TV (gratuita, com anúncios), no mesmo formato do addon
// slyguy.pluto.tv.provider: a sessão vem de boot.pluto.tv e os dados dos canais
// do projeto i.mjh.nz (github.com/matthuisman/i.mjh.nz).

const CHANNELS_URLS = [
  'https://raw.githubusercontent.com/matthuisman/i.mjh.nz/master/PlutoTV/.channels.json.gz',
  'https://i.mjh.nz/PlutoTV/.channels.json.gz',
];
const STITCHER = 'https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv';
const SESSION_TTL_MS = 20 * 60 * 1000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

export interface PlutoChannel {
  chno: number;
  name: string;
  group: string;
  logo?: string;
  description?: string;
}

interface Region {
  name: string;
  headers?: Record<string, string>;
  channels: Record<string, PlutoChannel>;
}

interface ChannelData {
  regions: Record<string, Region>;
}

export interface Session {
  token: string;
  stitcherParams: string;
  stitcher: string;
  headers: Record<string, string>;
}

let sessionCache: { region: string; at: number; session: Session } | null = null;
let dataCache: { at: number; data: ChannelData } | null = null;

async function fetchOk(url: string, init: RequestInit = {}, timeoutMs = 10000): Promise<Response> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`${new URL(url).host}: HTTP ${res.status}`);
  return res;
}

export async function channelData(): Promise<ChannelData> {
  if (dataCache && Date.now() - dataCache.at < 30 * 60 * 1000) return dataCache.data;
  let lastError: unknown;
  for (const url of CHANNELS_URLS) {
    try {
      const buf = Buffer.from(await (await fetchOk(url)).arrayBuffer());
      const data = JSON.parse(gunzipSync(buf).toString('utf8')) as ChannelData;
      dataCache = { at: Date.now(), data };
      return data;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

/** Cabeçalhos da região (o i.mjh.nz informa um IP do país em x-forwarded-for). */
export async function regionHeaders(region: string): Promise<Record<string, string>> {
  return (await channelData()).regions[region]?.headers ?? {};
}

export async function session(region: string): Promise<Session> {
  if (sessionCache?.region === region && Date.now() - sessionCache.at < SESSION_TTL_MS) return sessionCache.session;
  const headers = await regionHeaders(region);
  const id = crypto.randomUUID();
  const params = new URLSearchParams({
    deviceId: id,
    deviceMake: 'Chrome',
    deviceType: 'web',
    deviceVersion: '140.0.0',
    deviceModel: 'web',
    DNT: '0',
    appName: 'web',
    appVersion: '7.2.0-57e9a96fe7f66354de7957efff20f469e6772404',
    serverSideAds: 'false',
    drmCapabilities: 'widevine:L3',
    clientID: id,
    clientModelNumber: '1.0.0',
  });
  const boot = (await (
    await fetchOk(`https://boot.pluto.tv/v4/start?${params}`, { headers: { 'user-agent': UA, ...headers } })
  ).json()) as { sessionToken: string; stitcherParams: string; servers?: { stitcher?: string } };
  const s: Session = {
    token: boot.sessionToken,
    stitcherParams: boot.stitcherParams,
    stitcher: boot.servers?.stitcher || STITCHER,
    headers,
  };
  sessionCache = { region, at: Date.now(), session: s };
  return s;
}

export function channelStreamUrl(id: string, s: Session): string {
  return `${STITCHER}/v2/stitch/hls/channel/${id}/master.m3u8?${s.stitcherParams}&jwt=${s.token}&masterJWTPassthrough=true&includeExtendedEvents=true`;
}

const attr = (v: string) => v.replace(/"/g, "'");

/** Playlist M3U dos canais ao vivo de uma região; `urlFor` dá o link de cada canal. */
export async function channelsM3U(region: string, urlFor: (id: string) => string): Promise<string> {
  const data = await channelData();
  const r = data.regions[region];
  if (!r) throw new Error(`Região desconhecida: ${region}`);
  const lines = ['#EXTM3U'];
  const entries = Object.entries(r.channels).sort(([, a], [, b]) => a.chno - b.chno);
  for (const [id, c] of entries) {
    lines.push(
      `#EXTINF:-1 tvg-id="${id}" tvg-chno="${c.chno}" tvg-logo="${attr(c.logo ?? '')}" group-title="${attr(c.group)}",${c.name}`,
      urlFor(id),
    );
  }
  return `${lines.join('\n')}\n`;
}

// ---------- Sob demanda (filmes e séries) ----------

const VOD = 'https://service-vod.clusters.pluto.tv/v4/vod';

interface RawImage {
  path?: string;
}
interface RawCover {
  aspectRatio?: string;
  url?: string;
}
interface RawItem {
  _id: string;
  name: string;
  type: 'movie' | 'series' | 'episode';
  summary?: string;
  description?: string;
  rating?: string;
  genre?: string;
  duration?: number;
  number?: number;
  covers?: RawCover[];
  featuredImage?: RawImage;
  poster16_9?: RawImage;
  seasonsNumbers?: number[];
}

export interface VodItem {
  id: string;
  type: 'movie' | 'series';
  name: string;
  summary?: string;
  rating?: string;
  genre?: string;
  /** Minutos (filmes). */
  minutes?: number;
  poster?: string;
  image?: string;
  seasons?: number;
}

export interface VodCatalog {
  categories: { id: string; name: string; items: string[] }[];
  items: Record<string, VodItem>;
}

export interface VodEpisode {
  id: string;
  name: string;
  number?: number;
  description?: string;
  minutes?: number;
  image?: string;
}

async function vodGet<T>(path: string, region: string): Promise<T> {
  const s = await session(region);
  const res = await fetchOk(`${VOD}${path}`, {
    headers: { 'user-agent': UA, authorization: `Bearer ${s.token}`, ...s.headers },
  }, 15000);
  return (await res.json()) as T;
}

const cover = (i: RawItem, ratio: string) => i.covers?.find((c) => c.aspectRatio === ratio)?.url;
const minutes = (ms?: number) => (ms ? Math.round(ms / 60000) : undefined);

export function toVodItem(i: RawItem): VodItem {
  return {
    id: i._id,
    type: i.type === 'series' ? 'series' : 'movie',
    name: i.name,
    summary: i.summary || i.description,
    rating: i.rating,
    genre: i.genre,
    minutes: i.type === 'movie' ? minutes(i.duration) : undefined,
    poster: cover(i, '347:500'),
    image: i.poster16_9?.path || cover(i, '16:9') || i.featuredImage?.path,
    seasons: i.seasonsNumbers?.length || undefined,
  };
}

/** Catálogo completo por categoria; itens repetidos entre categorias são guardados uma vez. */
export async function vodCatalog(region: string): Promise<VodCatalog> {
  const data = await vodGet<{ categories: { _id: string; name: string; items?: RawItem[] }[] }>(
    '/categories?includeItems=true&itemOffset=10000&offset=1000&page=1&sort=number%3Aasc',
    region,
  );
  const items: Record<string, VodItem> = {};
  const categories = data.categories
    .filter((c) => c.items?.length)
    .map((c) => ({
      id: c._id,
      name: c.name,
      items: [
        ...new Set(
          c.items!.map((i) => {
            items[i._id] ??= toVodItem(i);
            return i._id;
          }),
        ),
      ],
    }));
  return { categories, items };
}

export async function vodSeasons(seriesId: string, region: string): Promise<{ number: number; episodes: VodEpisode[] }[]> {
  const data = await vodGet<{ seasons?: { number: number; episodes?: RawItem[] }[] }>(
    `/series/${encodeURIComponent(seriesId)}/seasons?offset=1000&page=1`,
    region,
  );
  return (data.seasons ?? []).map((s) => ({
    number: s.number,
    episodes: (s.episodes ?? []).map((e) => ({
      id: e._id,
      name: e.name,
      number: e.number,
      description: e.description || e.summary,
      minutes: minutes(e.duration),
      image: e.poster16_9?.path || cover(e, '16:9'),
    })),
  }));
}

export function episodeStreamUrl(id: string, s: Session): string {
  return `${s.stitcher}/v2/stitch/hls/episode/${id}/master.m3u8?${s.stitcherParams}&jwt=${s.token}&masterJWTPassthrough=true`;
}
