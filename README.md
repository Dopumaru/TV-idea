# TV Idea

Player pessoal de TV ao vivo que roda no navegador. Carrega playlists M3U públicas (por padrão as do projeto
[iptv-org/iptv](https://github.com/iptv-org/iptv), que só reúne canais de acesso livre) e toca os streams HLS com `hls.js`.

## Publicar na Vercel (sem rodar nada local)

1. Entre em [vercel.com](https://vercel.com) com a conta do GitHub.
2. **Add New… → Project** e importe `Dopumaru/TV-idea`. O framework (Vite) é detectado sozinho; clique em **Deploy**.
3. Pronto: cada push na `main` atualiza o site, e cada pull request ganha um link de prévia.

As funções de `/api` rodam em São Paulo (`gru1`, em `vercel.json`), o que ajuda com canais bloqueados fora do Brasil.

### Proteger com senha (recomendado)

O app é para uso pessoal. Para que só você acesse o site e o proxy:

1. Na Vercel, abra o projeto → **Settings → Environment Variables**.
2. Crie a variável `APP_PASSWORD` com a senha que quiser (ambientes Production e Preview) e salve.
3. Em **Deployments**, clique nos três pontos do último deploy → **Redeploy**.

O navegador passa a pedir usuário e senha: o usuário pode ser qualquer um; a senha é a da variável.
Sem a variável, o site fica aberto. (`middleware.ts`)

> O plano gratuito tem 100 GB/mês de tráfego. Canais que passam pelo proxy (links `http://` ou que exigem
> cabeçalhos) consomem esse tráfego — cerca de 1 GB por hora assistida em 720p.

## Funcionalidades

- Playlists prontas ou qualquer URL `.m3u`. A padrão junta a TV aberta brasileira (iptv-org) com os
  ~180 canais ao vivo da [Pluto TV Brasil](https://pluto.tv/br) (gratuita, com anúncios), com as categorias
  unificadas em português
- Links repetidos do mesmo canal viram um canal só, com troca automática de fonte quando uma falha
- **Status online/offline**: os canais da lista são verificados em segundo plano (resultado guardado por 3h),
  com opção de ocultar os offline
- **Guia de programação**: "agora" na lista de canais e a grade das próximas horas do canal aberto
- **Filmes e séries sob demanda**: o catálogo gratuito da Pluto TV Brasil (~3.700 títulos dublados ou
  nacionais, em ~100 categorias), com busca, temporadas e episódios, "próximo episódio" e "continuar
  assistindo". Também há clássicos de domínio público do [Internet Archive](https://archive.org)
- Busca, filtro por categoria e favoritos (salvos no navegador)

## Como funciona

- `api/proxy.ts` — proxy de streams. Resolve CORS, links `http://` num site `https://` e cabeçalhos
  exigidos (User-Agent/Referer). Playlists HLS são reescritas para os segmentos também passarem por ele.
  O app só usa o proxy quando precisa (ou quando o link direto falha).
- `api/check.ts` — verifica em lote se os streams respondem.
- `api/pluto.ts` — integração com a Pluto TV Brasil: playlist ao vivo, catálogo sob demanda, temporadas e
  links de reprodução com sessão sempre válida. Os anúncios da Pluto vêm inseridos no vídeo, como no app
  oficial, e a região é a do servidor (São Paulo). Só as playlists `.m3u8` passam pelo proxy; os segmentos de
  vídeo vão direto do CDN da Pluto para o navegador. Dados dos canais de
  [i.mjh.nz](https://github.com/matthuisman/i.mjh.nz).
- `.github/workflows/epg.yml` — duas vezes por dia baixa a programação dos canais BR/PT com o
  [grabber do iptv-org/epg](https://github.com/iptv-org/epg) e publica `epg.json` na branch `epg-data`.
  O guia da Pluto TV vem pronto de [i.mjh.nz](https://github.com/matthuisman/i.mjh.nz).
  Dá para rodar na hora em **Actions → Guia de programação → Run workflow**.

## Desenvolvimento local (opcional)

```bash
npm install
npm run dev      # http://localhost:5173 (inclui as funções de /api)
npm test
npm run build
```

## Limitações

- Muitos links de playlists públicas ficam fora do ar ou mudam com frequência.
- Alguns canais só transmitem em certos horários (marcados como "Not 24/7").
- O guia cobre só os canais que existem em algum site de programação suportado pelo iptv-org/epg.
