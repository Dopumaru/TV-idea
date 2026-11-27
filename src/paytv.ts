import type { Channel } from './m3u';

/**
 * Marcas de TV paga. O iptv-org às vezes lista links "abertos" desses canais, mas eles
 * não são distribuídos de graça pelos donos — provavelmente retransmissões não autorizadas.
 * Lista de melhor esforço: o objetivo é manter nas playlists prontas só conteúdo gratuito.
 */
const PAY_TV = new RegExp(
  '(?<![\\w])(' +
    [
      // Esportes
      'ESPN(?!8)\\w*', 'SporTV', 'Combate', 'Premiere', 'DAZN', 'beIN', 'Eleven Sports?', 'Canal\\+', 'Sky Sports?', 'TNT( Sports)?',
      'Fox Sports', 'Arena ?Sport', 'Eurosport', 'Sport ?TV\\d*', 'BT Sport', 'Movistar', 'DSports', 'Band ?Sports', 'SuperSport',
      'Setanta', 'Viaplay', 'Polsat Sport', 'Digi ?Sport', 'Nova Sport', '5Sport', 'Sport Klub', 'Premier Sports?', 'Star\\+',
      'Match!', 'viju\\+?', 'Fox Deportes', 'Golf Channel', 'NBA TV', 'NHL Network', 'MLB Network', 'NBC Sports',
      'Tennis Channel', 'TyC Sports', 'Win Sports', 'Win\\+', 'Prima Sport', 'Voyo Sport', 'Spiler \\d', 'Arena4', 'Match4',
      'Sport [12] \\(Hungary\\)', 'Sky Racing', 'Star Sports', 'MUTV', 'Milan TV', 'Lazio Style', 'Inter TV', 'Marquee Sports',
      'Willow', '5(Gold|Live|Plus|Max|Stars)', 'One 2', 'Bicolor\\+ Premium', 'Fox Central',
      // Filmes, séries e variedades
      'HBO', 'Max', 'Telecine', 'Cinemax', 'Megapix', 'Paramount', 'Universal( TV)?', 'Studio Universal', 'Warner', 'AXN',
      'Sony', 'Disney', 'Star Channel', 'FX', 'AMC', 'A&E', 'Lifetime', '^Space', 'Eurochannel', 'Cinecanal', 'TCM', 'Film ?& ?Arts',
      // Infantil e documentários
      'Cartoon Network', 'Cartoonito', 'Boomerang', 'Tooncast', 'Discovery', 'Animal Planet', 'History( 2)?', 'H2',
      'National Geographic', 'Nat ?Geo', 'TLC', 'HGTV', 'Food Network', 'Gloob', 'Gloobinho',
      // Canais Globo/pagos brasileiros
      'GloboNews', 'Globo News', 'Multishow', 'GNT', '^Viva', 'Canal Viva', 'Canal Brasil', 'Canal Off', 'Woohoo', 'Arte 1', 'Curta!',
      'BandNews', 'Band News', 'Prime Box', 'Canal Sony',
    ].join('|') +
    ')(?![\\w])',
  'i',
);

export function isPayTvName(name: string): boolean {
  return PAY_TV.test(name);
}

/** Canais da Pluto TV são licenciados para exibição gratuita, mesmo com nomes de marcas pagas. */
export function isPayTvChannel(c: Channel): boolean {
  if (c.streams.some((s) => s.url.includes('/api/pluto?channel='))) return false;
  if (/pluto/i.test(c.name)) return false;
  return isPayTvName(c.name);
}
