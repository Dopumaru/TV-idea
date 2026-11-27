import { describe, expect, it } from 'vitest';
import type { Channel } from './m3u';
import { isPayTvChannel, isPayTvName } from './paytv';

const ch = (name: string, url = `https://x.test/${encodeURIComponent(name)}.m3u8`): Channel => ({ id: name, name, group: 'Esportes', tags: [], streams: [{ url }] });

describe('filtro de TV paga', () => {
  it.each([
    'ESPN 4 (Brazil)', 'SporTV 2', 'Combate', 'DAZN 3 Portugal', 'beIN SPORTS XTRA', 'Eleven Sports 1', 'Canal+ Sport',
    'Band Sports', 'AXN (Portugal)', 'Disney Channel (Portugal)', 'HBO', 'Telecine Action', 'GloboNews', 'Discovery Channel',
    'Sport TV1', 'TNT Sports', 'Eurochannel', 'ESPNU HD', 'Match! Premier', 'Fox Deportes', 'Golf Channel Latin America',
    'NBA TV', 'TyC Sports', '5Gold', 'Space', 'Viva', 'Bicolor+ Premium 2',
  ])('esconde "%s"', (name) => expect(isPayTvName(name)).toBe(true));

  it.each([
    'TV Cultura', 'Rede Globo', 'Band', 'SBT', 'Red Bull TV', 'FIFA+ Portuguese', 'RTP1', 'CBS Sports HQ', 'Fight Network',
    'Canal do Inter', 'Bahrain Sports 1', 'TV Brasil', 'Record News', 'Maximum TV', 'Sonyc', 'Spacetoon',
    'Terra Viva', 'Jornada nas Estrelas: Deep Space Nine', 'ESPN8: The Ocho', 'CBS Sports Golazo Network', 'Teledeporte',
    'Real Madrid TV', 'Eurovision Sport', 'NFL Channel', 'Stadium', 'Bellator MMA',
  ])('mantém "%s"', (name) => expect(isPayTvName(name)).toBe(false));

  it('não filtra canais da Pluto TV', () => {
    expect(isPayTvChannel(ch('MTV Clássicos', '/api/pluto?channel=abc'))).toBe(false);
    expect(isPayTvChannel(ch('DAZN Darts x Pluto TV'))).toBe(false);
    expect(isPayTvChannel(ch('ESPN 4 (Brazil)'))).toBe(true);
  });
});
