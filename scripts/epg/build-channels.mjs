// Monta um custom.channels.xml para o grabber do iptv-org/epg com os canais das
// nossas playlists que têm guia disponível em algum site suportado.
//
// Gera um arquivo por site, para que a falha de um site não derrube os outros.
//
// Uso: node scripts/epg/build-channels.mjs <pasta do iptv-org/epg> <pasta de saída>
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLAYLISTS = [
  'https://iptv-org.github.io/iptv/countries/br.m3u',
  'https://iptv-org.github.io/iptv/countries/pt.m3u',
  'https://iptv-org.github.io/iptv/languages/por.m3u',
];
/** Fontes por canal: se a primeira falhar, a segunda ainda pode trazer o guia. */
const MAX_SOURCES = 2;

export function playlistIds(m3u) {
  return new Set([...m3u.matchAll(/tvg-id="([^"@]+)[^"]*"/g)].map((m) => m[1]));
}

/** Sites marcados como fora do ar (🔴) no SITES.md do iptv-org/epg. */
export function brokenSites(sitesMd) {
  return new Set([...sitesMd.matchAll(/<a href="sites\/([^"]+)">[^<]*<\/a>.*?🔴/g)].map((m) => m[1]));
}

/** Escolhe até MAX_SOURCES linhas <channel> por canal desejado, preferindo idioma pt. */
export function pickChannels(files, wanted, broken) {
  const byId = new Map();
  for (const { site, xml } of files) {
    if (broken.has(site)) continue;
    for (const m of xml.matchAll(/<channel\b[^>]*>[^<]*<\/channel>/g)) {
      const line = m[0];
      const id = line.match(/xmltv_id="([^"@]*)/)?.[1];
      if (!id || !wanted.has(id)) continue;
      const list = byId.get(id) ?? [];
      list.push({ line, pt: /lang="pt"/.test(line) });
      byId.set(id, list);
    }
  }
  const lines = [];
  for (const list of byId.values()) {
    list.sort((a, b) => Number(b.pt) - Number(a.pt));
    lines.push(...list.slice(0, MAX_SOURCES).map((c) => c.line));
  }
  return { lines, channels: byId.size };
}

async function main() {
  const [epgDir, outDir] = process.argv.slice(2);
  if (!epgDir || !outDir) throw new Error('uso: build-channels.mjs <epgDir> <pasta de saída>');

  const wanted = new Set();
  for (const url of PLAYLISTS) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    for (const id of playlistIds(await res.text())) wanted.add(id);
  }

  const sitesDir = join(epgDir, 'sites');
  const files = readdirSync(sitesDir).flatMap((site) =>
    readdirSync(join(sitesDir, site))
      .filter((f) => f.endsWith('.channels.xml'))
      .map((f) => ({ site, xml: readFileSync(join(sitesDir, site, f), 'utf8') })),
  );
  const broken = brokenSites(readFileSync(join(epgDir, 'SITES.md'), 'utf8'));
  const { lines, channels } = pickChannels(files, wanted, broken);

  const bySite = Map.groupBy(lines, (l) => l.match(/site="([^"]+)"/)[1]);
  mkdirSync(outDir, { recursive: true });
  for (const [site, siteLines] of bySite) {
    writeFileSync(
      join(outDir, `${site}.channels.xml`),
      `<?xml version="1.0" encoding="UTF-8"?>\n<channels>\n${siteLines.map((l) => `  ${l}`).join('\n')}\n</channels>\n`,
    );
  }
  console.log(`${wanted.size} canais nas playlists, ${channels} com guia, ${lines.length} fontes em ${bySite.size} sites`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
