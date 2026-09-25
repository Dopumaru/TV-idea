export interface Stream {
  url: string;
  /** Cabeçalhos exigidos por alguns servidores (#EXTVLCOPT). */
  userAgent?: string;
  referrer?: string;
}

export interface Channel {
  id: string;
  name: string;
  /** tvg-id sem o sufixo de feed (ex.: "RedeGlobo.br"), usado para casar com o guia. */
  epgId?: string;
  logo?: string;
  group: string;
  /** Marcações do iptv-org no título, ex.: "Not 24/7", "Geo-blocked". */
  tags: string[];
  /** Links alternativos do mesmo canal, na ordem da playlist. */
  streams: Stream[];
}

const ATTR_RE = /([\w-]+)="([^"]*)"/g;

/** Converte o texto de uma playlist M3U/M3U8 estendida em canais, juntando links repetidos. */
export function parseM3U(text: string): Channel[] {
  const byKey = new Map<string, Channel>();
  let pending: (Omit<Channel, 'streams' | 'id'> & { stream: Partial<Stream> }) | null = null;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF')) {
      const attrs: Record<string, string> = {};
      const commaIdx = findTitleComma(line);
      const header = commaIdx >= 0 ? line.slice(0, commaIdx) : line;
      for (const m of header.matchAll(ATTR_RE)) attrs[m[1]] = m[2];
      const title = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';
      const { name, tags } = splitTitle(title || attrs['tvg-name'] || 'Sem nome');
      pending = {
        name,
        tags,
        epgId: attrs['tvg-id']?.split('@')[0] || undefined,
        logo: attrs['tvg-logo'] || undefined,
        group: firstGroup(attrs['group-title']),
        stream: {},
      };
    } else if (line.startsWith('#EXTVLCOPT:') && pending) {
      const [key, ...rest] = line.slice('#EXTVLCOPT:'.length).split('=');
      const value = rest.join('=');
      if (key === 'http-user-agent') pending.stream.userAgent = value;
      if (key === 'http-referrer') pending.stream.referrer = value;
    } else if (line.startsWith('#')) {
      continue;
    } else if (pending) {
      const { stream, ...info } = pending;
      const key = (info.epgId ?? info.name).toLowerCase();
      const existing = byKey.get(key);
      const s: Stream = { ...stream, url: line };
      if (existing) {
        if (!existing.streams.some((x) => x.url === line)) existing.streams.push(s);
        existing.logo ??= info.logo;
        // Mantém só as marcações comuns a todos os links (ex.: um link 24/7 remove "Not 24/7").
        existing.tags = existing.tags.filter((t) => info.tags.includes(t));
      } else {
        byKey.set(key, { ...info, id: key, streams: [s] });
      }
      pending = null;
    }
  }
  return [...byKey.values()];
}

/** Separa "Canal (720p) [Not 24/7]" em nome limpo e marcações. */
export function splitTitle(title: string): { name: string; tags: string[] } {
  const tags = [...title.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].trim());
  const name = title
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\(\d{3,4}[pi]\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { name: name || title, tags };
}

/** Vírgula que separa atributos do título, ignorando vírgulas dentro de aspas. */
function findTitleComma(line: string): number {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuotes = !inQuotes;
    else if (c === ',' && !inQuotes) return i;
  }
  return -1;
}

/** Categorias do iptv-org (em inglês) traduzidas para juntar com as da Pluto TV. */
const GROUP_PT: Record<string, string> = {
  animation: 'Animação',
  auto: 'Automóveis',
  business: 'Negócios',
  classic: 'Retrô',
  comedy: 'Comédia',
  cooking: 'Culinária',
  culture: 'Cultura',
  documentary: 'Documentários',
  education: 'Educação',
  entertainment: 'Entretenimento',
  family: 'Família',
  general: 'Geral',
  kids: 'Infantil',
  legislative: 'Legislativo',
  lifestyle: 'Estilo de Vida',
  movies: 'Filmes',
  music: 'Música',
  news: 'Notícias',
  outdoor: 'Natureza',
  relax: 'Relax',
  religious: 'Religioso',
  science: 'Ciência',
  series: 'Séries',
  shop: 'Compras',
  sports: 'Esportes',
  travel: 'Viagem',
  weather: 'Clima',
  undefined: 'Outros',
};

function firstGroup(groupTitle?: string): string {
  const g = groupTitle?.split(';')[0].trim();
  if (!g) return 'Outros';
  return GROUP_PT[g.toLowerCase()] ?? g;
}
