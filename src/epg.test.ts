import { describe, expect, it } from 'vitest';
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
