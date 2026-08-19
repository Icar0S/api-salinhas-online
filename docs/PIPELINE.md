# Ferramentas: map-build e map-lint

Especificação de comportamento. Implementação começa na Fatia 1 do [PLAN.md](../PLAN.md).

## map-build

Entrada: export cru do Blender (um `.blend` ou GLB por variante de iluminação, mais as cenas de probe).
Saída: diretório publicável (`dist/<id>/<mapVersion>/`) com assets endereçados por hash e `map.json` final.

Etapas, em ordem:

1. **Bake de probes** (`bpy`, headless, `blender --background --python bake_probes.py`).
   Para cada Empty `probe_*` de cada variante:
   - posiciona câmera panorâmica equirretangular no local do probe;
   - renderiza em Cycles, baixa resolução (64×32) e amostragem baixa (a integração de SH é um filtro
     passa-baixa — ruído de alta frequência do path tracing é justamente o que a projeção descarta);
   - lê o buffer em **espaço linear** direto do Cycles (nunca a imagem já convertida pra sRGB — se isso
     vazar, os coeficientes saem sistematicamente errados de um jeito que não aparece num screenshot,
     só em teste numérico);
   - objetos dinâmicos ficam ocultos durante a render de probe;
   - projeta em SH L2 com peso de ângulo sólido `sin(theta)` na integração do equirect;
   - repete uma vez sem as fontes nomeadas (SH base) e uma vez por fonte nomeada isolada, emissão branca
     unitária, todas as outras apagadas.

   **Custo:** `N_probes × N_variantes × (1 + N_fontes)` renders. Exemplo realista de escritório
   (150 probes, 3 variantes, 6 fontes) = 3150 renders; em baixa resolução/amostragem numa GPU isso é
   da ordem de minutos, não horas — mas cresce rápido com o número de fontes nomeadas (ver nota de risco
   no PLAN.md).

   **Cache incremental:** chave = hash de (posição do Empty + transform/material de tudo que está na
   `Collection` de render + configuração de fontes ativas naquela variante). Se a chave não mudou desde
   o último build, reaproveita o coeficiente sem renderizar. Sem isso, iterar o layout de um mapa vira
   inviável — cada ajuste de posição de sofá dispararia rebake completo.

   **Paralelização:** cada render de probe é independente (embaraçosamente paralelo) — pool de workers
   `blender --background` por núcleo disponível.

2. **Compressão de geometria** — Meshopt sobre o(s) GLB de render. Os proxies de colisão (`trimesh_` etc.)
   são extraídos **antes** dessa etapa, porque otimizadores de GLB podem descartar nós sem material de
   render visível — extrair primeiro evita perder o collider por engano.

3. **Compressão de textura** — WebP (v1). Campo `format` do asset já sai preenchido para permitir migrar
   assets individuais para `ktx2` no futuro sem mudar o schema.

4. **Hashing** — SHA-256 de cada arquivo final, renomeado para endereçamento por conteúdo
   (`room.<hash8>.glb`), preenchendo `assets[].hash`/`bytes`.

5. **Orçamento real** — conta triângulos e draw calls do GLB de fato (não confia em nenhum número vindo
   do Blender), soma bytes de textura descomprimida estimada e bytes dos blobs de probe.

6. **`maxSampleDistance`** — amostra a área navegável (`collision.navPolygons`, grade regular) e calcula
   a maior distância mínima até um probe.

7. Escreve `map.json` final e o diretório publicável.

## map-lint

Validação. Duas saídas: texto legível (padrão) e `--format json` (para CI). Exit code `0` só se não
houver **erros** — avisos não bloqueiam.

### Regras gerais (erro)

- Manifesto valida contra `map.schema.json`.
- Todo `assetRef` usado no manifesto existe em `assets[]`.
- Todo `assets[].hash` bate com o hash real do arquivo.
- Camada de colisão presente e fechada — nenhuma aresta livre no envoltório que deixaria o avatar cair
  do mundo (checagem por raycast a partir de uma grade de pontos dentro de `navPolygons`, direção -Y,
  deve sempre acertar um collider antes de um limite de queda).
- Todo `spawnPoints[]` está dentro de algum `navPolygons` e a uma distância pequena acima de `floorY`.
- `budget` declarado bate com o conteúdo real (recalculado, não confiado) — tolerância zero em
  triângulos, tolerância pequena (ex.: 5%) em bytes de textura por causa de arredondamento de compressão.
- Texturas em dimensão potência de dois, dentro do teto configurado.
- Nenhum material, textura ou `id` de asset duplicado ou faltante.
- Convenção de prefixo de colisão respeitada (todo objeto na `Collection` de colisão começa com um
  prefixo conhecido).
- Arquivo de licença presente e não vazio.

### Regras de probe (erro)

- Nenhum probe dentro de geometria sólida (raycast em 6 direções a partir do probe; se a distância até
  o collider mais próximo em qualquer direção for menor que um epsilon, reprova).
- Nenhum probe fora de `lighting.probes.bounds` nem abaixo do `floorY` do polígono navegável mais próximo.
- Coeficientes presentes para toda variante declarada em `lighting.static.variants` e todo `id` em
  `sourceOrder` corresponde a uma fonte real em `lighting.static.sources`.
- Nenhum `NaN`/`Inf` nos coeficientes; nenhum probe com os 27 floats zerados (sinal clássico de render
  que falhou silenciosamente — objeto oculto errado, câmera mal posicionada).
- **Cobertura:** amostra `navPolygons` numa grade e falha se algum ponto estiver mais longe do probe mais
  próximo que `maxSampleDistance` declarado. Esta é a regra que impede publicar um mapa com quatro
  probes e luz chapada. O relatório de falha lista os **piores pontos**, não só o veredito — quem está
  autorando precisa saber onde faltou probe, não só que faltou.

### Avisos

- Número de fontes nomeadas acima de um teto configurável (custo de bake escala multiplicativamente —
  ver PIPELINE risco). Não é erro porque pode ser intencional, mas o autor deve ver o custo antes de
  publicar.
- `maxSampleDistance` passando perto do limite (ex.: acima de 80% do teto) — aviso preventivo antes de
  virar erro numa iteração futura do conteúdo.
