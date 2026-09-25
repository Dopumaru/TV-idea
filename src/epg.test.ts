import { describe, expect, it, vi } from 'vitest';
import { currentProgramme, schedule, type Programme } from './epg';

const progs: Programme[] = [
  [100, 200, 'A'],
  [200, 300, 'B'],
  [300, 400, 'C'],
];

describe('epg', () => {
  it('acha o programa atual', () => {
    expect(currentProgramme(progs, 250)?.[2]).toBe('B');
    expect(currentProgramme(progs, 50)).toBeUndefined();
    expect(currentProgramme(undefined, 250)).toBeUndefined();
  });

  it('lista atual e próximos', () => {
    expect(schedule(progs, 200, 2).map((p) => p[2])).toEqual(['B', 'C']);
    expect(schedule(progs, 500)).toEqual([]);
  });
});

import { formatMinutes, formatRating, normalize, searchCatalog } from './pluto';

describe('pluto (cliente)', () => {
  it('formata duração e classificação', () => {
    expect(formatMinutes(151)).toBe('2h31');
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatRating('A16')).toBe('16 anos');
    expect(formatRating('L')).toBe('Livre');
  });

  it('busca sem acento', () => {
    expect(normalize('Irmã ao Quadrado')).toBe('irma ao quadrado');
    const catalog = { categories: [], items: { a: { id: 'a', type: 'movie' as const, name: 'Coração Valente' } } };
    expect(searchCatalog(catalog, 'coracao').map((i) => i.id)).toEqual(['a']);
    expect(searchCatalog(catalog, '  ')).toEqual([]);
  });
});

import { isDirectVideo, playbackUrls } from './api';

describe('vídeos diretos', () => {
  it('reconhece arquivos de vídeo pela extensão, ignorando a query', () => {
    expect(isDirectVideo('https://a.com/filme.mp4')).toBe(true);
    expect(isDirectVideo('https://a.com/f.MP4?token=1')).toBe(true);
    expect(isDirectVideo('https://a.com/f.webm')).toBe(true);
    expect(isDirectVideo('https://a.com/live.m3u8')).toBe(false);
    expect(isDirectVideo('https://a.com/f.mkv')).toBe(false);
    expect(isDirectVideo('https://a.com/mp4/index.m3u8')).toBe(false);
  });

  it('nunca manda arquivo de vídeo pelo proxy', () => {
    vi.stubGlobal('location', { protocol: 'https:' });
    expect(playbackUrls({ url: 'https://a.com/f.mp4', referrer: 'https://r.com' })).toEqual(['https://a.com/f.mp4']);
    expect(playbackUrls({ url: 'https://a.com/x.m3u8' })).toHaveLength(2);
    vi.unstubAllGlobals();
  });
});
