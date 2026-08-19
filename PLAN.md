# Plano — fatias verticais

Cada fatia entrega algo demonstrável ponta a ponta. Estimativas em dias-dev de uma pessoa; fatias de
conteúdo (Blender) marcadas separadamente porque não competem pelo mesmo tempo que dev de ferramenta.

## Fatia 1 — Cubo com janela (6–8 dias-dev) — ✅ rodando de ponta a ponta

Status real: API + viewer funcionando contra conteúdo gerado por `packages/cli/scripts/dev-fixture.mjs`
em vez de Blender de verdade (sem Blender disponível neste ambiente — ver README.md). Isso cobre o
caminho build→lint(parcial)→API→viewer e a matemática de SH (geração + amostragem + shader), mas **não**
valida os problemas que só aparecem com Blender real: `flipY`, encoding sRGB de imagem exportada,
escala/eixos, UV de verdade. Esse pedaço da Fatia 1 continua pendente — é o próximo passo quando houver
um ambiente com Blender.

O caminho mais fino possível, deliberadamente feio: uma sala cúbica, um bake (variante única ou
day+night pra validar múltiplas variantes cedo), um spawn point, uma dúzia de probes. Atravessa Blender
→ `map-build` (bake de SH + Meshopt + WebP) → `map-lint` (regras essenciais) → API servindo → viewer
renderizando o bake mais um cubo dinâmico iluminado pelos probes, com overlay de debug.

Objetivo explícito: expor cedo `flipY`, encoding sRGB, escala/orientação de eixos do Blender, e acima de
tudo a **correção da projeção de SH** — o exemplo em
[`packages/schema/examples/office-cubebox.map.json`](packages/schema/examples/office-cubebox.map.json)
já modela essa fatia no formato.

Critério de aceite adicional recomendado: um teste sintético de "deslocamento rápido através dos probes"
(mover a câmera de debug em alta velocidade pela sala) mesmo sem veículo real — barato de fazer aqui,
caro de descobrir só na Fatia 5.

## Fatia 2 — map-lint completo + testes de propriedade de SH (3–4 dias-dev)

Corpus de fixtures quebradas (uma por regra), teste de céu uniforme e hemisfério uniforme rodando contra
o código de projeção real.

## Fatia 3 — Escritório de verdade (5–7 dias de conteúdo + 2–3 dias-dev)

Múltiplas variantes (dia/noite/neutro), múltiplas fontes nomeadas, telas interativas, zonas. O trabalho
de dev é generalizar o que a Fatia 1 fez pra um caso com mais fontes/variantes reais; o grosso é autoria
em Blender.

## Fatia 4 — Colisão e navegação completas (3 dias-dev)

`navPolygons`, checagem de fechamento do mundo, overlay de debug de colisores e zonas.

## Fatia 5 — API completa + deploy real (3–4 dias-dev)

Paginação, tags, CORS, condicionais/ETag, health, deploy no servidor pessoal (container + Caddy).

## Fatia 6 — Modo garagem + veículo (8–12 dias-dev)

A maior fatia. Extensão de circuito, veículo dirigível (referência: `PhysicsVehicle.js` do
`folio-2025`, MIT), interior de garagem/boxes com transição pra exterior amplo. Depende das fatias 3–5
estarem sólidas — é aqui que os dois riscos de SH (ver abaixo) se tornam visíveis de verdade.

## Fatia 7 — Regressão visual + CI completo (3–4 dias-dev)

## Total aproximado

~35–45 dias-dev de ferramenta/renderizador/API, mais o tempo de conteúdo (Blender) das fatias 3 e 6, que
não compete pelo mesmo recurso.

---

## Maior risco técnico

A aposta de que o bake de SH é o maior risco está certa, mas tem **duas camadas** e só uma delas fica
visível cedo:

1. **Correção matemática da projeção** — mitigada pelo teste de propriedade (céu uniforme / hemisfério),
   aparece já na Fatia 2. Risco bem coberto.
2. **Continuidade da interpolação entre probes em movimento rápido** — este é o risco maior e pior
   coberto pelo plano original. A Fatia 1 (sala parada, avatar quase estático) não testa velocidade
   suficiente para expor pop entre probes; ele só aparece de verdade na Fatia 6, quando existe um
   veículo real andando rápido — tarde no plano, caro de retrabalhar se a solução escolhida (k-NN) não
   aguentar. Por isso a recomendação de adicionar um teste sintético de deslocamento rápido já na
   Fatia 1 (ver critério de aceite acima): é barato de fazer cedo e teria adiantado a descoberta do
   problema descrito na seção seguinte.

---

## Problemas de desenho identificados (conforme pedido, não reabrindo as decisões fechadas)

Estes quatro pontos são falhas ou lacunas na *especificação da iluminação dinâmica* como está escrita,
não desacordo com as decisões fechadas da Fase 0.

1. **k-NN com peso por distância inversa não é continuamente contínuo.** A mitigação especificada
   ("reavaliar por distância percorrida, com lerp entre reavaliações") resolve aliasing *temporal*, mas
   não o degrau de peso que acontece quando um probe entra ou sai do conjunto dos k vizinhos — a real
   causa do pop, junto com a reavaliação pouco frequente. Recomendo peso radial suave (função que vai a
   zero continuamente na borda do raio de influência, ex. Wendland) em vez de top-k rígido para v1; uma
   tetraedralização de Delaunay dos probes (interpolação baricêntrica, calculada em `map-build`) é a
   solução mais forte, mas mais cara de construir — candidata de v2 se o pop persistir no modo garagem.

2. **Custo do guard de visibilidade não tem estratégia de escalonamento.** O raycast contra o proxy de
   colisão por candidato-probe por reavaliação é barato para *um* objeto dinâmico, mas o contexto é um
   virtual office com potencialmente dezenas de avatares simultâneos, não um jogo single-player. A spec
   original não define throttling nem compartilhamento de amostra entre objetos próximos — sem isso,
   custo de CPU escala linear com número de avatares de um jeito que pode surpreender em sala cheia.
   Recomendo escalonar avaliação entre frames por objeto e cachear o conjunto de vizinhos visíveis por
   região, reavaliando o cache só quando o objeto se move o suficiente.

3. **`maxSampleDistance` como escalar único esconde ponto isolado mal coberto.** Uma pista longa pode ter
   média boa e ainda assim um ponto crítico (curva cega, boca de túnel) mal amostrado. Já incorporei a
   mitigação no `PIPELINE.md`: o relatório de falha de cobertura em `map-lint` lista os piores pontos, não
   só o veredito — mas vale deixar explícito aqui que o campo do manifesto, sozinho, não seria suficiente
   sem essa mudança na ferramenta.

4. **Custo de bake escala mal com número de fontes nomeadas, e nada no fluxo de autoria sinaliza isso
   antes da hora.** `N_probes × N_variantes × (1 + N_fontes)` significa que cada luz nova que alguém
   adiciona no Blender multiplica o tempo de build inteiro, não soma. Um escritório com muitas luminárias
   (ou uma garagem com sinalização, luzes de ferramenta, letreiros) pode surpreender o autor com um build
   que passou de minutos para dezenas de minutos sem nenhum aviso até o fim do processo. Adicionei um
   aviso (não erro) em `map-lint` para número de fontes acima de um teto configurável — mas o ideal é o
   próprio Blender/`map-build` reportar o custo estimado *antes* de iniciar o bake, não só depois.
