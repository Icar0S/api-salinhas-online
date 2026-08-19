# Map Registry

Registry de mapas 3D prontos, servidos por HTTP, para o [salinhaonline.com.br](https://salinhaonline.com.br)
(e potencialmente outros clientes). O produto é o **formato de mapa** e as ferramentas que garantem que
um mapa é válido — o renderizador é implementação de referência, a API é entrega de arquivos estáticos
com um índice.

## Estrutura

```
apps/api/          API HTTP (GET /maps, /maps/:id, /maps/:id/:version, assets estáticos)
packages/schema/    JSON Schema do map.json + exemplos de referência
packages/cli/       map-build (empacotamento) e map-lint (validação)
packages/viewer/    Renderizador de referência em Three.js, biblioteca embutível
docs/               Especificação do formato, convenção de Blender, pipeline, viewer, API, qualidade
PLAN.md             Plano de fatias verticais e riscos
```

## Status

Projeto em Fase 0/1 (desenho fechado, formato especificado). Nada além da validação de schema roda de
verdade ainda — `apps/api`, `packages/cli` e `packages/viewer` são esqueletos de workspace
(`package.json` + descrição do que vão fazer), sem implementação. O plano de implementação está em
[`PLAN.md`](PLAN.md), começando pela Fatia 1.

| Pacote | O que faz hoje |
|---|---|
| `packages/schema` | **Funciona.** Schema formal + `pnpm run validate` valida os exemplos contra ele. |
| `packages/cli` | Esqueleto. `map-build`/`map-lint` ainda não implementados — ver [`docs/PIPELINE.md`](docs/PIPELINE.md). |
| `packages/viewer` | Esqueleto. Renderizador ainda não implementado — ver [`docs/VIEWER.md`](docs/VIEWER.md). |
| `apps/api` | Esqueleto. Rotas ainda não implementadas — ver [`docs/API.md`](docs/API.md). |

## Como rodar localmente

Pré-requisitos: Node ≥ 20, [pnpm](https://pnpm.io) 9.

```sh
pnpm install       # instala as dependências de todo o workspace
pnpm run validate  # valida os exemplos em packages/schema/examples contra map.schema.json
```

`pnpm run validate` é o único jeito real de checar o andamento do projeto agora — confirma que o schema
compila e que os manifestos de exemplo (a Fatia 1 do plano) continuam válidos conforme o formato evolui.
Assim que `map-lint` existir (Fatia 1/2), este comando passa a rodar o linter completo em vez de só a
validação de schema; assim que `apps/api` e `packages/viewer` tiverem implementação, este README ganha
seções próprias de "subir a API localmente" e "abrir a demo do viewer".

## Documentação

- [`docs/FORMAT.md`](docs/FORMAT.md) — decisões de campo do manifesto (`map.json`)
- [`docs/BLENDER_CONVENTIONS.md`](docs/BLENDER_CONVENTIONS.md) — convenção de autoria (entregável de primeira classe)
- [`docs/PIPELINE.md`](docs/PIPELINE.md) — especificação de `map-build` e `map-lint`
- [`docs/VIEWER.md`](docs/VIEWER.md) — arquitetura do renderizador de referência
- [`docs/API.md`](docs/API.md) — rotas, cache, deploy no servidor pessoal
- [`docs/QUALITY.md`](docs/QUALITY.md) — estratégia de testes
- [`PLAN.md`](PLAN.md) — fatias verticais, maior risco técnico, problemas de desenho identificados
