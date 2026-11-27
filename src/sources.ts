const IPTV = 'https://iptv-org.github.io/iptv';
/** Canais da Pluto TV Brasil (gratuita, com anúncios), gerados pela função /api/pluto. */
const PLUTO_BR = '/api/pluto?playlist=br';

export interface Source {
  id: string;
  label: string;
  /** Várias playlists são juntadas numa lista só (canais repetidos viram um canal com várias fontes). */
  urls: string[];
  /** Mostra só canais destas categorias (depois da tradução para português). */
  groups?: string[];
}

export const SOURCES: Source[] = [
  {
    id: 'brasil',
    label: 'Brasil: tudo (TV aberta + Pluto TV + canais em português)',
    urls: [`${IPTV}/countries/br.m3u`, PLUTO_BR, `${IPTV}/languages/por.m3u`],
  },
  {
    id: 'esportes',
    label: 'Esportes: todos (Brasil, Pluto TV e mundo)',
    urls: [`${IPTV}/countries/br.m3u`, PLUTO_BR, `${IPTV}/languages/por.m3u`, `${IPTV}/categories/sports.m3u`],
    groups: ['Esportes'],
  },
  { id: 'pluto-br', label: 'Pluto TV Brasil: filmes, séries, novelas', urls: [PLUTO_BR] },
  { id: 'br', label: 'TV aberta brasileira', urls: [`${IPTV}/countries/br.m3u`] },
  { id: 'por', label: 'Em português (todos os países)', urls: [`${IPTV}/languages/por.m3u`] },
  { id: 'pt', label: 'Portugal', urls: [`${IPTV}/countries/pt.m3u`] },
  { id: 'news', label: 'Notícias (mundo)', urls: [`${IPTV}/categories/news.m3u`] },
  { id: 'movies', label: 'Filmes (mundo, vários idiomas)', urls: [`${IPTV}/categories/movies.m3u`] },
  { id: 'documentary', label: 'Documentários (mundo)', urls: [`${IPTV}/categories/documentary.m3u`] },
  { id: 'kids', label: 'Infantil (mundo)', urls: [`${IPTV}/categories/kids.m3u`] },
];

export const DEFAULT_SOURCE = SOURCES[0].id;
