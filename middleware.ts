import { next } from '@vercel/functions';

/** Senha do site. Atenção: o repositório é público, então quem abrir este arquivo no GitHub a vê. */
const PASSWORD = '123@34';

/**
 * Protege o site inteiro (páginas e /api) com senha, via autenticação HTTP básica.
 * O usuário pode ser qualquer um. A variável APP_PASSWORD na Vercel, se existir, substitui a senha acima.
 */
export default function middleware(request: Request): Response {
  const password = process.env.APP_PASSWORD || PASSWORD;
  if (isAuthorized(request.headers.get('authorization'), password)) return next();
  return new Response('Senha necessária.', {
    status: 401,
    headers: { 'www-authenticate': 'Basic realm="TV Idea", charset="UTF-8"', 'cache-control': 'no-store' },
  });
}

export function isAuthorized(header: string | null, password: string): boolean {
  const m = header?.match(/^Basic\s+(\S+)$/i);
  if (!m) return false;
  let decoded: string;
  try {
    decoded = new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)));
  } catch {
    return false;
  }
  const given = decoded.slice(decoded.indexOf(':') + 1);
  return decoded.includes(':') && safeEqual(given, password);
}

/** Comparação em tempo constante (não revela quantos caracteres acertou). */
function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
