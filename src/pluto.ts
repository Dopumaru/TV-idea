// Catálogo sob demanda da Pluto TV Brasil, servido pela função /api/pluto.
import { fetchWithTimeout } from './api';

export interface VodItem {
  id: string;
  type: 'movie' | 'series';
  name: string;
  summary?: string;
  rating?: string;
  genre?: string;
  minutes?: number;
  poster?: string;
  image?: string;
  seasons?: number;
}

export interface VodCatalog {
  categories: { id: string; name: string; items: string[] }[];
  items: Record<string, VodItem>;
  /** País detectado pela Pluto TV (esperado: BR). */
  country?: string;
}

export interface VodEpisode {
  id: string;
  name: string;
  number?: number;
  description?: string;
  minutes?: number;
  image?: string;
}

export interface VodSeason {
  number: number;
  episodes: VodEpisode[];
}

function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  return fetchWithTimeout(url, (r) => r.json() as Promise<T>, signal, 30000);
}

export const fetchCatalog = (signal?: AbortSignal) => getJson<VodCatalog>('/api/pluto?catalog=br', signal);

export const fetchSeasons = (seriesId: string, signal?: AbortSignal) =>
  getJson<{ seasons: VodSeason[] }>(`/api/pluto?series=${encodeURIComponent(seriesId)}`, signal).then((r) => r.seasons);

export const streamUrl = (id: string) => `/api/pluto?episode=${encodeURIComponent(id)}`;

/** Busca sem acento e sem diferenciar maiúsculas. */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function searchCatalog(catalog: VodCatalog, query: string): VodItem[] {
  const q = normalize(query.trim());
  if (!q) return [];
  return Object.values(catalog.items).filter((i) => normalize(i.name).includes(q));
}

export function formatMinutes(min?: number): string | undefined {
  if (!min) return undefined;
  const h = Math.floor(min / 60);
  return h ? `${h}h${String(min % 60).padStart(2, '0')}` : `${min} min`;
}

/** "A16" → "16 anos", "L" → "Livre". */
export function formatRating(r?: string): string | undefined {
  if (!r) return undefined;
  if (/^l$/i.test(r)) return 'Livre';
  const m = r.match(/(\d+)/);
  return m ? `${m[1]} anos` : r;
}
