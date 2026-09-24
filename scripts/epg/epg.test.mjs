import { describe, expect, it } from 'vitest';
import { brokenSites, pickChannels, playlistIds } from './build-channels.mjs';
import { mergeGuides, parseGuide, parseXmltvTime } from './to-json.mjs';

const guide = `<?xml version="1.0" encoding="UTF-8" ?><tv date="20221020">
<channel id="Channel1.us"><display-name>Channel 1</display-name></channel>
<programme start="20221020044000 +0000" stop="20221020071000 +0000" channel="Channel1.us"><title lang="fr">Jornal &amp; Cia</title><desc lang="pt">Notícias &#233; mais</desc></programme>
<programme start="20221020030000 -0300" stop="20221020040000 -0300" channel="Channel4.us@HD"><title>Filme</title></programme>
<programme start="20221020020000 +0000" stop="20221020044000 +0000" channel="Channel1.us"><title><![CDATA[Antes]]></title></programme>
</tv>`;

describe('to-json', () => {
  it('converte horários XMLTV com fuso', () => {
    expect(parseXmltvTime('20221020044000 +0000')).toBe(Date.UTC(2022, 9, 20, 4, 40) / 1000);
    expect(parseXmltvTime('20221020030000 -0300')).toBe(Date.UTC(2022, 9, 20, 6, 0) / 1000);
  });

  it('agrupa por canal sem sufixo de feed e ordena', () => {
    const now = Date.UTC(2022, 9, 20, 5) / 1000;
    const channels = mergeGuides([parseGuide(guide)], now);
    expect(Object.keys(channels).sort()).toEqual(['Channel1.us', 'Channel4.us']);
    expect(channels['Channel1.us'].map((p) => p[2])).toEqual(['Antes', 'Jornal & Cia']);
    expect(channels['Channel1.us'][1][3]).toBe('Notícias é mais');
  });

  it('descarta programas fora da janela e prefere o site mais completo', () => {
    const now = Date.UTC(2022, 9, 25) / 1000;
    expect(mergeGuides([parseGuide(guide)], now)).toEqual({});
    const a = new Map([['X', [[10, 20, 'a']]]]);
    const b = new Map([['X', [[10, 20, 'b'], [20, 30, 'c']]]]);
    expect(mergeGuides([a, b], 15).X.map((p) => p[2])).toEqual(['b', 'c']);
  });
});

describe('build-channels', () => {
  it('lê ids da playlist sem feed', () => {
    expect([...playlistIds('#EXTINF:-1 tvg-id="A.br@SD",A\n#EXTINF:-1 tvg-id="",B\n#EXTINF:-1 tvg-id="C.pt",C')]).toEqual(['A.br', 'C.pt']);
  });

  it('ignora sites quebrados e limita fontes por canal, preferindo pt', () => {
    const broken = brokenSites('<tr><td><a href="sites/bad.com">bad.com</a></td><td>1</td><td>🔴</td></tr>\n<tr><td><a href="sites/ok.com">ok.com</a></td><td>1</td><td>🟢</td></tr>');
    expect([...broken]).toEqual(['bad.com']);
    const ch = (site, lang, id) => `<channel site="${site}" lang="${lang}" xmltv_id="${id}" site_id="1">N</channel>`;
    const files = [
      { site: 'bad.com', xml: ch('bad.com', 'pt', 'A.br@SD') },
      { site: 'en.com', xml: ch('en.com', 'en', 'A.br') + ch('en.com', 'en', 'Z.us') },
      { site: 'x.com', xml: ch('x.com', 'es', 'A.br') },
      { site: 'ok.com', xml: ch('ok.com', 'pt', 'A.br@HD') },
    ];
    const { lines, channels } = pickChannels(files, new Set(['A.br']), broken);
    expect(channels).toBe(1);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('ok.com');
  });
});
