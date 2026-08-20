# Quality test room

Prova de qualidade visual, **não parte do pipeline real do Map Registry ainda**.
Responde a uma pergunta especifica: "da pra chegar no nivel de acabamento do
`my-room-in-3d`/`bruno-simon.com` usando Blender + um kit de assets CC0 +
bake real de Cycles, na mesma camera isometrica de cima que o salinhaonline
usa hoje?" — a resposta ficou sim, ver `packages/viewer/demo/quality-test.html`.

O resultado (`packages/viewer/demo/assets/quality-test-room.glb`, ~340KB) ja
esta commitado, entao `pnpm run dev` mostra ele sem precisar rodar nada disto
de novo. Isto aqui e so pra reproduzir ou iterar no bake.

## O que e, tecnicamente

- Geometria: paredes/piso modulares + ~15 moveis do
  [Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit) (CC0),
  montados via script (`assemble_room.py`) em vez de modelados a mao.
- Iluminacao: bake real do Cycles (GI, sombra suave, luz de acento colorida
  no monitor e no abajur) assado direto em **vertex color** — este kit nao
  tem UV/textura, entao lightmap-em-textura (a tecnica documentada em
  `docs/FORMAT.md`) nao se aplica; vertex color e o equivalente certo pra
  geometria de baixa poligonagem com material chapado.
- Sem nenhuma luz viva no viewer: `packages/viewer/demo/quality-test.js`
  usa `MeshBasicMaterial({ vertexColors: true })` — a cor final ja vem
  assada por vertice.

## O que falta pra virar pipeline de verdade

- `map.schema.json` assume `lighting.static.variants[].bakedTexture`
  (textura). Vertex color e uma representacao diferente — precisa de uma
  decisao de formato (extensao do schema ou tipo de asset novo) antes disso
  virar parte do `map.json` oficial.
- O bake aqui e ad-hoc (script solto), nao o `map-build` real
  (`docs/PIPELINE.md`). Nao gera manifesto, nao passa por `map-lint`, nao
  tem SH probes pra objetos dinamicos.
- Poucos ajustes finos de composicao ficaram pendentes (ver commit) —
  sofisticacao de layout foi secundaria, o objetivo era validar a tecnica.

## Reproduzir

1. Baixe o kit CC0 e extraia aqui do lado deste README:
   ```
   curl -L -o kenney-furniture-kit.zip https://kenney.nl/media/pages/assets/furniture-kit/440e0608a4-1677580847/kenney_furniture-kit.zip
   unzip kenney-furniture-kit.zip -d kenney-furniture-kit
   ```
   (`kenney-furniture-kit/` fica de fora do git — so a licenca CC0 permite
   redistribuir, mas nao ha necessidade de versionar 21MB de assets nao
   usados; o script so consome ~15 dos 140 modelos do pacote.)
2. Rode o bake (Blender 4.5+, GPU com OptiX ajuda mas cai pra CPU sozinho):
   ```
   blender --background --python assemble_room.py -- --bake
   ```
3. Copie `out/room-baked.glb` pra `packages/viewer/demo/assets/quality-test-room.glb`.

Licenca dos assets: Kenney Furniture Kit e CC0 (uso livre, credito bem-vindo
mas nao obrigatorio) — ver `content-src/quality-test-room/kenney-furniture-kit/License.txt`
apos extrair.
