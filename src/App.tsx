import { useCallback, useEffect, useMemo, useState } from 'react';
import Movies from './Movies';
import Player from './Player';
import { fetchWithFallback } from './api';
import { currentProgramme, formatDay, formatTime, schedule, useGuide, useNow, type Programme } from './epg';
import { parseM3U, type Channel } from './m3u';
import { DEFAULT_SOURCE, SOURCES } from './sources';
import { useStreamStatus, type ChannelStatus } from './status';
import { load, save } from './storage';
import { scrollToPlayerOnMobile } from './mobile';
import { isPayTvChannel } from './paytv';

const FAVORITES = 'favorites.v2';
const ALL = '__all__';
/** Quantos canais desenhar por vez: listas grandes (dezenas de milhares) travariam o navegador. */
const PAGE = 200;
const FAVS = '__favs__';

const STATUS_LABEL: Record<ChannelStatus, string> = {
  online: 'Online',
  offline: 'Offline',
  unknown: 'Não verificado',
};

export default function App() {
  // Id de uma playlist pronta ou URL de uma playlist personalizada.
  const [source, setSource] = useState(() => load('source.v2', DEFAULT_SOURCE));
  const [customUrl, setCustomUrl] = useState('');
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState(ALL);
  const [hideOffline, setHideOffline] = useState(() => load('hideOffline', false));
  const [current, setCurrent] = useState<Channel | null>(null);
  const [streamIndex, setStreamIndex] = useState<number | null>(null);
  const [favorites, setFavorites] = useState<Record<string, Channel>>(() => load(FAVORITES, {}));
  const [mode, setMode] = useState<'live' | 'movies'>(() => load('mode', 'live'));
  const guide = useGuide();
  const now = useNow();

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setLoadError('');
    setGroup((g) => (g === FAVS ? g : ALL));
    const preset = SOURCES.find((s) => s.id === source);
    const urls = preset?.urls ?? [source];
    // Nas listas prontas: só as categorias pedidas e nada de TV paga (ver paytv.ts).
    const keep = (c: Channel) =>
      !preset || ((!preset.groups || preset.groups.includes(c.group)) && !isPayTvChannel(c));
    setChannels([]);
    // Cada playlist aparece assim que chega; uma fonte lenta não segura as outras.
    const texts: (string | undefined)[] = urls.map(() => undefined);
    const errors: Error[] = [];
    let pending = urls.length;
    urls.forEach((url, i) => {
      fetchWithFallback(url, (r) => r.text(), ctrl.signal)
        .then((text) => {
          texts[i] = text;
          setChannels(parseM3U(texts.filter((t) => t !== undefined).join('\n')).filter(keep));
        })
        .catch((e: Error) => errors.push(e))
        .finally(() => {
          if (ctrl.signal.aborted || --pending > 0) return;
          setLoading(false);
          if (errors.length === urls.length) {
            setLoadError(`Não foi possível carregar a playlist (${errors[0].message}).`);
          } else if (errors.length) {
            setLoadError(`${errors.length} de ${urls.length} playlists não carregaram; mostrando o restante.`);
          }
        });
    });
    save('source.v2', source);
    return () => ctrl.abort();
  }, [source]);

  useEffect(() => save(FAVORITES, favorites), [favorites]);
  useEffect(() => save('hideOffline', hideOffline), [hideOffline]);
  useEffect(() => save('mode', mode), [mode]);

  const groups = useMemo(
    () => [...new Set(channels.map((c) => c.group))].sort((a, b) => a.localeCompare(b)),
    [channels],
  );

  // Filtro sem o status: é esta lista que é verificada em segundo plano.
  const filtered = useMemo(() => {
    const base = group === FAVS ? Object.values(favorites) : channels;
    const q = query.trim().toLowerCase();
    return base.filter(
      (c) => (group === ALL || group === FAVS || c.group === group) && (!q || c.name.toLowerCase().includes(q)),
    );
  }, [channels, favorites, group, query]);

  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [channels, group, query, hideOffline]);

  // Só verifica o status dos canais que estão na tela.
  const toCheck = useMemo(() => filtered.slice(0, limit), [filtered, limit]);
  const { statusOf, reasonOf, record, checking, apiAvailable } = useStreamStatus(toCheck);

  const visible = useMemo(
    () => (hideOffline ? filtered.filter((c) => statusOf(c) !== 'offline') : filtered),
    [filtered, hideOffline, statusOf],
  );

  const counts = useMemo(() => {
    const c = { online: 0, offline: 0, unknown: 0 };
    for (const ch of filtered) c[statusOf(ch)]++;
    return c;
  }, [filtered, statusOf]);

  const onResult = useCallback((url: string, ok: boolean) => record({ [url]: { ok } }), [record]);

  const select = (c: Channel) => {
    scrollToPlayerOnMobile();
    setCurrent(c);
    setStreamIndex(null);
  };

  const toggleFavorite = (c: Channel) =>
    setFavorites((prev) => {
      const next = { ...prev };
      if (next[c.id]) delete next[c.id];
      else next[c.id] = c;
      return next;
    });

  const isPreset = SOURCES.some((s) => s.id === source);
  const progsOf = (c: Channel) => (c.epgId ? guide?.channels[c.epgId] : undefined);
  const currentSchedule = current ? schedule(progsOf(current), now) : [];

  const header = (
    <header className="header">
      <h1>📺 TV Idea</h1>
      <nav className="tabs">
        <button className={mode === 'live' ? 'on' : ''} onClick={() => setMode('live')}>
          Ao vivo
        </button>
        <button className={mode === 'movies' ? 'on' : ''} onClick={() => setMode('movies')}>
          Filmes e séries
        </button>
      </nav>
    </header>
  );

  if (mode === 'movies') {
    return (
      <div className="app">
        <Movies header={header} />
      </div>
    );
  }

  return (
    <div className="app">
      <aside className="sidebar">
        {header}

        <label>
          Playlist
          <select value={isPreset ? source : ''} onChange={(e) => e.target.value && setSource(e.target.value)}>
            {!isPreset && <option value="">Personalizada</option>}
            {SOURCES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>

        <details className="more-options" open={!isPreset}>
          <summary>Usar outra lista (.m3u)</summary>
          <form
            className="custom"
            onSubmit={(e) => {
              e.preventDefault();
              if (customUrl.trim()) setSource(customUrl.trim());
            }}
          >
            <input
              type="url"
              placeholder="Cole a URL de uma .m3u"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
            />
            <button type="submit">Carregar</button>
          </form>
        </details>

        <div className="filters">
          <input type="search" placeholder="Buscar canal…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value={ALL}>Todas as categorias</option>
            <option value={FAVS}>★ Favoritos ({Object.keys(favorites).length})</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          {apiAvailable && (
            <label className="check">
              <input type="checkbox" checked={hideOffline} onChange={(e) => setHideOffline(e.target.checked)} />
              Ocultar canais offline
            </label>
          )}
        </div>

        {loading && <p className="muted">{channels.length ? 'Carregando mais canais…' : 'Carregando playlist…'}</p>}
        {loadError && <p className="error-text">{loadError}</p>}
        {channels.length > 0 && (
          <p className="muted">
            {visible.length} canais
            {apiAvailable && (
              <>
                {' · '}
                <span className="dot online" /> {counts.online} <span className="dot offline" /> {counts.offline}
                {checking && ' · verificando…'}
              </>
            )}
          </p>
        )}

        <ul className="channels">
          {visible.slice(0, limit).map((c) => {
            const status = statusOf(c);
            const now_ = currentProgramme(progsOf(c), now);
            return (
              <li key={c.id} className={`${current?.id === c.id ? 'active' : ''} ${status}`}>
                <button className="channel" onClick={() => select(c)}>
                  <span
                    className={`dot ${status}`}
                    title={status === 'offline' ? `Offline: ${reasonOf(c) ?? 'sem resposta'}` : STATUS_LABEL[status]}
                  />
                  {c.logo ? (
                    <img src={c.logo} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                  ) : (
                    <span className="logo-placeholder">{c.name[0]}</span>
                  )}
                  <span className="info">
                    <span className="name">{c.name}</span>
                    {now_ ? (
                      <span className="sub">{now_[2]}</span>
                    ) : (
                      c.tags.length > 0 && <span className="sub">{c.tags.join(' · ')}</span>
                    )}
                  </span>
                </button>
                <button
                  className={`fav ${favorites[c.id] ? 'on' : ''}`}
                  onClick={() => toggleFavorite(c)}
                  aria-label={favorites[c.id] ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                >
                  {favorites[c.id] ? '★' : '☆'}
                </button>
              </li>
            );
          })}
          {visible.length > limit && (
            <li>
              <button className="more" onClick={() => setLimit((l) => l + PAGE)}>
                Mostrar mais {Math.min(PAGE, visible.length - limit)} de {visible.length - limit} restantes
              </button>
            </li>
          )}
        </ul>
      </aside>

      <main className="main">
        <Player channel={current} streamIndex={streamIndex} onResult={onResult} />
        {current && (
          <section className="details">
            <div className="now-playing">
              <strong>{current.name}</strong>
              <span className="muted">{current.group}</span>
              {current.tags.map((t) => (
                <span key={t} className="tag">
                  {t}
                </span>
              ))}
              {current.streams.length > 1 && (
                <span className="sources">
                  Fonte:
                  <button className={streamIndex === null ? 'on' : ''} onClick={() => setStreamIndex(null)}>
                    auto
                  </button>
                  {current.streams.map((s, i) => (
                    <button
                      key={s.url}
                      className={streamIndex === i ? 'on' : ''}
                      onClick={() => setStreamIndex(i)}
                      title={s.url}
                    >
                      {i + 1}
                    </button>
                  ))}
                </span>
              )}
            </div>
            <Schedule progs={currentSchedule} now={now} hasGuide={Boolean(guide)} />
          </section>
        )}
      </main>
    </div>
  );
}

function Schedule({ progs, now, hasGuide }: { progs: Programme[]; now: number; hasGuide: boolean }) {
  if (!progs.length) {
    return <p className="muted">{hasGuide ? 'Sem programação disponível para este canal.' : 'Guia de programação indisponível.'}</p>;
  }
  let lastDay = '';
  return (
    <ol className="schedule">
      {progs.map((p) => {
        const live = p[0] <= now && now < p[1];
        const day = formatDay(p[0], now);
        const showDay = day !== lastDay;
        lastDay = day;
        return (
          <li key={p[0]} className={live ? 'live' : ''}>
            {showDay && <div className="day">{day}</div>}
            <div className="prog">
              <time>{formatTime(p[0])}</time>
              <div>
                <div className="title">
                  {live && <span className="live-badge">AGORA</span>} {p[2]}
                </div>
                {live && (
                  <div className="progress">
                    <div style={{ width: `${((now - p[0]) / (p[1] - p[0])) * 100}%` }} />
                  </div>
                )}
                {p[3] && <div className="desc">{p[3]}</div>}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
