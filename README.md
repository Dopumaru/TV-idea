# TV Idea

Player pessoal de TV ao vivo que roda no navegador. Carrega playlists M3U públicas (por padrão as do projeto
[iptv-org/iptv](https://github.com/iptv-org/iptv), que só reúne canais de acesso livre) e toca os streams HLS com `hls.js`.

## Publicar na Vercel (sem rodar nada local)

1. Entre em [vercel.com](https://vercel.com) com a conta do GitHub.
2. **Add New… → Project** e importe `Dopumaru/TV-idea`. O framework (Vite) é detectado sozinho; clique em **Deploy**.
3. Pronto: cada push na `main` atualiza o site, e cada pull request ganha um link de prévia.

As funções de `/api` rodam em São Paulo (`gru1`, em `vercel.json`), o que ajuda com canais bloqueados fora do Brasil.

### Repositório privado

O app funciona com o repositório privado. Só o guia de programação precisa de um token, porque ele fica
na branch `epg-data` do repositório:

1. No GitHub: **Settings (do seu perfil) → Developer settings → Personal access tokens → Fine-grained tokens →
   Generate new token**. Em *Repository access* escolha **Only select repositories → TV-idea**; em
   *Permissions → Repository permissions → Contents* escolha **Read-only**. Gere e copie o token.
2. Na Vercel: **Settings → Environment Variables** → crie `GITHUB_TOKEN` com o token (Production e Preview).
3. **Deployments → ⋯ → Redeploy**.

Sem o token, o app funciona normalmente, só sem o guia. (`api/epg.ts`)

### Senha

O site inteiro (páginas e `/api`) pede usuário e senha (`middleware.ts`). O usuário pode ser qualquer um;
a senha está fixa em `middleware.ts`. Como o repositório é público, ela fica visível no GitHub: para
escondê-la, torne o repositório privado ou defina a variável `APP_PASSWORD` na Vercel (Settings →
Environment Variables → Redeploy), que substitui a senha fixa.

## Funcionalidades

- Playlists prontas ou qualquer URL `.m3u`. A padrão junta a TV aberta brasileira (iptv-org), os
  ~180 canais ao vivo da [Pluto TV Brasil](https://pluto.tv/br) (gratuita, com anúncios) e canais em
  português de outros países (Portugal, Angola, Moçambique…), com as categorias unificadas em português
- **Filtro de TV paga** nas listas prontas: o iptv-org às vezes lista links "abertos" de canais pagos
  (ESPN, SporTV, DAZN, HBO, Telecine, AXN, Disney…), que provavelmente são retransmissões não autorizadas.
  O app esconde essas marcas (`src/paytv.ts`, lista de melhor esforço) para ficar só com conteúdo gratuito.
  Canais da Pluto TV são licenciados e não passam pelo filtro. Listas coladas pela URL não são filtradas
- Lista **"Esportes: todos"**: junta os canais de esporte da TV aberta, da Pluto TV e da categoria de
  esportes do iptv-org (mundo todo); com "Ocultar canais offline" ficam só os que estão no ar
- Toca streams HLS (`.m3u8`) e arquivos de vídeo comuns (`.mp4`, `.webm`, `.m4v`, `.mov` com codecs que o
  navegador suporta). Arquivos de vídeo vão direto do servidor de origem para o navegador (nunca pelo proxy),
  então precisam de link `https://`; `.mkv` não é suportado pelos navegadores
- Layout para celular: cabeçalho e player fixos no topo, lista rolando por baixo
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
- `api/epg.ts` — entrega o guia de programação (`epg.json` da branch `epg-data`), comprimido e com cache;
  usa `GITHUB_TOKEN` se o repositório for privado.
- `api/diag.ts` — diagnóstico: abra `/api/diag` no site para ver como a Pluto TV e o Plex enxergam o
  servidor (país detectado, páginas e quantidade de canais/títulos visíveis do Brasil).
- `api/pluto.ts` — integração com a Pluto TV Brasil: playlist ao vivo, catálogo sob demanda, temporadas e
  links de reprodução com sessão sempre válida. Os anúncios da Pluto vêm inseridos no vídeo, como no app
  oficial, e a região é a do servidor (São Paulo). Só as playlists `.m3u8` passam pelo proxy; os segmentos de
  vídeo vão direto do CDN da Pluto para o navegador. Dados dos canais de
  [i.mjh.nz](https://github.com/matthuisman/i.mjh.nz).
- `.github/workflows/epg.yml` — duas vezes por dia baixa a programação dos canais BR/PT com o
  [grabber do iptv-org/epg](https://github.com/iptv-org/epg) e publica `epg.json` na branch `epg-data` (lido pelo app via `/api/epg`).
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
