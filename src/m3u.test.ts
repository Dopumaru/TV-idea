import { describe, expect, it } from 'vitest';
import { parseM3U, splitTitle } from './m3u';

const sample = `#EXTM3U x-tvg-url="https://example.com/epg.xml"
#EXTINF:-1 tvg-id="TVCultura.br@SD" tvg-logo="https://ex.com/cultura.png" group-title="General;Kids",TV Cultura (1080p)
https://ex.com/cultura/index.m3u8
#EXTINF:-1 tvg-id="" group-title="",Canal, com vírgula
#EXTVLCOPT:http-user-agent=Mozilla/5.0 (X11)
#EXTVLCOPT:http-referrer=https://site.com/?a=b
https://ex.com/outro.m3u8

#EXTINF:-1 tvg-name="Só atributo" group-title="News",
http://ex.com/news.m3u8
#EXTINF:-1 tvg-id="TVCultura.br@HD",TV Cultura (720p) [Not 24/7]
http://mirror.com/cultura.m3u8
#EXTINF:-1 tvg-id="Agro.br@SD",Agro [Geo-blocked] [Not 24/7]
http://a.com/1.m3u8
#EXTINF:-1 tvg-id="Agro.br@SD",Agro [Not 24/7]
http://a.com/2.m3u8
#EXTINF:-1 tvg-id="Agro.br@SD",Agro [Not 24/7]
http://a.com/2.m3u8
`;

describe('parseM3U', () => {
  const chans = parseM3U(sample);
  const byName = (n: string) => chans.find((c) => c.name === n)!;

  it('junta links do mesmo tvg-id em um canal', () => {
    expect(chans.map((c) => c.name)).toEqual(['TV Cultura', 'Canal, com vírgula', 'Só atributo', 'Agro']);
    expect(byName('TV Cultura').streams.map((s) => s.url)).toEqual([
      'https://ex.com/cultura/index.m3u8',
      'http://mirror.com/cultura.m3u8',
    ]);
  });

  it('lê atributos, remove sufixo de feed e resolução', () => {
    expect(byName('TV Cultura')).toMatchObject({
      epgId: 'TVCultura.br',
      logo: 'https://ex.com/cultura.png',
      group: 'Geral',
      tags: [],
    });
  });

  it('lê cabeçalhos #EXTVLCOPT e agrupa sem categoria em Outros', () => {
    expect(byName('Canal, com vírgula')).toMatchObject({
      group: 'Outros',
      streams: [{ url: 'https://ex.com/outro.m3u8', userAgent: 'Mozilla/5.0 (X11)', referrer: 'https://site.com/?a=b' }],
    });
  });

  it('usa tvg-name quando o título está vazio', () => {
    expect(byName('Só atributo')).toMatchObject({ group: 'Notícias' });
  });

  it('mantém só marcações comuns e ignora links repetidos', () => {
    const agro = byName('Agro');
    expect(agro.tags).toEqual(['Not 24/7']);
    expect(agro.streams).toHaveLength(2);
  });

  it('gera ids únicos', () => {
    expect(new Set(chans.map((c) => c.id)).size).toBe(chans.length);
  });
});

describe('splitTitle', () => {
  it('separa nome e marcações', () => {
    expect(splitTitle('Rede X (1080i) [Geo-blocked]')).toEqual({ name: 'Rede X', tags: ['Geo-blocked'] });
  });
});
