// Filmes e séries de domínio público do Internet Archive (archive.org).
import { fetchViaProxy } from './api';

const API = 'https://archive.org';

export interface Category {
  id: string;
  label: string;
  query: string;
}

const PT = 'language:(portuguese OR por OR pt OR "pt-br" OR português OR portugues)';

export const CATEGORIES: Category[] = [
  {
    id: 'pt',
    label: 'Em português',
    query: `${PT} AND collection:(feature_films OR moviesandfilms OR classic_tv OR classic_cartoons OR animationandcartoons OR short_films)`,
  },
  { id: 'feature', label: 'Filmes clássicos', query: 'collection:feature_films' },
  { id: 'noir', label: 'Filme noir', query: 'collection:Film_Noir' },
  { id: 'scifi', label: 'Terror e ficção científica', query: 'collection:SciFi_Horror' },
  { id: 'comedy', label: 'Comédias', query: 'collection:Comedy_Films' },
  { id: 'cartoons', label: 'Desenhos clássicos', query: 'collection:classic_cartoons' },
  { id: 'tv', label: 'Séries clássicas de TV', query: 'collection:classic_tv' },
];

export interface SearchItem {
  id: string;
  title: string;
  year?: string;
}

export interface VideoFile {
  name: string;
  label: string;
  url: string;
}

export interface SubtitleFile {
  name: string;
  label: string;
  url: string;
  portuguese: boolean;
}

export interface ItemDetails {
  id: string;
  title: string;
  year?: string;
  description?: string;
  videos: VideoFile[];
  subtitles: SubtitleFile[];
}

export const PAGE_SIZE = 36;

/** Remove caracteres especiais da sintaxe de busca do archive.org. */
export function buildQuery(category: Category, text: string): string {
  const terms = text.replace(/[():"\\[\]{}^~*?!+&|/-]/g, ' ').trim();
  const parts = [`(${category.query})`, 'mediatype:movies', '-access-restricted-item:true'];
  if (terms) parts.push(`(${terms})`);
  return parts.join(' AND ');
}

export function thumbnailUrl(id: string): string {
  return `${API}/services/img/${encodeURIComponent(id)}`;
}

export function detailsPageUrl(id: string): string {
  return `${API}/details/${encodeURIComponent(id)}`;
}

function first(v: unknown): string | undefined {
  const x = Array.isArray(v) ? v[0] : v;
  return x === undefined || x === null ? undefined : String(x);
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    res = await fetchViaProxy(url, { signal });
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function searchItems(
  category: Category,
  text: string,
  page: number,
  signal?: AbortSignal,
): Promise<{ items: SearchItem[]; total: number }> {
  const p = new URLSearchParams({ q: buildQuery(category, text), rows: String(PAGE_SIZE), page: String(page), output: 'json' });
  for (const f of ['identifier', 'title', 'year']) p.append('fl[]', f);
  p.append('sort[]', 'downloads desc');
  const data = await getJson<{ response: { numFound: number; docs: Record<string, unknown>[] } }>(
    `${API}/advancedsearch.php?${p}`,
    signal,
  );
  return {
    total: data.response.numFound,
    items: data.response.docs.map((d) => ({
      id: String(d.identifier),
      title: first(d.title) ?? String(d.identifier),
      year: first(d.year),
    })),
  };
}

interface RawFile {
  name: string;
  format?: string;
  title?: string;
}

/** Formatos que o navegador toca, do melhor para o pior. */
const VIDEO_RANK = ['h.264', 'h.264 ia', '512kb mpeg4', 'mpeg4', 'webm', 'ogg video', 'hires mpeg4'];
const PLAYABLE_EXT = /\.(mp4|m4v|webm|ogv)$/i;

function fileUrl(id: string, name: string): string {
  return `${API}/download/${encodeURIComponent(id)}/${name.split('/').map(encodeURIComponent).join('/')}`;
}

function baseName(name: string): string {
  return name
    .replace(/\.[^./]+$/, '')
    .replace(/(\.ia|_512kb)$/i, '');
}

export function prettyName(name: string): string {
  return baseName(name.split('/').pop() ?? name)
    .replace(/[_.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Escolhe um arquivo tocável por vídeo (episódio), preferindo H.264. */
export function pickVideos(id: string, files: RawFile[]): VideoFile[] {
  const best = new Map<string, { file: RawFile; rank: number }>();
  for (const f of files) {
    if (!PLAYABLE_EXT.test(f.name)) continue;
    const idx = VIDEO_RANK.indexOf((f.format ?? '').toLowerCase());
    const rank = idx === -1 ? VIDEO_RANK.length : idx;
    const key = baseName(f.name);
    const cur = best.get(key);
    if (!cur || rank < cur.rank) best.set(key, { file: f, rank });
  }
  return [...best.values()]
    .map(({ file }) => ({ name: file.name, label: file.title || prettyName(file.name), url: fileUrl(id, file.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

const PT_SUB = /(^|[^a-z])(pt|por|ptbr|pt-br|pt_br|portugu[eê]s|brazilian|portuguese)([^a-z]|$)/i;

export function pickSubtitles(id: string, files: RawFile[]): SubtitleFile[] {
  return files
    .filter((f) => /\.(srt|vtt)$/i.test(f.name))
    .map((f) => {
      const portuguese = PT_SUB.test(f.name);
      return {
        name: f.name,
        url: fileUrl(id, f.name),
        portuguese,
        label: portuguese ? `Português (${prettyName(f.name)})` : prettyName(f.name),
      };
    })
    .sort((a, b) => Number(b.portuguese) - Number(a.portuguese));
}

/** Descrições do archive.org vêm em HTML; mostramos só o texto. */
export function stripHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n'), 'text/html');
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}

export async function getItem(id: string, signal?: AbortSignal): Promise<ItemDetails> {
  const data = await getJson<{ metadata?: Record<string, unknown>; files?: RawFile[] }>(
    `${API}/metadata/${encodeURIComponent(id)}`,
    signal,
  );
  if (!data.metadata) throw new Error('Item não encontrado');
  const m = data.metadata;
  const description = first(m.description);
  return {
    id,
    title: first(m.title) ?? id,
    year: first(m.year) ?? first(m.date)?.slice(0, 4),
    description: description ? stripHtml(description) : undefined,
    videos: pickVideos(id, data.files ?? []),
    subtitles: pickSubtitles(id, data.files ?? []),
  };
}

export function srtToVtt(srt: string): string {
  const body = srt
    .replace(/^\uFEFF/, '')
    .replace(/\r/g, '')
    .replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2');
  return body.startsWith('WEBVTT') ? body : `WEBVTT\n\n${body}`;
}

/** Legendas antigas costumam estar em Latin-1; tenta UTF-8 primeiro. */
export function decodeText(buf: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('windows-1252').decode(buf);
  }
}

/** Baixa a legenda e devolve uma URL local (blob) em WebVTT para o <track>. */
export async function loadSubtitle(url: string, signal?: AbortSignal): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    res = await fetchViaProxy(url, { signal });
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const vtt = srtToVtt(decodeText(await res.arrayBuffer()));
  return URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
}
