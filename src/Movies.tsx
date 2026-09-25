import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CATEGORIES,
  detailsPageUrl,
  getItem,
  loadSubtitle,
  PAGE_SIZE,
  searchItems,
  thumbnailUrl,
  type ItemDetails,
  type SearchItem,
} from './archive';
import PlutoVod from './PlutoVod';
import { scrollToPlayerOnMobile } from './mobile';
import { load, save } from './storage';

const RECENT = 'vod-recent';
const RECENT_ID = '__recent__';
const MAX_RECENT = 30;

interface Recent extends SearchItem {
  /** Arquivo e posição (s) onde parou. */
  file?: string;
  position?: number;
  at: number;
}

type Catalog = 'pluto' | 'archive';

/** Aba de filmes e séries: catálogo da Pluto TV (padrão) ou clássicos do Internet Archive. */
export default function Movies({ header }: { header: ReactNode }) {
  const [catalog, setCatalog] = useState<Catalog>(() => load('vod-source', 'pluto'));
  useEffect(() => save('vod-source', catalog), [catalog]);
  const full = (
    <>
      {header}
      <label>
        Catálogo
        <select value={catalog} onChange={(e) => setCatalog(e.target.value as Catalog)}>
          <option value="pluto">Pluto TV: filmes e séries dublados</option>
          <option value="archive">Clássicos de domínio público (Internet Archive)</option>
        </select>
      </label>
    </>
  );
  return catalog === 'pluto' ? <PlutoVod header={full} /> : <ArchiveMovies header={full} />;
}

function ArchiveMovies({ header }: { header: ReactNode }) {
  const [categoryId, setCategoryId] = useState(() => load('vod-category', CATEGORIES[0].id));
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [items, setItems] = useState<SearchItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [recent, setRecent] = useState<Recent[]>(() => load(RECENT, []));
  const [selected, setSelected] = useState<SearchItem | null>(null);

  const category = categoryId === RECENT_ID ? undefined : CATEGORIES.find((c) => c.id === categoryId) ?? CATEGORIES[0];

  useEffect(() => save('vod-category', categoryId), [categoryId]);
  useEffect(() => save(RECENT, recent), [recent]);

  useEffect(() => {
    if (!category) return;
    const ctrl = new AbortController();
    setLoading(true);
    setError('');
    searchItems(category, submitted, page, ctrl.signal)
      .then((r) => {
        setTotal(r.total);
        setItems((prev) => {
          const seen = new Set(prev.map((i) => i.id));
          return [...prev, ...r.items.filter((i) => !seen.has(i.id))];
        });
      })
      .catch((e: Error) => e.name !== 'AbortError' && setError(`Não foi possível buscar no Internet Archive (${e.message}).`))
      .finally(() => !ctrl.signal.aborted && setLoading(false));
    return () => ctrl.abort();
  }, [category, submitted, page]);

  /** Nova busca: zera a lista junto com a mudança, para não misturar páginas. */
  const restart = (update: () => void) => {
    setItems([]);
    setTotal(0);
    setPage(1);
    update();
  };

  const list: SearchItem[] = categoryId === RECENT_ID ? recent : items;
  const resume = selected ? recent.find((r) => r.id === selected.id) : undefined;

  const remember = (item: SearchItem, file: string, position: number) =>
    setRecent((prev) =>
      [{ id: item.id, title: item.title, year: item.year, file, position, at: Date.now() }, ...prev.filter((r) => r.id !== item.id)].slice(
        0,
        MAX_RECENT,
      ),
    );

  return (
    <>
      <aside className="sidebar">
        {header}
        <label>
          Categoria
          <select value={categoryId} onChange={(e) => {
              const id = e.target.value;
              restart(() => setCategoryId(id));
            }}>
            {recent.length > 0 && <option value={RECENT_ID}>▶ Continuar assistindo ({recent.length})</option>}
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        {categoryId !== RECENT_ID && (
          <form
            className="custom"
            onSubmit={(e) => {
              e.preventDefault();
              restart(() => setSubmitted(query.trim()));
            }}
          >
            <input type="search" placeholder="Buscar título…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <button type="submit">Buscar</button>
          </form>
        )}
        {error && <p className="error-text">{error}</p>}
        {categoryId !== RECENT_ID && !error && (
          <p className="muted">{loading && !items.length ? 'Buscando…' : `${total.toLocaleString('pt-BR')} títulos`}</p>
        )}

        <ul className="channels vod">
          {list.map((item) => (
            <li key={item.id} className={selected?.id === item.id ? 'active' : ''}>
              <button className="channel" onClick={() => {
                setSelected(item);
                scrollToPlayerOnMobile();
              }}>
                <img src={thumbnailUrl(item.id)} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                <span className="info">
                  <span className="name">{item.title}</span>
                  {item.year && <span className="sub">{item.year}</span>}
                </span>
              </button>
            </li>
          ))}
          {categoryId !== RECENT_ID && items.length > 0 && items.length < total && (
            <li>
              <button className="more" disabled={loading} onClick={() => setPage((p) => p + 1)}>
                {loading ? 'Carregando…' : `Carregar mais ${PAGE_SIZE}`}
              </button>
            </li>
          )}
        </ul>
        <p className="muted credit">
          Filmes e séries de domínio público do <a href="https://archive.org" target="_blank" rel="noreferrer">Internet Archive</a>.
        </p>
      </aside>

      <main className="main">
        {selected ? (
          <MoviePlayer key={selected.id} item={selected} resume={resume} onProgress={remember} />
        ) : (
          <div className="player idle">
            <div className="overlay">Escolha um filme ou série na lista</div>
          </div>
        )}
      </main>
    </>
  );
}

