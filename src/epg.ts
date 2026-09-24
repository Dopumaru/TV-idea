import { useEffect, useState } from 'react';

/** Gerado pelo workflow .github/workflows/epg.yml. */
export const EPG_URL = 'https://raw.githubusercontent.com/Dopumaru/TV-idea/epg-data/epg.json';
const REFRESH_MS = 60 * 60 * 1000;

/** [início, fim, título, descrição?] em segundos Unix. */
export type Programme = [number, number, string, string?];

export interface Guide {
  generated: string;
  channels: Record<string, Programme[]>;
}

export function useGuide(): Guide | null {
  const [guide, setGuide] = useState<Guide | null>(null);
  useEffect(() => {
    let alive = true;
    const loadGuide = () =>
      fetch(EPG_URL, { cache: 'no-cache' })
        .then((r) => (r.ok ? (r.json() as Promise<Guide>) : null))
        .then((g) => alive && g && setGuide(g))
        .catch(() => {
          /* sem guia: o app funciona normalmente */
        });
    loadGuide();
    const id = setInterval(loadGuide, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return guide;
}

/** Relógio em segundos Unix que atualiza a cada `intervalMs`. */
export function useNow(intervalMs = 30000): number {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() / 1000), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function currentProgramme(progs: Programme[] | undefined, now: number): Programme | undefined {
  return progs?.find((p) => p[0] <= now && now < p[1]);
}

/** Programa atual e os próximos (até `count`). */
export function schedule(progs: Programme[] | undefined, now: number, count = 12): Programme[] {
  return (progs ?? []).filter((p) => p[1] > now).slice(0, count);
}

export function formatTime(t: number): string {
  return new Date(t * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function formatDay(t: number, now: number): string {
  const d = new Date(t * 1000);
  const today = new Date(now * 1000);
  if (d.toDateString() === today.toDateString()) return 'Hoje';
  today.setDate(today.getDate() + 1);
  if (d.toDateString() === today.toDateString()) return 'Amanhã';
  return d.toLocaleDateString('pt-BR', { weekday: 'long' });
}
