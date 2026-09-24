const BASE = 'https://iptv-org.github.io/iptv';

export interface Source {
  label: string;
  url: string;
}

// Playlists públicas do projeto iptv-org (canais de acesso livre).
export const SOURCES: Source[] = [
  { label: 'Brasil', url: `${BASE}/countries/br.m3u` },
  { label: 'Portugal', url: `${BASE}/countries/pt.m3u` },
  { label: 'Em português (todos os países)', url: `${BASE}/languages/por.m3u` },
  { label: 'Notícias (mundo)', url: `${BASE}/categories/news.m3u` },
  { label: 'Documentários', url: `${BASE}/categories/documentary.m3u` },
  { label: 'Música', url: `${BASE}/categories/music.m3u` },
  { label: 'Infantil', url: `${BASE}/categories/kids.m3u` },
  { label: 'Esportes (canais abertos)', url: `${BASE}/categories/sports.m3u` },
  { label: 'Estados Unidos', url: `${BASE}/countries/us.m3u` },
];
