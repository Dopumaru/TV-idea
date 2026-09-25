import { useEffect, useMemo, useState, type ReactNode } from 'react';
import HlsVideo from './HlsVideo';
import {
  fetchCatalog,
  fetchSeasons,
  formatMinutes,
  formatRating,
  searchCatalog,
  streamUrl,
  type VodCatalog,
  type VodEpisode,
  type VodItem,
  type VodSeason,
} from './pluto';
import { scrollToPlayerOnMobile } from './mobile';
import { load, save } from './storage';

const RECENT_KEY = 'pluto-recent';
const PROGRESS_KEY = 'pluto-progress';
const RECENT = '__recent__';
const PAGE = 60;

interface Recent {
  id: string;
  /** Último episódio assistido (séries). */
  episode?: string;
  at: number;
}

let catalogCache: VodCatalog | null = null;

function meta(i: VodItem): string {
  const parts = i.type === 'series' ? ['Série', i.seasons && `${i.seasons} temporada${i.seasons > 1 ? 's' : ''}`] : ['Filme', formatMinutes(i.minutes)];
  return [...parts, formatRating(i.rating)].filter(Boolean).join(' · ');
}

export default function PlutoVod({ header }: { header: ReactNode }) {
  const [catalog, setCatalog] = useState<VodCatalog | null>(catalogCache);
  const [error, setError] = useState('');
  const [categoryId, setCategoryId] = useState(() => load('pluto-category', ''));
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<string | null>(null);
  const [recent, setRecent] = useState<Recent[]>(() => load(RECENT_KEY, []));
  const [progress, setProgress] = useState<Record<string, number>>(() => load(PROGRESS_KEY, {}));

  useEffect(() => {
    if (catalog) return;
    const ctrl = new AbortController();
    fetchCatalog(ctrl.signal)
      .then((c) => {
        catalogCache = c;
        setCatalog(c);
      })
      .catch((e: Error) => e.name !== 'AbortError' && setError(`Não foi possível carregar o catálogo da Pluto TV (${e.message}).`));
    return () => ctrl.abort();
  }, [catalog]);

  useEffect(() => save('pluto-category', categoryId), [categoryId]);
  useEffect(() => save(RECENT_KEY, recent), [recent]);
  useEffect(() => setLimit(PAGE), [categoryId, query]);

  const category = catalog?.categories.find((c) => c.id === categoryId) ?? catalog?.categories.find((c) => c.items.length >= 20);

  const list: VodItem[] = useMemo(() => {
    if (!catalog) return [];
    if (query.trim()) return searchCatalog(catalog, query);
    if (categoryId === RECENT) return recent.map((r) => catalog.items[r.id]).filter(Boolean);
    return [...new Set(category?.items ?? [])].map((id) => catalog.items[id]).filter(Boolean);
  }, [catalog, query, categoryId, category, recent]);

  const item = selected && catalog ? catalog.items[selected] : null;
  const resume = recent.find((r) => r.id === selected);

  const onProgress = (playableId: string, seconds: number, duration: number) => {
    if (!item) return;
    // Perto do fim conta como assistido: da próxima vez começa do início.
    const pos = duration && seconds > duration - 120 ? 0 : Math.floor(seconds);
    setProgress((prev) => {
      const next = { ...prev, [playableId]: pos };
      save(PROGRESS_KEY, next);
      return next;
    });
    setRecent((prev) =>
      [{ id: item.id, episode: item.type === 'series' ? playableId : undefined, at: Date.now() }, ...prev.filter((r) => r.id !== item.id)].slice(0, 40),
    );
  };

  return (
    <>
      <aside className="sidebar">
        {header}
        {error && <p className="error-text">{error}</p>}
        {!catalog && !error && <p className="muted">Carregando catálogo…</p>}
        {catalog?.country && catalog.country !== 'BR' && (
          <p className="error-text">
            A Pluto TV identificou o servidor como {catalog.country}, então o catálogo pode vir em outro idioma. Confira se as
            funções da Vercel estão na região São Paulo (gru1).
          </p>
        )}
        {catalog && (
          <>
            <label>
              Categoria
              <select value={categoryId === RECENT ? RECENT : category?.id ?? ''} onChange={(e) => setCategoryId(e.target.value)}>
                {recent.length > 0 && <option value={RECENT}>▶ Continuar assistindo ({recent.length})</option>}
                {catalog.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.items.length})
                  </option>
                ))}
              </select>
            </label>
            <input
              type="search"
              placeholder={`Buscar entre ${Object.keys(catalog.items).length.toLocaleString('pt-BR')} filmes e séries…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <p className="muted">{list.length} títulos</p>
          </>
        )}
        <ul className="channels vod">
          {list.slice(0, limit).map((i) => (
            <li key={i.id} className={selected === i.id ? 'active' : ''}>
              <button className="channel" onClick={() => {
                  setSelected(i.id);
                  scrollToPlayerOnMobile();
                }}>
                {i.poster ? <img src={i.poster.replace(/h=1000&/, 'h=180&').replace(/w=694/, 'w=125')} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} /> : <span className="logo-placeholder">{i.name[0]}</span>}
                <span className="info">
                  <span className="name">{i.name}</span>
                  <span className="sub">{meta(i)}</span>
                </span>
              </button>
            </li>
          ))}
          {list.length > limit && (
            <li>
              <button className="more" onClick={() => setLimit((l) => l + PAGE)}>
                Mostrar mais ({list.length - limit} restantes)
              </button>
            </li>
          )}
        </ul>
        <p className="muted credit">
          Catálogo gratuito da <a href="https://pluto.tv/br" target="_blank" rel="noreferrer">Pluto TV</a>, com anúncios.
        </p>
      </aside>

      <main className="main">
        {item ? (
          <Detail key={item.id} item={item} progress={progress} resumeEpisode={resume?.episode} onProgress={onProgress} />
        ) : (
          <div className="player idle">
            <div className="overlay">Escolha um filme ou série na lista</div>
          </div>
        )}
      </main>
    </>
  );
}

interface DetailProps {
  item: VodItem;
  progress: Record<string, number>;
  resumeEpisode?: string;
  onProgress: (playableId: string, seconds: number, duration: number) => void;
}

function Detail({ item, progress, resumeEpisode, onProgress }: DetailProps) {
  const [seasons, setSeasons] = useState<VodSeason[] | null>(null);
  const [seasonIdx, setSeasonIdx] = useState(0);
  const [episode, setEpisode] = useState<VodEpisode | null>(null);
  const [error, setError] = useState('');
  const [playError, setPlayError] = useState('');
  // Posição salva ao abrir: não deve mudar (e reiniciar o vídeo) enquanto assiste.
  const [startAt, setStartAt] = useState<number | undefined>(() => (item.type === 'movie' ? progress[item.id] : undefined));
  const [lastSaved, setLastSaved] = useState(0);

  useEffect(() => {
    if (item.type !== 'series') return;
    const ctrl = new AbortController();
    fetchSeasons(item.id, ctrl.signal)
      .then((s) => {
        setSeasons(s);
        const idx = s.findIndex((x) => x.episodes.some((e) => e.id === resumeEpisode));
        if (idx >= 0) {
          setSeasonIdx(idx);
          const ep = s[idx].episodes.find((e) => e.id === resumeEpisode)!;
          setEpisode(ep);
          setStartAt(progress[ep.id]);
        }
      })
      .catch((e: Error) => e.name !== 'AbortError' && setError(`Não foi possível carregar os episódios (${e.message}).`));
    return () => ctrl.abort();
  }, [item.id]); // Só ao abrir o item.

  const playableId = item.type === 'movie' ? item.id : episode?.id;

  const choose = (ep: VodEpisode) => {
    setPlayError('');
    setStartAt(progress[ep.id]);
    setEpisode(ep);
  };

  const handleTime = (t: number, d: number) => {
    if (!playableId || Math.abs(t - lastSaved) < 10) return;
    setLastSaved(t);
    onProgress(playableId, t, d);
  };

  const season = seasons?.[seasonIdx];
  const nextEpisode = season && episode ? season.episodes[season.episodes.findIndex((e) => e.id === episode.id) + 1] : undefined;

  return (
    <>
      <div className="player">
        {playableId ? (
          <HlsVideo
            key={playableId}
            src={streamUrl(playableId)}
            startAt={startAt}
            onTime={handleTime}
            onPlaying={() => setPlayError('')}
            onError={(d) => setPlayError(d)}
          />
        ) : (
          <>
            {item.image && <img className="backdrop" src={item.image} alt="" />}
            <div className="overlay">{error || (seasons ? 'Escolha um episódio' : 'Carregando episódios…')}</div>
          </>
        )}
        {playError && (
          <div className="overlay error">
            <p>Não foi possível reproduzir ({playError}).</p>
            <p className="hint">Tente de novo em instantes ou escolha outro título.</p>
          </div>
        )}
      </div>

      <section className="details">
        <div className="now-playing">
          <strong>{item.name}</strong>
          <span className="muted">{meta(item)}</span>
          {item.genre && <span className="tag">{item.genre}</span>}
          {episode && (
            <span className="muted">
              T{season?.number} E{episode.number} · {episode.name}
            </span>
          )}
          {nextEpisode && (
            <button className="next" onClick={() => choose(nextEpisode)}>
              Próximo episódio ▶
            </button>
          )}
        </div>
        {item.summary && <p className="description">{item.summary}</p>}

        {seasons && seasons.length > 0 && (
          <>
            {seasons.length > 1 && (
              <nav className="episodes">
                {seasons.map((s, i) => (
                  <button key={s.number} className={i === seasonIdx ? 'on' : ''} onClick={() => setSeasonIdx(i)}>
                    Temporada {s.number}
                  </button>
                ))}
              </nav>
            )}
            <ol className="episode-list">
              {season?.episodes.map((e) => (
                <li key={e.id}>
                  <button className={episode?.id === e.id ? 'on' : ''} onClick={() => choose(e)}>
                    <span className="ep-num">{e.number}</span>
                    <span className="info">
                      <span className="name">
                        {e.name}
                        {progress[e.id] ? <span className="muted"> · parou em {formatMinutes(Math.round(progress[e.id] / 60)) ?? '0 min'}</span> : null}
                      </span>
                      {e.description && <span className="sub">{e.description}</span>}
                    </span>
                    {e.minutes && <span className="muted">{formatMinutes(e.minutes)}</span>}
                  </button>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </>
  );
}
