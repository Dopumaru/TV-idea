# TV Idea

Player pessoal de TV ao vivo que roda no navegador. Carrega playlists M3U públicas (por padrão as do projeto
[iptv-org/iptv](https://github.com/iptv-org/iptv), que só reúne canais de acesso livre) e toca os streams HLS com `hls.js`.

## Rodar

```bash
npm install
npm run dev      # http://localhost:5173
```

Outros comandos: `npm run build` (gera `dist/`), `npm run preview`, `npm test`.

## Funcionalidades

- Playlists prontas (Brasil, Portugal, em português, notícias, documentários…) ou qualquer URL `.m3u`
- Busca, filtro por categoria e favoritos (salvos no navegador)
- Mensagem de erro com botão para copiar a URL e abrir no VLC quando o stream não toca no navegador

## Limitações conhecidas

- Muitos links de playlists públicas ficam fora do ar ou mudam com frequência.
- Alguns streams bloqueiam acesso por região ou não liberam CORS, então não tocam no navegador
  (no VLC ou num app nativo costumam funcionar).
- Streams `http://` são bloqueados se o app for servido por `https://` (mixed content). Em `localhost` funcionam.

## Estrutura

- `src/m3u.ts` — parser de M3U (com testes em `src/m3u.test.ts`)
- `src/Player.tsx` — player HLS com tratamento de erros
- `src/App.tsx` — lista de canais, filtros e favoritos
- `src/sources.ts` — playlists pré-configuradas
