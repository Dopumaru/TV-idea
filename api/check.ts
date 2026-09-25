import { fetchUpstream, parseTarget } from './_lib/upstream.js';

interface StreamInput {
  url: string;
  userAgent?: string;
  referrer?: string;
}

export interface CheckResult {
  ok: boolean;
  reason?: string;
}

const MAX_BATCH = 40;

/** Verifica em lote se streams HLS respondem (playlist e, se houver, a primeira variante). */
export async function POST(request: Request): Promise<Response> {
  let streams: StreamInput[];
  try {
    const body = (await request.json()) as { streams?: StreamInput[] };
    streams = (body.streams ?? []).filter((s) => typeof s?.url === 'string').slice(0, MAX_BATCH);
  } catch {
    return Response.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const entries = await Promise.all(streams.map(async (s) => [s.url, await checkStream(s)] as const));
  return Response.json({ results: Object.fromEntries(entries) }, { headers: { 'cache-control': 'no-store' } });
}

export async function checkStream(s: StreamInput): Promise<CheckResult> {
  const target = parseTarget(s.url);
  if (!target) return { ok: false, reason: 'URL inválida' };
  try {
    // Arquivo de vídeo comum: basta o servidor responder com vídeo (lê só o primeiro byte).
    if (/\.(mp4|m4v|webm|mov)$/i.test(target.pathname)) {
      const res = await fetchUpstream(target, { ...s, timeoutMs: 7000, range: 'bytes=0-0' });
      await res.body?.cancel();
      if (!res.ok) return { ok: false, reason: statusReason(res.status) };
      const type = res.headers.get('content-type') ?? '';
      return /video|octet-stream/i.test(type) || !type ? { ok: true } : { ok: false, reason: `não é vídeo (${type})` };
    }
    const res = await fetchUpstream(target, { ...s, timeoutMs: 7000 });
    if (!res.ok) return { ok: false, reason: statusReason(res.status) };
    const body = await readStart(res, 64 * 1024);
    if (!body.trimStart().startsWith('#EXTM3U')) return { ok: false, reason: 'não é HLS' };

    // Playlist mestre: o link principal pode responder mesmo com as variantes fora do ar.
    const variant = body.split(/\r?\n/).find((l, i, all) => all[i - 1]?.startsWith('#EXT-X-STREAM-INF') && l.trim());
    if (variant) {
      const v = await fetchUpstream(new URL(variant.trim(), res.url || target), { ...s, timeoutMs: 6000 });
      if (!v.ok) return { ok: false, reason: `variante ${statusReason(v.status)}` };
      await v.body?.cancel();
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: (e as Error).name === 'TimeoutError' ? 'sem resposta' : 'erro de conexão' };
  }
}

function statusReason(status: number): string {
  if (status === 403 || status === 451) return `bloqueado (${status})`;
  if (status === 404 || status === 410) return `não encontrado (${status})`;
  return `HTTP ${status}`;
}

/** Lê só o início da resposta (evita baixar um stream contínuo inteiro). */
async function readStart(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks));
}