interface PlayerProps {
  item: SearchItem;
  resume?: Recent;
  onProgress: (item: SearchItem, file: string, position: number) => void;
}

function MoviePlayer({ item, resume, onProgress }: PlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [details, setDetails] = useState<ItemDetails | null>(null);
  const [error, setError] = useState('');
  const [fileIndex, setFileIndex] = useState(0);
  const [subIndex, setSubIndex] = useState(-1);
  const [subUrl, setSubUrl] = useState<string | null>(null);
  const [playError, setPlayError] = useState(false);
  const lastSaved = useRef(0);
  // Só a posição salva ao abrir o item: não deve mudar enquanto assiste.
  const [initialResume] = useState(resume);

  useEffect(() => {
    const ctrl = new AbortController();
    getItem(item.id, ctrl.signal)
      .then((d) => {
        setDetails(d);
        const idx = d.videos.findIndex((v) => v.name === initialResume?.file);
        setFileIndex(idx >= 0 ? idx : 0);
        setSubIndex(d.subtitles.findIndex((s) => s.portuguese));
      })
      .catch((e: Error) => e.name !== 'AbortError' && setError(`Não foi possível abrir este título (${e.message}).`));
    return () => ctrl.abort();
  }, [item.id, initialResume]);

  const video = details?.videos[fileIndex];

  useEffect(() => {
    setSubUrl(null);
    const sub = details?.subtitles[subIndex];
    if (!sub) return;
    const ctrl = new AbortController();
    let url: string | null = null;
    loadSubtitle(sub.url, ctrl.signal)
      .then((u) => {
        url = u;
        setSubUrl(u);
      })
      .catch(() => {
        /* sem legenda: o vídeo toca normalmente */
      });
    return () => {
      ctrl.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [details, subIndex]);

  // Mostra a legenda carregada (o <track> novo começa desativado).
  useEffect(() => {
    const tracks = videoRef.current?.textTracks;
    if (tracks?.length) tracks[0].mode = 'showing';
  }, [subUrl]);

  if (error) {
    return (
      <div className="player">
        <div className="overlay error">
          <p>{error}</p>
        </div>
      </div>
    );
  }
  if (!details) {
    return (
      <div className="player">
        <div className="overlay">Carregando {item.title}…</div>
      </div>
    );
  }

  return (
    <>
      <div className="player">
        {video ? (
          <video
            ref={videoRef}
            key={video.url}
            src={video.url}
            controls
            autoPlay
            playsInline
            onPlaying={() => setPlayError(false)}
            onError={() => setPlayError(true)}
            onLoadedMetadata={(e) => {
              const pos = initialResume?.file === video.name ? initialResume.position ?? 0 : 0;
              const v = e.currentTarget;
              if (pos > 30 && pos < v.duration - 60) v.currentTime = pos;
            }}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              if (Math.abs(t - lastSaved.current) >= 10) {
                lastSaved.current = t;
                onProgress(item, video.name, t);
              }
            }}
          >
            {subUrl && <track kind="subtitles" src={subUrl} srcLang="pt" label="Legenda" default />}
          </video>
        ) : (
          <div className="overlay">Este título não tem vídeo em formato compatível com o navegador.</div>
        )}
        {playError && (
          <div className="overlay error">
            <p>Não foi possível reproduzir este arquivo.</p>
            <p className="hint">
              <a href={detailsPageUrl(item.id)} target="_blank" rel="noreferrer">
                Abrir no archive.org
              </a>
            </p>
          </div>
        )}
      </div>

      <section className="details">
        <div className="now-playing">
          <strong>{details.title}</strong>
          {details.year && <span className="muted">{details.year}</span>}
          {details.subtitles.length > 0 && (
            <label className="inline">
              Legenda
              <select value={subIndex} onChange={(e) => setSubIndex(Number(e.target.value))}>
                <option value={-1}>Nenhuma</option>
                {details.subtitles.map((s, i) => (
                  <option key={s.name} value={i}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <a className="muted" href={detailsPageUrl(item.id)} target="_blank" rel="noreferrer">
            archive.org ↗
          </a>
        </div>

        {details.videos.length > 1 && (
          <ol className="episodes">
            {details.videos.map((v, i) => (
              <li key={v.name}>
                <button className={i === fileIndex ? 'on' : ''} onClick={() => setFileIndex(i)}>
                  {v.label}
                </button>
              </li>
            ))}
          </ol>
        )}
        {details.description && <p className="description">{details.description}</p>}
      </section>
    </>
  );
}
