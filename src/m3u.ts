export interface Channel {
  id: string;
  name: string;
  url: string;
  logo?: string;
  group: string;
}

const ATTR_RE = /([\w-]+)="([^"]*)"/g;

/** Converte o texto de uma playlist M3U/M3U8 estendida em lista de canais. */
export function parseM3U(text: string): Channel[] {
  const channels: Channel[] = [];
  let pending: Omit<Channel, 'url' | 'id'> & { tvgId?: string } | null = null;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF')) {
      const attrs: Record<string, string> = {};
      const commaIdx = findTitleComma(line);
      const header = commaIdx >= 0 ? line.slice(0, commaIdx) : line;
      for (const m of header.matchAll(ATTR_RE)) attrs[m[1]] = m[2];
      const name = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';
      pending = {
        name: name || attrs['tvg-name'] || 'Sem nome',
        logo: attrs['tvg-logo'] || undefined,
        group: firstGroup(attrs['group-title']),
        tvgId: attrs['tvg-id'] || undefined,
      };
    } else if (line.startsWith('#')) {
      continue;
    } else if (pending) {
      const { tvgId, ...rest } = pending;
      channels.push({ ...rest, url: line, id: `${tvgId ?? rest.name}|${line}` });
      pending = null;
    }
  }
  return channels;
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

function firstGroup(groupTitle?: string): string {
  const g = groupTitle?.split(';')[0].trim();
  return g || 'Outros';
}
