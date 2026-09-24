// Converte os guide.xml (XMLTV) do grabber em um JSON compacto para o app:
// { generated, channels: { "RedeGlobo.br": [[inicio, fim, título, descrição?], ...] } }
// (horários em segundos Unix).
//
// Uso: node scripts/epg/to-json.mjs <pasta ou arquivo .xml> <saída.json>
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const DESC_MAX = 240;

/** "20221020044000 +0000" → segundos Unix. */
export function parseXmltvTime(s) {
  const m = s?.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-])?(\d{2})?(\d{2})?/);
  if (!m) return NaN;
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000;
  const offset = m[7] ? (m[7] === '-' ? -1 : 1) * (+m[8] * 3600 + +m[9] * 60) : 0;
  return utc - offset;
}

export function decodeXml(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

/** Extrai os programas de um XMLTV, agrupados por canal (sem o sufixo @feed). */
export function parseGuide(xml) {
  const out = new Map();
  for (const m of xml.matchAll(/<programme\b([^>]*)>([\s\S]*?)<\/programme>/g)) {
    const attr = (name) => m[1].match(new RegExp(`${name}="([^"]*)"`))?.[1];
    const channel = attr('channel')?.split('@')[0];
    const start = parseXmltvTime(attr('start'));
    const stop = parseXmltvTime(attr('stop'));
    const title = m[2].match(/<title\b[^>]*>([\s\S]*?)<\/title>/)?.[1];
    if (!channel || !title || Number.isNaN(start) || Number.isNaN(stop)) continue;
    const desc = m[2].match(/<desc\b[^>]*>([\s\S]*?)<\/desc>/)?.[1];
    const entry = [start, stop, decodeXml(title)];
    if (desc) {
      const d = decodeXml(desc);
      entry.push(d.length > DESC_MAX ? `${d.slice(0, DESC_MAX - 1)}…` : d);
    }
    if (!out.has(channel)) out.set(channel, []);
    out.get(channel).push(entry);
  }
  return out;
}

/**
 * Junta os guias de vários sites: para cada canal fica o site com mais programas
 * dentro da janela [agora - 3h, agora + 48h].
 */
export function mergeGuides(guides, now = Date.now() / 1000) {
  const channels = {};
  for (const guide of guides) {
    for (const [id, progs] of guide) {
      const inWindow = progs
        .filter((p) => p[1] > now - 3 * 3600 && p[0] < now + 48 * 3600)
        .sort((a, b) => a[0] - b[0]);
      if (inWindow.length > (channels[id]?.length ?? 0)) channels[id] = inWindow;
    }
  }
  return channels;
}

function main() {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw new Error('uso: to-json.mjs <pasta|arquivo> <saída.json>');
  const files = statSync(input).isDirectory()
    ? readdirSync(input, { recursive: true })
        .map(String)
        .filter((f) => f.endsWith('.xml'))
        .map((f) => join(input, f))
    : [input];
  const channels = mergeGuides(files.map((f) => parseGuide(readFileSync(f, 'utf8'))));
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify({ generated: new Date().toISOString(), channels }));
  console.log(`${files.length} arquivos, ${Object.keys(channels).length} canais com programação`);
  if (!Object.keys(channels).length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
