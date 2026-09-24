import { describe, expect, it } from 'vitest';
import { parseM3U } from './m3u';

const sample = `#EXTM3U x-tvg-url="https://example.com/epg.xml"
#EXTINF:-1 tvg-id="TVCultura.br" tvg-logo="https://ex.com/cultura.png" group-title="General;Kids",TV Cultura (1080p)
https://ex.com/cultura/index.m3u8
#EXTINF:-1 tvg-id="" group-title="",Canal, com vírgula
#EXTVLCOPT:http-user-agent=Mozilla/5.0
https://ex.com/outro.m3u8

#EXTINF:-1 tvg-name="Só atributo" group-title="News",
http://ex.com/news.m3u8
`;

describe('parseM3U', () => {
  const chans = parseM3U(sample);

  it('extrai todos os canais', () => {
    expect(chans).toHaveLength(3);
  });

  it('lê atributos e título', () => {
    expect(chans[0]).toMatchObject({
      name: 'TV Cultura (1080p)',
      logo: 'https://ex.com/cultura.png',
      group: 'General',
      url: 'https://ex.com/cultura/index.m3u8',
    });
  });

  it('mantém vírgulas no título, ignora diretivas e agrupa vazios em Outros', () => {
    expect(chans[1]).toMatchObject({ name: 'Canal, com vírgula', group: 'Outros', url: 'https://ex.com/outro.m3u8' });
  });

  it('usa tvg-name quando o título está vazio', () => {
    expect(chans[2]).toMatchObject({ name: 'Só atributo', group: 'News' });
  });

  it('gera ids únicos', () => {
    expect(new Set(chans.map((c) => c.id)).size).toBe(3);
  });
});
