# Formato do manifesto (map.json)

Schema formal: [`packages/schema/map.schema.json`](../packages/schema/map.schema.json).
Exemplo mínimo: [`packages/schema/examples/office-cubebox.map.json`](../packages/schema/examples/office-cubebox.map.json).

Este documento explica o porquê de cada decisão de campo, não o que cada campo faz (o schema já diz isso).

## Identidade

- `schemaVersion` e `mapVersion` são semver **independentes**. Um mapa pode subir de `mapVersion` (nova iteração de conteúdo) sem que o formato mude, e o formato pode evoluir (`schemaVersion`) sem que isso force republicar todo mapa existente — só os mapas que adotarem os campos novos.
- `id` é slug estável, vira parte da URL. Trocar o `id` de um mapa publicado é tratado como criar um mapa novo, não como renomear — evita o problema de "qual histórico de versão pertence a qual nome".
- `license` é obrigatório desde o primeiro mapa, mesmo que seja `CC0-1.0` ou `custom`. A alternativa (deixar opcional e preencher depois) empurra a dívida para o momento em que já existem dezenas de assets de fontes diferentes e ninguém lembra a licença de cada um.

## Assets

Lista plana com hash e bytes por arquivo — existe para o cliente montar uma barra de progresso honesta (soma de bytes declarados) e para `map-lint` verificar integridade (hash bate com o arquivo real). `type` é semântico (`texture-baked` vs `texture-lightmap` vs `probe-coefficients`), não só a extensão — o viewer decide *como* usar o asset a partir do `type`, não do sufixo do nome do arquivo.

## Iluminação estática

`lighting.static.sources[].channel` mapeia um canal RGB do lightmap para uma fonte nomeada, exatamente como a técnica do `my-room-in-3d` (reimplementada, não copiada). `color`/`intensity` aqui são os valores **padrão**; o cliente pode sobrescrevê-los em runtime (ex.: sala de reunião com TV apagada) sem precisar de um novo bake — é dado, não geometria.

`variants[].id` é string livre, não enum fechado (`day`/`night`/`neutral` são convenção, não obrigação), porque o Fase 1 original previa variantes personalizadas (ex.: modo evento, tempestade na pista externa).

## Iluminação dinâmica (probes)

Esta é a parte nova e onde há duas modelagens plausíveis — mostro as duas:

**Onde ficam posições e coeficientes de probe: embutidos no manifesto (base64) ou em blobs binários externos?**

Escolhido: **blobs binários externos**, referenciados por `assetRef` como qualquer outro asset.

- Embutir infla o JSON em ~33% (overhead do base64) e obriga o cliente a baixar e parsear todos os coeficientes antes de conseguir ler o resto do manifesto — inclusive de variantes que talvez nunca sejam usadas (`night` pode nunca ser ativado numa sessão).
- Externo permite: (a) o manifesto continuar pequeno e rápido de buscar primeiro, pro HUD de progresso aparecer cedo; (b) o cliente baixar só a variante ativa e buscar as outras sob demanda; (c) cache HTTP imutável por hash, igual a qualquer textura.
- Custo: mais um round-trip de rede antes de ter iluminação dinâmica pronta. Aceitável — o bake estático já carrega primeiro e cobre a cena parada.

**Layout do binário de coeficientes:** `Float32Array` de tamanho `count * (1 + sourceOrder.length) * 27`, um bloco de 27 floats (9 coeficientes × 3 canais RGB, ordem `l=0..2`) por probe, na ordem `[base, fonte_0, fonte_1, ...]`, com `sourceOrder` fixando qual índice é qual fonte. `positions.bin` é compartilhado entre variantes (a geometria dos probes não muda, só a luz).

`maxSampleDistance` é o número que `map-lint` usa para reprovar cobertura ruim — é campo obrigatório, não derivável só do `count`, porque 12 probes bem distribuídos podem cobrir melhor que 40 probes malposicionados.

## Colisão e navegação

**Malha de colisão dedicada ou convenção de nome dentro do GLB de render?**

Escolhido: **convenção de nome, proxies de baixa poligonagem dentro do mesmo GLB** (prefixos `trimesh_`/`hull_`/`cuboid_`/`tube_`/`ball_`, ocultos de render). Um segundo arquivo de colisão manteria duas fontes de verdade geométrica sincronizadas manualmente; a convenção de nome custa disciplina de autoria (documentada no guia de Blender), não sincronização.

**Área navegável: navmesh completo ou polígonos XZ simples?**

Escolhido para v1: **polígonos simples no plano XZ** com `floorY`/`ceilingY` por polígono. Um navmesh real (triangulação + grafo de adjacência) é o desenho correto para topologia complexa (ex.: pit lane sobre a pista, mezanino), mas é ferramenta que ainda não precisamos para escritório ou para um circuito de pista única. `map-lint` faz point-in-polygon, que é barato e suficiente para validar spawn points e cobertura de probe. Se o modo garagem exigir multi-nível, isso vira a primeira razão real para migrar para navmesh — não antes.

## Zonas

Duas formas primitivas (`sphere`, `box`) cobrem a maioria dos casos (áudio por proximidade, sala privada). Para geometria que não é redutível a uma primitiva, a via de escape é uma malha `trigger_*` na convenção de colisão — não um terceiro sistema de zonas. `allOf`/`if`/`then` no schema garante que `sphere` exija `center`+`radius` e `box` exija `min`+`max`, sem precisar de um `oneOf` mais verboso.

## Extensão de circuito

Campo `circuit` é opcional e vive no mesmo `map.json` — um mapa pode ter `circuit` e ser, ao mesmo tempo, um espaço com `spawnPoints` e `zones` de escritório (a garagem/boxes é literalmente isso: um interior de escritório com uma extensão de circuito anexada). Isso evita um segundo schema e uma segunda pipeline de build só porque o conteúdo tem pista.

## Orçamento

`budget` é declarado pelo autor no export, mas `map-lint` **recalcula e compara** contra o GLB e os blobs de probe reais — o campo existe para o cliente decidir nível de qualidade antes de baixar, não como fonte de verdade (a fonte de verdade é o conteúdo).
