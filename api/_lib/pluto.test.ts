import { describe, expect, it } from 'vitest';
import { toVodItem } from './pluto.js';

describe('toVodItem', () => {
  it('resume filme com capa, duração e imagem', () => {
    const v = toVodItem({
      _id: 'm1',
      name: 'Cidade de Deus',
      type: 'movie',
      summary: 'Resumo',
      rating: 'A18',
      genre: 'Drama',
      duration: 9060000,
      covers: [
        { aspectRatio: '347:500', url: 'https://img/poster.jpg' },
        { aspectRatio: '16:9', url: 'https://img/16x9.jpg' },
      ],
      poster16_9: { path: 'https://img/p169.jpg' },
    });
    expect(v).toEqual({
      id: 'm1',
      type: 'movie',
      name: 'Cidade de Deus',
      summary: 'Resumo',
      rating: 'A18',
      genre: 'Drama',
      minutes: 151,
      poster: 'https://img/poster.jpg',
      image: 'https://img/p169.jpg',
      seasons: undefined,
    });
  });

  it('séries têm número de temporadas e nenhuma duração', () => {
    const v = toVodItem({ _id: 's1', name: 'Série', type: 'series', description: 'Desc', seasonsNumbers: [1, 2, 3], duration: 0 });
    expect(v).toMatchObject({ type: 'series', seasons: 3, minutes: undefined, summary: 'Desc' });
  });
});
