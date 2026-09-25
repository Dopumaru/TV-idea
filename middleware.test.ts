import { afterEach, describe, expect, it, vi } from 'vitest';
import middleware, { isAuthorized } from './middleware';

const basic = (s: string) => `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(s)))}`;

describe('isAuthorized', () => {
  it('aceita qualquer usuário com a senha certa', () => {
    expect(isAuthorized(basic('eu:segredo'), 'segredo')).toBe(true);
    expect(isAuthorized(basic(':segredo'), 'segredo')).toBe(true);
    expect(isAuthorized(basic('eu:s:com:dois-pontos'), 's:com:dois-pontos')).toBe(true);
    expect(isAuthorized(basic('eu:çãoé'), 'çãoé')).toBe(true);
  });

  it('recusa senha errada ou cabeçalho inválido', () => {
    expect(isAuthorized(basic('eu:segred'), 'segredo')).toBe(false);
    expect(isAuthorized(basic('eu:segredo1'), 'segredo')).toBe(false);
    expect(isAuthorized(basic('segredo'), 'segredo')).toBe(false);
    expect(isAuthorized('Basic %%%', 'segredo')).toBe(false);
    expect(isAuthorized('Bearer abc', 'segredo')).toBe(false);
    expect(isAuthorized(null, 'segredo')).toBe(false);
  });
});

describe('middleware', () => {
  afterEach(() => vi.unstubAllEnvs());
  const req = (auth?: string) => new Request('https://x.app/', { headers: auth ? { authorization: auth } : {} });

  it('sem APP_PASSWORD, usa a senha fixa', () => {
    vi.stubEnv('APP_PASSWORD', '');
    expect(middleware(req()).status).toBe(401);
    expect(middleware(req(basic('eu:123@34'))).headers.get('x-middleware-next')).toBe('1');
  });

  it('com APP_PASSWORD, pede senha e libera com a certa', () => {
    vi.stubEnv('APP_PASSWORD', 'segredo');
    const denied = middleware(req());
    expect(denied.status).toBe(401);
    expect(denied.headers.get('www-authenticate')).toContain('Basic');
    expect(middleware(req(basic('eu:errada'))).status).toBe(401);
    expect(middleware(req(basic('eu:segredo'))).headers.get('x-middleware-next')).toBe('1');
  });
});
