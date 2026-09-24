import { useEffect, useMemo, useState } from 'react';
import Player from './Player';
import { parseM3U, type Channel } from './m3u';
import { SOURCES } from './sources';
import { load, save } from './storage';

const FAVORITES = 'favorites';
const ALL = '__all__';
const FAVS = '__favs__';

export default function App() {
  const [sourceUrl, setSourceUrl] = useState(() => load('source', SOURCES[0].url));
  const [customUrl, setCustomUrl] = useState('');
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState(ALL);
  const [current, setCurrent] = useState<Channel | null>(null);
  const [favorites, setFavorites] = useState<Record<string, Channel>>(() => load(FAVORITES, {}));

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setLoadError('');
    setGroup(ALL);
    fetch(sourceUrl, { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      })
      .then((text) => setChannels(parseM3U(text)))
      .catch((e: Error) => {
        if (e.name === 'AbortError') return;
        setChannels([]);
        setLoadError(`Não foi possível carregar a playlist (${e.message}).`);
      })
      .finally(() => setLoading(false));
    save('source', sourceUrl);
    return () => ctrl.abort();
  }, [sourceUrl]);

  useEffect(() => save(FAVORITES, favorites), [favorites]);

  const groups = useMemo(
    () => [...new Set(channels.map((c) => c.group))].sort((a, b) => a.localeCompare(b)),
    [channels],
  );

  const visible = useMemo(() => {
    const base = group === FAVS ? Object.values(favorites) : channels;
    const q = query.trim().toLowerCase();
    return base.filter(
      (c) => (group === ALL || group === FAVS || c.group === group) && (!q || c.name.toLowerCase().includes(q)),
    );
  }, [channels, favorites, group, query]);

  const toggleFavorite = (c: Channel) =>
    setFavorites((prev) => {
      const next = { ...prev };
      if (next[c.id]) delete next[c.id];
      else next[c.id] = c;
      return next;
    });

  const isPreset = SOURCES.some((s) => s.url === sourceUrl);

  return (
    <div className="app">
      <aside className="sidebar">
        <h1>📺 TV Idea</h1>

        <label>
          Playlist
          <select value={isPreset ? sourceUrl : ''} onChange={(e) => e.target.value && setSourceUrl(e.target.value)}>
            {!isPreset && <option value="">Personalizada</option>}
            {SOURCES.map((s) => (
              <option key={s.url} value={s.url}>
                {s.label}
              </option>
            ))}
          </select>
        </label>

        <form
          className="custom"
          onSubmit={(e) => {
            e.preventDefault();
            if (customUrl.trim()) setSourceUrl(customUrl.trim());
          }}
        >
          <input
            type="url"
            placeholder="Ou cole a URL de uma .m3u"
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
          />
          <button type="submit">Carregar</button>
        </form>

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
        </div>

        {loading && <p className="muted">Carregando playlist…</p>}
        {loadError && <p className="error-text">{loadError}</p>}
        {!loading && !loadError && <p className="muted">{visible.length} canais</p>}

        <ul className="channels">
          {visible.map((c) => (
            <li key={c.id} className={current?.id === c.id ? 'active' : ''}>
              <button className="channel" onClick={() => setCurrent(c)} title={c.url}>
                {c.logo ? (
                  <img src={c.logo} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                ) : (
                  <span className="logo-placeholder">{c.name[0]}</span>
                )}
                <span className="name">{c.name}</span>
              </button>
              <button
                className={`fav ${favorites[c.id] ? 'on' : ''}`}
                onClick={() => toggleFavorite(c)}
                aria-label={favorites[c.id] ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
              >
                {favorites[c.id] ? '★' : '☆'}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <main className="main">
        <Player channel={current} />
        {current && (
          <div className="now-playing">
            <strong>{current.name}</strong>
            <span className="muted">{current.group}</span>
          </div>
        )}
      </main>
    </div>
  );
}
