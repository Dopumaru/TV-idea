import { describe, expect, it } from 'vitest';
import { buildQuery, CATEGORIES, decodeText, pickSubtitles, pickVideos, prettyName, srtToVtt } from './archive';

describe('buildQuery', () => {
  it('combina categoria, filtros e busca sem caracteres especiais', () => {
    const q = buildQuery(CATEGORIES[0], 'Nosferatu (1922) "terror"');
    expect(q).toBe('(collection:feature_films) AND mediatype:movies AND -access-restricted-item:true AND (Nosferatu  1922   terror)');
  });

  it('omite busca vazia', () => {
    expect(buildQuery(CATEGORIES[0], '  ')).not.toContain('AND ()');
  });
});

describe('pickVideos', () => {
  const files = [
    { name: 'Movie.avi', format: 'Cinepack' },
    { name: 'Movie.mp4', format: 'MPEG4' },
    { name: 'Movie.ia.mp4', format: 'h.264 IA' },
    { name: 'Movie_512kb.mp4', format: '512Kb MPEG4' },
    { name: 'Movie.ogv', format: 'Ogg Video' },
    { name: 'Movie.thumbs/Movie_000001.jpg', format: 'Thumbnail' },
    { name: 'ep/Episode_10.mp4', format: 'h.264' },
    { name: 'ep/Episode_2.mp4', format: 'h.264', title: 'Episódio 2' },
  ];

  it('escolhe um arquivo tocável por vídeo, preferindo H.264', () => {
    const v = pickVideos('item id', files);
    expect(v.map((x) => x.name)).toEqual(['ep/Episode_2.mp4', 'ep/Episode_10.mp4', 'Movie.ia.mp4']);
  });

  it('monta URL e rótulo', () => {
    const [ep2, ep10] = pickVideos('item id', files);
    expect(ep2.url).toBe('https://archive.org/download/item%20id/ep/Episode_2.mp4');
    expect(ep2.label).toBe('Episódio 2');
    expect(ep10.label).toBe('Episode 10');
  });
});

describe('pickSubtitles', () => {
  it('reconhece legendas em português e as coloca primeiro', () => {
    const subs = pickSubtitles('x', [
      { name: 'Movie.en.srt' },
      { name: 'Movie.pt-BR.srt' },
      { name: 'Movie_portugues.srt' },
      { name: 'Movie.mp4' },
      { name: 'Report.srtx' },
    ]);
    expect(subs.map((s) => [s.name, s.portuguese])).toEqual([
      ['Movie.pt-BR.srt', true],
      ['Movie_portugues.srt', true],
      ['Movie.en.srt', false],
    ]);
  });
});

describe('legendas', () => {
  it('converte SRT para WebVTT', () => {
    const srt = '﻿1\r\n00:00:01,500 --> 00:00:03,000\r\nOlá\r\n';
    expect(srtToVtt(srt)).toBe('WEBVTT\n\n1\n00:00:01.500 --> 00:00:03.000\nOlá\n');
  });

  it('decodifica Latin-1 quando não é UTF-8', () => {
    const latin1 = new Uint8Array([0x61, 0xe7, 0xe3, 0x6f]).buffer; // "ação" em Latin-1
    expect(decodeText(latin1)).toBe('ação');
    expect(decodeText(new TextEncoder().encode('ação').buffer as ArrayBuffer)).toBe('ação');
  });
});

describe('prettyName', () => {
  it('limpa nomes de arquivo', () => {
    expect(prettyName('dir/The_Great_Train.Robbery_512kb.mp4')).toBe('The Great Train Robbery');
  });
});
