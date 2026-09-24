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
