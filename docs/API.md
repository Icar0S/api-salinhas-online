# API (apps/api)

## Rotas

- `GET /maps` — índice paginado (`?page`, `?limit`), metadados + thumbnail, filtrável por `?tag`.
- `GET /maps/:id` — manifesto da versão mais recente. Resposta curta, `Cache-Control` curto (a "ponta
  móvel" do sistema — não é imutável).
- `GET /maps/:id/:version` — manifesto de versão específica. Imutável, `Cache-Control: public, max-age=31536000, immutable`.
- `GET /assets/:hash` — arquivo estático endereçado por conteúdo. Sempre imutável, sempre com ETag = hash.
- `GET /health` — liveness simples, sem tocar disco além de um stat.

## Cabeçalhos e comportamento

- **CORS**: allowlist explícita de origens (salinhaonline.com.br + ambientes de dev conhecidos), não
  `*` — mesmo com mapas públicos, não há motivo pra permitir hotlinking de qualquer origem consumir a
  API como CDN de terceiro sem saber.
- **ETag + condicional**: `If-None-Match` em qualquer rota, `304` quando bate. Trivial para assets
  imutáveis (ETag = hash do conteúdo); para `/maps/:id` (mutável) o ETag é o hash do manifesto atual.
- **Compressão**: Brotli/gzip no proxy reverso (não na aplicação) — texturas WebP e GLB com Meshopt já
  são binários comprimidos, então só o `map.json` (texto) se beneficia de verdade; deixar isso pro proxy
  evita reimplementar negociação de encoding na aplicação.
- **Auth**: nenhuma no MVP — mapas públicos. Se/quando existir mapa privado por empresa, o desenho que
  menos reabre a API é um token opaco por requisição (`Authorization: Bearer`) checado antes de resolver
  `:id` para um manifesto, com o índice `/maps` filtrando por tenant do token — não uma reescrita de rota.

## Deploy no servidor pessoal

- **Container**: a API roda em Docker, imagem fina, sem estado além de um volume montado com o diretório
  publicável (`dist/<id>/<version>/...`) — o mesmo layout que `map-build` produz.
- **Proxy reverso com TLS automático**: Caddy (renovação de certificado automática, config mínima) na
  frente, terminando TLS e fazendo a compressão do parágrafo acima.
- **Armazenamento**: um diretório por mapa/versão, assets endereçados por hash dentro dele — o layout é
  imutável por construção, então backup é `rsync`/`restic` incremental simples, sem lógica de
  invalidação.
- **Backup**: snapshot incremental periódico (ex.: diário) para um destino fora da máquina. Como o
  conteúdo é imutável por versão, um snapshot corrompido só perde o que foi publicado desde o snapshot
  anterior — nunca corrompe uma versão já publicada e servida.

## Limites — honestidade sobre o servidor pessoal

- **Banda**: upload residencial típico é o teto real, não a CPU nem o disco. Cada novo mapa de alguns
  MB, multiplicado por usuários simultâneos baixando pela primeira vez, é o cenário que estoura banda
  primeiro — não tráfego de API (que é só JSON pequeno).
- **Disponibilidade**: um único servidor pessoal é um único ponto de falha; aceitável para MVP com uma
  aplicação cliente e conhecida, não para SLA de terceiros.
- **Quando vira gargalo**: o conteúdo é imutável e cacheável por natureza — isso é exatamente o caso de
  uso ideal para colocar um **CDN gratuito na frente** (ex.: Cloudflare, modo proxy) antes de qualquer
  outra otimização. Como não há invalidação de cache a gerenciar (hash muda = URL muda), esse é o
  primeiro lever a puxar, não migrar hospedagem — só migrar quando o próprio servidor de origem não
  aguentar nem o tráfego de cache-miss do CDN.
