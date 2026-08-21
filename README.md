# Map Registry

Registry de mapas 3D prontos, servidos por HTTP, para o [salinhaonline.com.br](https://salinhaonline.com.br)
(e potencialmente outros clientes). O produto é o **formato de mapa** e as ferramentas que garantem que
um mapa é válido — o renderizador é implementação de referência, a API é entrega de arquivos estáticos
com um índice.

## Estrutura

```
apps/api/            API HTTP (GET /maps, /maps/:id, /maps/:id/:version, assets estáticos)
packages/schema/      JSON Schema do map.json + exemplos de referência
packages/cli/         map-build (empacotamento) e map-lint (validação)
packages/viewer/      Renderizador de referência em Three.js, biblioteca embutível
                       + demo/quality-test.html, demo/office.html (provas de qualidade visual)
                       + demo/preview.html (visualizador genérico de qualquer GLB, ver Status)
content-src/          Fontes de conteúdo que não são o formato oficial ainda (scripts Blender):
                       quality-test-room/, office-demo/ (Kenney, bake próprio), office-lowpoly/
                       (BlendSwap CC-BY-SA, ainda não integrado)
docs/                 Especificação do formato, convenção de Blender, pipeline, viewer, API, qualidade
PLAN.md               Plano de fatias verticais e riscos
```

## Status

Fatia 1 do [`PLAN.md`](PLAN.md) rodando de ponta a ponta: Blender → build → API → viewer, com um mapa
sintético (sala cúbica, ver abaixo) atravessando o caminho inteiro e renderizando no navegador.

| Pacote | O que faz hoje |
|---|---|
| `packages/schema` | **Funciona.** Schema formal + `pnpm run validate` valida os exemplos contra ele. |
| `packages/cli` | **Parcial.** `dev-fixture.mjs` gera conteúdo publicável sem Blender (ver nota abaixo). `map-build`/`map-lint` de verdade ainda não existem — ver [`docs/PIPELINE.md`](docs/PIPELINE.md). |
| `packages/viewer` | **Funciona.** Carrega manifesto por URL, material assado (dia/noite + lightmap por canal), probes de SH com k-NN, objeto dinâmico iluminado via `onBeforeCompile`, overlay de debug, HUD. Câmera é orbit, não primeira/terceira pessoa com colisão ainda — ver [`docs/VIEWER.md`](docs/VIEWER.md). |
| `apps/api` | **Funciona.** `GET /maps`, `/maps/:id`, `/maps/:id/:version`, assets estáticos com cache imutável — ver [`docs/API.md`](docs/API.md). |

**Sobre o conteúdo em `content/`:** não há Blender disponível neste ambiente de desenvolvimento, então
`packages/cli/scripts/dev-fixture.mjs` gera uma sala cúbica sem ele — geometria feita à mão (GLB
construído byte a byte) e coeficientes de SH calculados analiticamente (harmônicos esféricos reais
avaliados na direção da luz + termo ambiente uniforme), **não renderizados no Cycles**. O formato do
manifesto e o layout binário dos probes são exatamente os que o pipeline real vai produzir — API e
viewer não mudam quando isso virar bake de verdade. Ver o cabeçalho do script para detalhes.

**Sobre `packages/viewer/demo/quality-test.html`:** depois disso, instalamos o Blender (via `winget`)
só pra responder uma pergunta separada — dá pra chegar na qualidade visual do `my-room-in-3d`/
`bruno-simon.com`? A resposta ficou sim: uma sala montada com o
[Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit) (CC0) + bake real de Cycles (GI, sombra
suave, luz de acento), assado em vertex color e renderizado no navegador **sem nenhuma luz viva no
viewer**. Isto **não é o formato de mapa oficial ainda** — o schema assume textura assada, não vertex
color, e o bake foi um script solto, não o `map-build` real. Ver
[`content-src/quality-test-room/README.md`](content-src/quality-test-room/README.md) para o que falta
pra isso virar pipeline de verdade.

**Sobre `packages/viewer/demo/office.html`:** a mesma técnica aplicada num escritório completo — 12
baias de mesa individuais, 2 salas de reunião, war room, cafeteria e lounge (17 salas, ~80×30m), o
exemplo real de mapa que a API serviria pro salinhaonline. Planta baixa e paleta de cores vêm de
[`content-src/office-demo/office.json`](content-src/office-demo/office.json), editável sem tocar
Python — mudar a paleta recolore o escritório inteiro de uma vez porque o kit compartilha só 15
materiais entre as 140 peças. Mesma ressalva do `quality-test-room`: ver
[`content-src/office-demo/README.md`](content-src/office-demo/README.md) para o que falta pra isso
virar pipeline de verdade (e os bugs reais de posicionamento que apareceram ao escalar de uma sala
pra dezessete, documentados lá). O chão do escritório foi editado à mão no Blender depois (todas as
salas agora ficam sobre um único piso acessível, sem "flutuar" isoladas) — ver a seção "Editar
visualmente" nesse README pra como abrir o `.blend` de verdade e mexer com o mouse.

**Sobre `content-src/office-lowpoly/`:** um segundo asset de escritório, baixado do
[BlendSwap](https://www.blendswap.com/blends/view/81253) — já era um layout de escritório inteiro (9
baias com monitor, sofás, sala de reunião, copa, cozinha, banheiros), só faltava cor e luz. Achamos que
os materiais usavam o node "Diffuse BSDF" do Cycles de 2015 (o glTF moderno só entende "Principled
BSDF"), por isso saía tudo cinza — reconstruído do zero com uma paleta tema "escritório de TI/QA" em
[`content-src/office-lowpoly/style.json`](content-src/office-lowpoly/style.json) (editável, mesma ideia
do `office.json`) e bake real de Cycles. Licença **CC-BY-SA** (diferente do Kenney, que é CC0) — exige
atribuição e que derivados publicados sejam licenciados igual; vale decisão consciente do produto. Ver
[`content-src/office-lowpoly/README.md`](content-src/office-lowpoly/README.md).

**Sobre `packages/viewer/demo/preview.html`:** visualizador genérico — aponta pra qualquer GLB em
`packages/viewer/demo/assets/` via `?glb=`, detecta sozinho se o material é vertex color (bake) ou
textura normal. É a ferramenta certa pra olhar qualquer coisa nova que cair em `content-src/` sem
precisar escrever uma página de demo dedicada pra cada asset.

## Como rodar localmente

Pré-requisitos: Node ≥ 20, [pnpm](https://pnpm.io) 9.

```sh
pnpm install       # instala as dependências de todo o workspace
pnpm run validate  # valida os exemplos em packages/schema/examples contra map.schema.json
pnpm run fixture   # (re)gera content/office-cubebox/0.1.0 — só precisa rodar de novo se mexer no gerador
pnpm run dev       # sobe a API (porta 4000) e a demo do viewer (porta 5173) juntas
```

Com `pnpm run dev` rodando, tem quatro demos:

- **http://localhost:5173** — a sala do pipeline real (Fatia 1: manifesto vindo da API, probes de SH,
  cubo dinâmico se movendo). Teclas: `N` alterna dia/noite, `P` liga/desliga o overlay de debug.
- **http://localhost:5173/quality-test.html** — uma sala montada com o Kenney Furniture Kit + bake real
  de Cycles (ver nota acima). Arraste pra orbitar, scroll pra zoom.
- **http://localhost:5173/office.html** — o escritório completo (12 baias, salas de reunião, war room,
  cafeteria, lounge) na mesma técnica, câmera isométrica de cima, chão único conectando tudo. Arraste
  pra orbitar, scroll pra zoom.
- **http://localhost:5173/preview.html** — visualizador genérico: abre com `office.glb` por padrão e
  mostra links clicáveis pros outros GLBs em `packages/viewer/demo/assets/`, incluindo
  [`?glb=assets/lowpoly-office.glb`](http://localhost:5173/preview.html?glb=assets/lowpoly-office.glb)
  (o BlendSwap já colorido/iluminado) e
  [`?glb=assets/low-poly-office-raw.glb`](http://localhost:5173/preview.html?glb=assets/low-poly-office-raw.glb)
  (o mesmo antes do tratamento, pra comparar). Se o arquivo não existir, mostra os exemplos em vez de
  travar com um erro ilegível — não precisa decorar caminho. Parâmetros:
  `&vc=0` força material original em vez de vertex color, `&ceiling=1` mostra tetos (escondidos por
  padrão), `&mode=fit|manual` muda o ângulo de câmera.

`pnpm run validate` continua sendo o jeito rápido de checar só o schema sem subir servidor nenhum.

## Documentação

- [`docs/FORMAT.md`](docs/FORMAT.md) — decisões de campo do manifesto (`map.json`)
- [`docs/BLENDER_CONVENTIONS.md`](docs/BLENDER_CONVENTIONS.md) — convenção de autoria (entregável de primeira classe)
- [`docs/PIPELINE.md`](docs/PIPELINE.md) — especificação de `map-build` e `map-lint`
- [`docs/VIEWER.md`](docs/VIEWER.md) — arquitetura do renderizador de referência
- [`docs/API.md`](docs/API.md) — rotas, cache, deploy no servidor pessoal
- [`docs/QUALITY.md`](docs/QUALITY.md) — estratégia de testes
- [`PLAN.md`](PLAN.md) — fatias verticais, maior risco técnico, problemas de desenho identificados
